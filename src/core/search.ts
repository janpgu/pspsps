import { amazonQuery, currentMarket, marketplaces } from './amazon';
import { normalize, matchWords } from './matching';
import { personalize } from './personalization';
import { resolve, type Candidate, type Result } from './resolve';
import { forMarket, suggestions, type Preferences } from './suggestions';
import type { Catalog, Shortcut } from './types';

function indexTerms(terms: string[]) {
  const phrases = terms.map((term) => term.split(' '));
  const words = new Set<string>();
  for (const phrase of phrases) for (const word of phrase) words.add(word);
  return { terms, phrases, words: [...words] };
}

function score(query: string, tokens: string[], entry: ReturnType<typeof indexTerms>) {
  if (entry.terms.includes(query)) return 5;
  if (tokens.length === 1) {
    let rank = 0;
    for (const term of entry.terms) {
      if (!term.startsWith(query)) continue;
      if (!term.includes(' ')) return 4;
      rank = 3;
    }
    return rank || matchWords(tokens, entry.words);
  }
  // Prefer one prefix per word to a prefix with words left over.
  outer: for (const phrase of entry.phrases) {
    if (phrase.length !== tokens.length) continue;
    for (let i = 0; i < phrase.length; i++) {
      if (!phrase[i]!.startsWith(tokens[i]!)) continue outer;
    }
    return 4;
  }
  for (const term of entry.terms) if (term.startsWith(query)) return 3;
  return matchWords(tokens, entry.words);
}

interface Match {
  item: Candidate;
  rank: number;
  choice?: string;
}

// Learn only ties between public prefixes. A catalog term position and prefix
// length identify the choice without persisting user-supplied search text.
function preferLearned(matches: Match[], query: string, prefs: Preferences) {
  const first = matches[0];
  if (!prefs.usage || query.length < 2 || !first || first.rank !== 4 || matches[1]?.rank !== 4)
    return;
  for (const { rank, item } of matches) {
    if (rank !== first.rank) break;
    if (item.private || item.contextual || item.amazon) return;
  }
  let winner: Match | undefined;
  let best = 1;
  let runnerUp = 0;
  for (const match of matches) {
    if (match.rank !== first.rank) break;
    const { item } = match;
    const term = item.terms.findIndex((t) => t.startsWith(query));
    if (term < 0) continue;
    match.choice = item.key + '/' + term + '/' + query.length;
    const weight = prefs.choices?.[match.choice] ?? 0;
    if (weight > best) {
      runnerUp = best;
      best = weight;
      winner = match;
    } else runnerUp = Math.max(runnerUp, weight);
  }
  if (winner && best - runnerUp >= 0.5) {
    winner.rank += 0.5;
    matches.splice(matches.indexOf(winner), 1);
    matches.unshift(winner);
  }
}

export function createSearch(
  catalog: Catalog,
  page: URL | undefined,
  saved: Shortcut[],
  defaultMarket?: string,
  prefs: Preferences = { pins: [], usage: {} },
  username = '',
) {
  const visible = personalize(catalog, prefs.services);
  const { candidates, missing, current, setup, profileTerms } = resolve(
    visible,
    page,
    saved,
    username,
  );
  const index = candidates.map((item) => ({ item, ...indexTerms(item.terms) }));
  const market = currentMarket(page) ?? marketplaces.find((store) => store.code === defaultMarket);
  const here = page?.href.replace(/\/$/, '');
  const hereWithSlash = here + '/';
  const site = candidates.find((item) => item.homepage && item.contextual);
  const context = visible.services.find((service) => service.name === site?.service);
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
    const tokens = query.split(' ');
    const amazonTokens = amazon.query === query ? tokens : amazon.query.split(' ');
    const store = amazon.store ?? market;
    const matches: Match[] = [];
    for (const entry of index) {
      const { item } = entry;
      if (!query || (current && item.projectAlias && !query.startsWith(item.projectAlias + ' ')))
        continue;
      const rank = item.amazon
        ? score(amazon.query, amazonTokens, entry)
        : score(query, tokens, entry);
      if (rank) matches.push({ item, rank });
    }
    matches.sort(
      (a, b) =>
        b.rank - a.rank ||
        Number(b.item.contextual) - Number(a.item.contextual) ||
        Number(!!a.item.amazon) - Number(!!b.item.amazon),
    );
    // An exact repository command like "new pr" takes priority over "new project".
    if (matches[0]?.rank !== 5 && missing.some((terms) => terms.includes(query)))
      matches.length = 0;
    preferLearned(matches, query, prefs);

    // A vendor's public billing page must not displace setup for the app itself.
    const setupMatch = setup.find(({ sites }) =>
      sites.some((name) => query === name || query.startsWith(name + ' ')),
    );
    const offerSetup =
      matches[0]?.rank !== 5 &&
      setupMatch?.sites.some((site) => {
        if (query === site) return true;
        if (!query.startsWith(site + ' ')) return false;
        const action = query.slice(site.length + 1);
        return setupMatch.service.destinations.some(({ name, aliases }) =>
          [name, ...aliases].some((term) => normalize(term) === action),
        );
      });
    const missingProfile = profileTerms.includes(query) && !matches[0]?.item.terms.includes(query);
    const results: Result[] = [];
    const seen = new Set<string>();
    const top = matches[0];
    // Break ties on a task or its prefix, never on a shared service alias or a fuzzy match.
    const local = top && top.rank >= 3 && top.item.contextual && top.item.destination;
    const localTask =
      local &&
      matches[1]?.rank === top.rank &&
      score(query, tokens, indexTerms([local.name, ...local.aliases].map(normalize))) === top.rank;
    // Partial input like "sheets" can preview a blank file, but must not create one on Enter.
    let ambiguous = !!top?.item.destination?.createsOnOpen && top.rank !== 5;
    let alreadyHere = false;
    let chooseMarket = false;
    for (const { item, rank, choice } of matches) {
      if (offerSetup || missingProfile) break;
      if (top?.rank === 5 && rank === 1) break;
      if (item.amazon && !store && chooseMarket) continue;
      if (chooseMarket && top?.item.amazon && rank < top.rank) break;
      const variants = item.amazon ? (store ? [store] : marketplaces) : [undefined];
      if (item.amazon && !store) chooseMarket = true;
      for (const country of variants) {
        const result = country ? forMarket(item, country) : item;
        const { url } = result;
        if (seen.has(url)) continue;
        seen.add(url);
        if (url === here || url === hereWithSlash) {
          if (query && rank === top?.rank) alreadyHere = true;
          continue;
        }
        // A saved name or another local match still needs an explicit choice.
        const otherSite = localTask && !item.contextual && (!item.private || !!item.destination);
        if (
          query &&
          !otherSite &&
          rank === top?.rank &&
          (results.length || (item.projectAlias && !query.startsWith(item.projectAlias + ' ')))
        )
          ambiguous = true;
        results.push(choice ? { ...result, choice } : result);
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
        !results.length &&
        !!query &&
        missing.some((terms) => score(query, tokens, indexTerms(terms)) > 0),
    };
  };
}
