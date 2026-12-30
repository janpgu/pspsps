import { amazonQuery, currentMarket, marketplaces } from './amazon';
import { normalize, resolve, type Result } from './resolve';
import { forMarket, suggestions, type Preferences } from './suggestions';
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

export function createSearch(
  catalog: Catalog,
  page: URL | undefined,
  saved: Shortcut[],
  defaultMarket?: string,
  prefs: Preferences = { pins: [], usage: {} },
  username = '',
) {
  const { candidates, missing, current, setup, profileTerms } = resolve(
    catalog,
    page,
    saved,
    username,
  );
  const index = candidates.map((item) => ({ item, ...indexTerms(item.terms) }));
  const market = currentMarket(page) ?? marketplaces.find((store) => store.code === defaultMarket);
  const here = page?.href.replace(/\/$/, '');
  const site = candidates.find((item) => item.homepage && item.contextual);
  const context = catalog.services.find((service) => service.name === site?.service);
  const suggested = suggestions(candidates, market, here, prefs);
  return (input: string) => {
    if (!input.trim())
      return {
        context,
        results: suggested,
        ambiguous: false,
        alreadyHere: false,
        chooseMarket: false,
        server: undefined,
        missingProject: false,
        missingProfile: false,
      };
    const query = normalize(input);
    const amazon = amazonQuery(query);
    const store = amazon.store ?? market;
    const matches = index
      .flatMap((entry) => {
        const { item } = entry;
        if (!query || (current && item.projectAlias && !query.startsWith(item.projectAlias + ' ')))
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
    const missingProfile = profileTerms.includes(query) && !matches[0]?.item.terms.includes(query);
    const results: Result[] = [];
    const seen = new Set<string>();
    let ambiguous = false;
    let alreadyHere = false;
    let chooseMarket = false;
    const top = matches[0];
    for (const { item, rank } of matches) {
      if (offerSetup || missingProfile) break;
      if (item.amazon && !store && chooseMarket) continue;
      const variants = item.amazon ? (store ? [store] : marketplaces) : [undefined];
      if (item.amazon && !store) chooseMarket = true;
      for (const country of variants) {
        const result = country ? forMarket(item, country) : item;
        const { url } = result;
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
        results.push(result);
      }
    }
    const server = !results.length && !alreadyHere ? setupMatch?.service : undefined;
    return {
      context: undefined,
      results,
      ambiguous: ambiguous || (alreadyHere && results.length > 0),
      alreadyHere,
      chooseMarket,
      server,
      missingProfile,
      missingProject:
        !results.length && !!query && missing.some((terms) => score(query, indexTerms(terms)) > 0),
    };
  };
}
