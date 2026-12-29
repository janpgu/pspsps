import { amazonQuery, currentMarket, marketplaces } from './amazon';
import { normalize, resolve, type Candidate, type Result } from './resolve';
import type { Catalog, Shortcut } from './types';

// Allow a missing, extra, substituted or transposed character in longer words.
function near(word: string, target: string) {
  if (word.length < 4 || Math.abs(word.length - target.length) > 1) return false;
  let i = 0;
  while (i < word.length && word[i] === target[i]) i++;
  if (word.length !== target.length) {
    return word.length > target.length
      ? word.slice(i + 1) === target.slice(i)
      : word.slice(i) === target.slice(i + 1);
  }
  return (
    word.slice(i + 1) === target.slice(i + 1) ||
    (word[i] === target[i + 1] &&
      word[i + 1] === target[i] &&
      word.slice(i + 2) === target.slice(i + 2))
  );
}

function indexTerms(terms: string[]) {
  const phrases = terms.map((term) => term.split(' '));
  return { terms, phrases, words: [...new Set(phrases.flat())] };
}

function score(query: string, { terms, phrases, words }: ReturnType<typeof indexTerms>) {
  if (terms.includes(query)) return 5;
  const tokens = query.split(' ');
  // Prefer a prefix for every word over a partial match with words left over.
  if (
    phrases.some(
      (phrase) =>
        phrase.length === tokens.length && phrase.every((word, i) => word.startsWith(tokens[i]!)),
    )
  )
    return 4;
  if (terms.some((term) => term.startsWith(query))) return 3;
  let rank = 2;
  for (const token of tokens) {
    if (words.some((word) => word.startsWith(token))) continue;
    if (!words.some((word) => near(token, word))) return 0;
    rank = 1;
  }
  return rank;
}

const favorites = ['Gmail', 'YouTube', 'Spotify', 'GitHub', 'Google', 'Netflix', 'LinkedIn'];

function suggestions(items: Candidate[]) {
  const active = items.filter((item) => item.contextual && !item.projectAlias);
  const rest = favorites.flatMap((name) => {
    const item = items.find((row) => row.service === name && !row.contextual && !row.private);
    return item ? [item] : [];
  });
  return [...active.slice(0, 4), ...rest, ...active.slice(4)];
}

export function createSearch(
  catalog: Catalog,
  page: URL | undefined,
  saved: Shortcut[],
  defaultMarket?: string,
) {
  const { candidates, missing, current, setup } = resolve(catalog, page, saved);
  const index = candidates.map((item) => ({ item, ...indexTerms(item.terms) }));
  const market = currentMarket(page) ?? marketplaces.find((store) => store.code === defaultMarket);
  const here = page?.href.replace(/\/$/, '');
  const suggested = suggestions(
    candidates.filter(
      (item) => !item.homepage && item.url.replace(/\/$/, '') !== here && (!item.amazon || market),
    ),
  );
  return (input: string) => {
    const query = normalize(input);
    const amazon = amazonQuery(query);
    const store = amazon.store ?? market;
    const matches = !input.trim()
      ? suggested.map((item) => ({ item, rank: 1 }))
      : index
          .flatMap((entry) => {
            const { item } = entry;
            if (
              !query ||
              (current && item.projectAlias && !query.startsWith(item.projectAlias + ' '))
            )
              return [];
            const rank = score(item.amazon ? amazon.query : query, entry);
            return rank ? [{ item, rank }] : [];
          })
          .sort(
            (a, b) =>
              b.rank - a.rank ||
              Number(b.item.contextual) - Number(a.item.contextual) ||
              Number(!!a.item.amazon) - Number(!!b.item.amazon),
          );

    // A vendor's public billing page must not displace setup for the app itself.
    const setupMatch = setup.find(({ sites }) =>
      sites.some((name) => query === name || query.startsWith(name + ' ')),
    );
    const offerSetup = setupMatch?.sites.includes(query) && !matches[0]?.item.terms.includes(query);
    const results: Result[] = [];
    const seen = new Set<string>();
    let ambiguous = false;
    let alreadyHere = false;
    let chooseMarket = false;
    const top = matches[0];
    for (const { item, rank } of matches) {
      if (offerSetup || (!query && results.length >= 7)) break;
      if (item.amazon && !store && chooseMarket) continue;
      const variants = item.amazon ? (store ? [store] : marketplaces) : [undefined];
      if (item.amazon && !store) chooseMarket = true;
      for (const country of variants) {
        const url = country
          ? 'https://www.' + country.domain + new URL(item.url).pathname
          : item.url;
        if (seen.has(url)) continue;
        seen.add(url);
        if (url.replace(/\/$/, '') === here) {
          if (query && rank === top?.rank) alreadyHere = true;
          continue;
        }
        if (
          query &&
          rank === top?.rank &&
          (results.length || (item.projectAlias && !query.startsWith(item.projectAlias + ' ')))
        )
          ambiguous = true;
        results.push(country ? { ...item, url, detail: country.name } : item);
      }
    }
    const server = !results.length && !alreadyHere ? setupMatch?.service : undefined;
    return {
      results,
      ambiguous: ambiguous || (alreadyHere && results.length > 0),
      alreadyHere,
      chooseMarket,
      server,
      missingProject:
        !results.length && !!query && missing.some((terms) => score(query, indexTerms(terms)) > 0),
    };
  };
}
