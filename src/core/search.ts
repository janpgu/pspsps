import type { Catalog, Shortcut } from './types';
import { repository } from './urls';

export interface Result {
  title: string;
  service: string;
  detail: string;
  url: string;
  private: boolean;
}

interface Candidate extends Result {
  terms: string[];
  contextual: boolean;
  projectAlias?: string;
}

function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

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
  return { terms, words: [...new Set(terms.flatMap((term) => term.split(' ')))] };
}

function score(query: string, { terms, words }: ReturnType<typeof indexTerms>) {
  if (terms.includes(query)) return 4;
  if (terms.some((term) => term.startsWith(query))) return 3;
  let rank = 2;
  for (const token of query.split(' ')) {
    if (words.some((word) => word.startsWith(token))) continue;
    if (!words.some((word) => near(token, word))) return 0;
    rank = 1;
  }
  return rank;
}

function resolve(catalog: Catalog, page: URL | undefined, saved: Shortcut[]) {
  const current = page && repository(page);
  const projects = saved.filter((item) => item.kind === 'project');
  const candidates: Candidate[] = [];
  const missing: string[][] = [];
  for (const service of catalog.services) {
    const contextual = page?.origin === service.origin;
    const site = normalize(service.name);
    for (const destination of service.destinations) {
      const names = [destination.name, ...destination.aliases].map(normalize);
      const terms = [...names, ...names.map((term) => site + ' ' + term), site];
      function add(path: string, detail: string, project?: { alias: string; terms: string[] }) {
        const url = new URL(path, service.origin);
        if (url.origin !== service.origin) throw new Error('Unexpected destination origin');
        candidates.push({
          title: destination.name,
          service: service.name,
          detail,
          url: url.href,
          private: !!project,
          contextual: contextual && !project,
          terms: project?.terms ?? terms,
          projectAlias: project?.alias,
        });
      }
      if (destination.context === 'repository') {
        const pathFor = (project: string) => destination.path.replace('{owner}/{repo}', project);
        if (current) add(pathFor(current), current);
        if (!current && !projects.length) missing.push(terms);
        for (const project of projects) {
          const slug = repository(new URL(project.url));
          if (!slug) continue;
          const alias = normalize(project.name);
          const qualified = names.map((name) => alias + ' ' + name);
          add(pathFor(slug), project.name + ' · ' + slug, {
            alias,
            terms: current ? qualified : [...qualified, ...terms],
          });
        }
      } else if (destination.context === 'mailbox') {
        const slot = contextual && page.pathname.match(/^\/mail\/u\/(\d+)\//)?.[1];
        add(
          destination.path.replace('{account}', slot || '0'),
          slot ? 'Current mailbox' : 'Default Google account',
        );
      } else {
        add(destination.path, destination.requiresSignIn ? 'Sign-in required' : '');
      }
    }
  }
  for (const item of saved) {
    candidates.push({
      title: item.name,
      service: item.kind === 'link' ? 'Link' : 'GitHub',
      detail: item.kind === 'link' ? 'Saved link' : 'Saved repository',
      url: item.url,
      private: true,
      contextual: false,
      terms: [normalize(item.name)],
    });
  }

  return { candidates, missing, current };
}

export function createSearch(catalog: Catalog, page: URL | undefined, saved: Shortcut[]) {
  const { candidates, missing, current } = resolve(catalog, page, saved);
  const index = candidates.map((item) => ({ item, ...indexTerms(item.terms) }));
  return (input: string) => {
    const query = normalize(input);
    const matches = index
      .flatMap((entry) => {
        const { item } = entry;
        if (current && item.projectAlias && !query.startsWith(item.projectAlias + ' ')) return [];
        if (!query && (input.trim() || item.private)) return [];
        const rank = query ? score(query, entry) : 1;
        return rank ? [{ item, rank }] : [];
      })
      .sort((a, b) => b.rank - a.rank || Number(b.item.contextual) - Number(a.item.contextual));
    const results: Result[] = [];
    const seen = new Set<string>();
    for (const { item } of matches) {
      if (seen.has(item.url)) continue;
      seen.add(item.url);
      results.push(item);
    }
    const first = matches[0];
    const ambiguous =
      !!query &&
      !!first &&
      (matches.some(({ item, rank }) => rank === first.rank && item.url !== first.item.url) ||
        (!!first.item.projectAlias && !query.startsWith(first.item.projectAlias + ' ')));
    return {
      results,
      ambiguous,
      missingProject:
        !results.length && !!query && missing.some((terms) => score(query, indexTerms(terms)) > 0),
    };
  };
}
