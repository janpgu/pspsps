import { currentMarket, marketplaces } from './amazon';
import { normalize, matchWords } from './matching';
import { resolve, type Candidate } from './resolve';
import { forMarket } from './suggestions';
import type { Destination, Service, Shortcut } from './types';
import { onServer, repository } from './urls';

export const popular = ['youtube', 'spotify', 'github', 'gmail', 'amazon', 'netflix'];

export const categories = {
  Media: [
    'photos',
    'twitch',
    'primevideo',
    'appletv',
    'crunchyroll',
    'plex',
    'youtube',
    'spotify',
    'netflix',
    'disney',
  ],
  Social: [
    'instagram',
    'facebook',
    'tiktok',
    'bluesky',
    'pinterest',
    'x',
    'reddit',
    'discord',
    'linkedin',
  ],
  Shopping: ['paypal', 'ebay', 'aliexpress', 'amazon', 'brack', 'galaxus', 'digitec'],
  'Work & accounts': [
    'chrome',
    'chatgpt',
    'claude',
    'figma',
    'teams',
    'jira',
    'drive',
    'calendar',
    'outlook',
    'dropbox',
    'notion',
    'trello',
    'todoist',
    'toggl',
    'slack',
    'gmail',
    'google',
    'nabucasa',
    'portainer-business',
    'proxmox-shop',
  ],
  Development: ['github', 'gitlab', 'docker', 'npm', 'tailscale'],
  Hosting: [
    'cloudflare',
    'vercel',
    'digitalocean',
    'hetzner',
    'aruba',
    'ovh',
    'linode',
    'vultr',
    'netcup',
    'aws',
    'googlecloud',
    'azure',
  ],
  Gaming: ['steam', 'epic', 'gog'],
  'Self-hosted': [],
};

export function inCategory(service: Service, category: keyof typeof categories) {
  return category === 'Self-hosted'
    ? service.origin === 'server' && service.id !== 'jira'
    : categories[category].includes(service.id);
}

export function shortcuts(service: Service, query: string) {
  if (!query.trim()) return service.destinations;
  const normalized = normalize(query);
  if (!normalized) return [];
  const tokens = normalized.split(' ');
  const site = [service.name, ...service.aliases];
  return service.destinations.filter((destination) => {
    const words = normalize([...site, destination.name, ...destination.aliases].join(' ')).split(
      ' ',
    );
    return matchWords(tokens, words) > 0;
  });
}

function phrase(service: Service, destination: Destination, result?: Candidate, prefix?: string) {
  const name = normalize(destination.name);
  if (service.id === 'google' && destination.aliases.includes('cancel')) {
    return 'google ' + destination.id + ' cancel';
  }
  if (destination.context === 'repository') {
    const action = destination.id === 'actions' ? 'ci' : name;
    return result?.projectAlias ? result.projectAlias + ' ' + action : action;
  }
  const site = prefix ?? (service.id === 'youtube' ? 'yt' : normalize(service.name));
  if (destination.aliases.includes('cancel')) return site + ' cancel';
  if (name.startsWith(site + ' ')) return name;
  return site + ' ' + (destination.id === 'filters' && service.id === 'gmail' ? 'rules' : name);
}

// Only pass one instance into the palette resolver. An unchosen scope has no navigable URL.
export function serviceDetails(
  service: Service,
  saved: Shortcut[],
  defaultMarket: string,
  page?: URL,
  choice?: string,
  username = '',
) {
  const amazon = service.id === 'amazon';
  const server = service.origin === 'server';
  const needsRepo =
    service.destinations.some((d) => d.context === 'repository') && !(page && repository(page));
  const instances = saved.filter((item) =>
    server
      ? item.kind === 'server' && item.service === service.id
      : needsRepo && item.kind === 'project',
  );
  const options = amazon
    ? marketplaces.map((store) => ({ value: store.code, label: store.name + ' · ' + store.domain }))
    : instances.map((item) => ({ value: item.id, label: item.name + ' · ' + item.url }));
  const local = server && page ? instances.filter((item) => onServer(page, item.url)) : [];
  const fallback = amazon
    ? (currentMarket(page)?.code ?? defaultMarket)
    : local.length === 1
      ? local[0]?.id
      : instances.length === 1
        ? instances[0]?.id
        : undefined;
  const selected = options.find((option) => option.value === (choice ?? fallback))?.value ?? '';
  const market = marketplaces.find((store) => store.code === selected);
  const { candidates } = resolve(
    { version: 1, services: [service] },
    page,
    instances.filter((item) => item.id === selected),
    username,
  );
  const prefix =
    amazon && market
      ? 'amazon ' + market.code
      : server && instances.length > 1
        ? normalize(instances.find((item) => item.id === selected)?.name ?? service.name)
        : undefined;
  const rows = service.destinations.map((destination) => {
    const candidate = candidates.find((item) => item.destination === destination);
    const result = candidate && amazon ? market && forMarket(candidate, market) : candidate;
    return { destination, result, command: phrase(service, destination, result, prefix) };
  });
  return {
    rows,
    options,
    selected,
    label: amazon ? 'Amazon store' : server ? 'Server' : 'Repository',
    setup: (server || needsRepo) && !options.length,
  };
}
