import { currentMarket } from './amazon';
import type { Catalog, Shortcut } from './types';
import { onServer, repository } from './urls';

export interface Result {
  title: string;
  service: string;
  detail: string;
  url: string;
  private: boolean;
}

export interface Candidate extends Result {
  terms: string[];
  contextual: boolean;
  projectAlias?: string;
  amazon?: boolean;
}

export function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function qualified(sites: string[], names: string[]) {
  return sites.flatMap((site) => names.map((name) => site + ' ' + name));
}

const relatedSites = new Map([
  ['https://open.spotify.com', 'spotify'],
  ['https://music.youtube.com', 'youtube'],
  ['https://m.youtube.com', 'youtube'],
  ['https://old.reddit.com', 'reddit'],
  ['https://twitter.com', 'x'],
]);

export function resolve(catalog: Catalog, page: URL | undefined, saved: Shortcut[]) {
  const current = page && repository(page);
  const projects = saved.filter((item) => item.kind === 'project');
  const servers = saved.filter((item) => item.kind === 'server');
  const candidates: Candidate[] = [];
  const missing: string[][] = [];
  const setup = [];
  for (const service of catalog.services) {
    const sites = [service.name, ...service.aliases].map(normalize);
    const instances = servers.filter((item) => item.service === service.id);
    if (service.origin === 'server' && !instances.length) {
      setup.push({ service, sites });
      continue;
    }
    const amazon = service.id === 'amazon';
    const contextual = amazon
      ? !!currentMarket(page)
      : !!page &&
        (page.origin === service.origin ||
          service.id === relatedSites.get(page.origin) ||
          service.destinations.some((d) => d.origin === page.origin));
    for (const destination of service.destinations) {
      const names = [destination.name, ...destination.aliases].map(normalize);
      const terms = [...names, ...qualified(sites, names), ...sites];
      const base = {
        title: destination.name,
        service: service.name,
        private: false,
        terms,
        contextual,
        amazon,
        detail: destination.hint ?? '',
      };
      if (service.origin === 'server') {
        for (const instance of instances) {
          const url = new URL(destination.path.slice(1), instance.url);
          if (!onServer(url, instance.url)) throw new Error('Unexpected server path');
          const alias = normalize(instance.name);
          const active = !!page && onServer(page, instance.url);
          const detail = [instance.name !== service.name && instance.name, destination.hint]
            .filter(Boolean)
            .join(' · ');
          candidates.push({
            ...base,
            detail,
            url: url.href,
            private: true,
            contextual: active,
            terms: [...terms, alias, ...qualified([alias], names)],
          });
        }
        continue;
      }
      const origin = destination.origin ?? service.origin;
      function link(path: string) {
        const url = new URL(path, origin);
        if (url.origin !== origin) throw new Error('Unexpected destination origin');
        return url.href;
      }
      if (destination.context === 'repository') {
        const pathFor = (slug: string) => link(destination.path.replace('{owner}/{repo}', slug));
        if (current)
          candidates.push({
            ...base,
            url: pathFor(current),
            detail: [current, destination.hint].filter(Boolean).join(' · '),
          });
        if (!current && !projects.length) missing.push(terms);
        for (const project of projects) {
          const slug = repository(new URL(project.url));
          if (!slug) continue;
          const alias = normalize(project.name);
          const explicit = qualified([alias], names);
          candidates.push({
            ...base,
            url: pathFor(slug),
            private: true,
            contextual: false,
            detail: [project.name, slug, destination.hint].filter(Boolean).join(' · '),
            projectAlias: alias,
            terms: current ? explicit : [...explicit, ...terms],
          });
        }
      } else if (destination.context === 'mailbox') {
        const slot = page?.origin === origin && page.pathname.match(/^\/mail\/u\/(\d+)\//)?.[1];
        candidates.push({
          ...base,
          url: link(destination.path.replace('{account}', slot || '0')),
          detail: slot ? 'Current mailbox' : 'Default Google account',
        });
      } else {
        candidates.push({ ...base, url: link(destination.path) });
      }
    }
  }
  for (const item of saved) {
    if (item.kind === 'server') continue;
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
  return { candidates, missing, current, setup };
}
