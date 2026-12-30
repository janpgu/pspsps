import { currentMarket } from './amazon';
import type { Catalog, Destination, Shortcut } from './types';
import { githubUsername, onServer, repository } from './urls';

export interface Result {
  key: string;
  title: string;
  service: string;
  detail: string;
  url: string;
  private: boolean;
}

export interface Candidate extends Result {
  destination?: Destination;
  terms: string[];
  contextual: boolean;
  homepage?: boolean;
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

function destinationTerms(sites: string[], destination: Destination) {
  const names = [destination.name, ...destination.aliases].map(normalize);
  return { names, terms: [...names, ...qualified(sites, names)] };
}

const relatedSites = new Map([
  ['https://open.spotify.com', 'spotify'],
  ['https://music.youtube.com', 'youtube'],
  ['https://m.youtube.com', 'youtube'],
  ['https://old.reddit.com', 'reddit'],
  ['https://twitter.com', 'x'],
]);

export function resolve(catalog: Catalog, page: URL | undefined, saved: Shortcut[], username = '') {
  const current = page && repository(page);
  const projects = saved.filter((item) => item.kind === 'project');
  const servers = saved.filter((item) => item.kind === 'server');
  const candidates: Candidate[] = [];
  const missing: string[][] = [];
  const profileTerms: string[] = [];
  const setup = [];
  for (const service of catalog.services) {
    const sites = [service.name, ...service.aliases].map(normalize);
    const home = { title: 'Start page', service: service.name, homepage: true };
    if (service.origin === 'server') {
      const instances = servers.filter((item) => item.service === service.id);
      if (!instances.length) setup.push({ service, sites });
      for (const instance of instances) {
        const key = `saved:${instance.id}:${service.id}`;
        const labels = [...new Set([...sites, normalize(instance.name)])];
        const detail = instance.name === service.name ? '' : instance.name;
        const server = {
          service: service.name,
          private: true,
          contextual: !!page && onServer(page, instance.url),
        };
        candidates.push({ ...home, ...server, key, terms: labels, url: instance.url, detail });
        for (const destination of service.destinations) {
          const url = new URL(destination.path.slice(1), instance.url);
          if (!onServer(url, instance.url)) throw new Error('Unexpected server path');
          candidates.push({
            ...server,
            destination,
            key: key + ':' + destination.id,
            title: destination.name,
            detail: [detail, destination.hint].filter(Boolean).join(' · '),
            url: url.href,
            terms: destinationTerms(labels, destination).terms,
          });
        }
      }
      continue;
    }
    const amazon = service.id === 'amazon';
    const contextual = amazon
      ? !!currentMarket(page)
      : !!page &&
        (page.origin === service.origin ||
          service.id === relatedSites.get(page.origin) ||
          service.destinations.some((d) => d.origin === page.origin));
    const mailbox =
      page?.origin === service.origin && service.id === 'gmail'
        ? page.pathname.match(/^\/mail\/u\/(\d+)\//)?.[1]
        : undefined;
    candidates.push({
      ...home,
      key: service.id,
      terms: sites,
      url: new URL(mailbox ? '/mail/u/' + mailbox + '/' : '/', service.origin).href,
      detail: mailbox ? 'Current mailbox' : '',
      private: false,
      amazon,
      contextual,
    });
    for (const destination of service.destinations) {
      const { names, terms } = destinationTerms(sites, destination);
      const base = {
        destination,
        key: service.id + ':' + destination.id,
        title: destination.name,
        service: service.name,
        private: false,
        terms,
        contextual,
        amazon,
        detail: destination.hint ?? '',
      };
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
            key: 'saved:' + project.id + ':' + base.key,
            url: pathFor(slug),
            private: true,
            contextual: false,
            detail: [project.name, slug, destination.hint].filter(Boolean).join(' · '),
            projectAlias: alias,
            terms: current ? explicit : [...explicit, ...terms],
          });
        }
      } else if (destination.context === 'profile') {
        if (username) {
          candidates.push({
            ...base,
            private: true,
            url: link(destination.path.replace('{username}', githubUsername(username))),
            detail: '@' + username,
          });
        } else profileTerms.push(...qualified(sites, names), 'my github profile');
      } else if (destination.context === 'mailbox') {
        candidates.push({
          ...base,
          url: link(destination.path.replace('{account}', mailbox ?? '0')),
          detail: mailbox ? 'Current mailbox' : 'Default Google account',
        });
      } else {
        candidates.push({ ...base, url: link(destination.path) });
      }
    }
  }
  for (const item of saved) {
    if (item.kind === 'server') continue;
    candidates.push({
      key: 'saved:' + item.id,
      title: item.name,
      service: item.kind === 'link' ? 'Link' : 'GitHub',
      detail: item.kind === 'link' ? 'Saved link' : 'Saved repository',
      url: item.url,
      private: true,
      contextual: false,
      terms: [normalize(item.name)],
    });
  }
  return { candidates, missing, current, setup, profileTerms };
}
