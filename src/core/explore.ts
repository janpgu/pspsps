import { currentMarket, marketplaces } from './amazon';
import { normalize, matchWords } from './matching';
import { resolve } from './resolve';
import { forMarket } from './suggestions';
import type { Service, Shortcut } from './types';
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
  const market = amazon ? marketplaces.find((store) => store.code === selected) : undefined;
  const { candidates } = resolve(
    { version: 1, services: [service] },
    page,
    instances.filter((item) => item.id === selected),
    username,
  );
  const serverName =
    server && instances.length > 1
      ? instances.find((item) => item.id === selected)?.name
      : undefined;
  const prefix = market ? 'amazon ' + market.code : normalize(serverName ?? service.name);
  const rows = service.destinations.map((destination) => {
    const candidate = candidates.find((item) => item.destination === destination);
    const result = candidate && amazon ? market && forMarket(candidate, market) : candidate;
    const scope = result?.projectAlias ?? prefix;
    const shortCommand = normalize(destination.command ?? destination.name);
    const command =
      !result?.projectAlias && !serverName && shortCommand.startsWith(scope + ' ')
        ? shortCommand
        : scope + ' ' + shortCommand;
    return { destination, result, command, shortCommand };
  });
  const example =
    rows.find(({ shortCommand }) => shortCommand === 'billing') ??
    rows.find(
      ({ destination, command, shortCommand }) =>
        !destination.createsOnOpen &&
        destination.context !== 'repository' &&
        command !== shortCommand,
    );
  const site = market?.domain ?? serverName ?? service.name;
  const seen = new Set([normalize(service.name)]);
  const aliases = service.aliases
    .filter((alias) => {
      const key = normalize(alias);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((name) => ({ name, command: example ? name + ' ' + example.shortCommand : name }));
  const alternative = aliases[0] && !market && !serverName ? ` or “${aliases[0].command}”` : '';
  return {
    rows,
    aliases,
    hint:
      service.id !== 'chrome' && example?.result
        ? `On ${site}, type “${example.shortCommand}”. From another site, type “${example.command}”${alternative}.`
        : undefined,
    options,
    selected,
    label: amazon ? 'Amazon store' : server ? 'Server' : 'Repository',
    setup: (server || needsRepo) && !options.length,
  };
}
