import { readFileSync, readdirSync } from 'node:fs';
import { normalize } from '../src/core/matching.ts';
import { parse } from 'yaml';
import { z } from 'zod';
import { chromeService } from '../src/core/chrome.ts';
import { isServerId, serverIds, type Catalog, type Service } from '../src/core/types.ts';

const origins = new Map<string, string[]>([
  ['aliexpress', ['https://www.aliexpress.com', 'https://account.aliexpress.com']],
  ['amazon', ['https://www.amazon.com']],
  ['appletv', ['https://tv.apple.com', 'https://support.apple.com']],
  [
    'aruba',
    [
      'https://www.aruba.it',
      'https://customerarea.aruba.it',
      'https://admin.aruba.it',
      'https://pagamenti.aruba.it',
      'https://webmail.aruba.it',
      'https://webmail.pec.it',
      'https://assistenza.aruba.it',
      'https://guide.aruba.it',
    ],
  ],
  [
    'aws',
    [
      'https://console.aws.amazon.com',
      'https://s3.console.aws.amazon.com',
      'https://docs.aws.amazon.com',
    ],
  ],
  [
    'azure',
    ['https://portal.azure.com', 'https://entra.microsoft.com', 'https://azure.status.microsoft'],
  ],
  ['bluesky', ['https://bsky.app']],
  ['brack', ['https://www.brack.ch']],
  ['calendar', ['https://calendar.google.com']],
  ['chatgpt', ['https://chatgpt.com', 'https://help.openai.com']],
  ['claude', ['https://claude.ai']],
  ['cloudflare', ['https://dash.cloudflare.com', 'https://www.cloudflarestatus.com']],
  ['crunchyroll', ['https://www.crunchyroll.com']],
  [
    'digitalocean',
    [
      'https://cloud.digitalocean.com',
      'https://docs.digitalocean.com',
      'https://status.digitalocean.com',
    ],
  ],
  ['digitec', ['https://www.digitec.ch', 'https://helpcenter.connect.digitec.ch']],
  ['discord', ['https://discord.com']],
  ['disney', ['https://www.disneyplus.com']],
  ['docker', ['https://hub.docker.com', 'https://app.docker.com']],
  ['drive', ['https://drive.google.com', 'https://docs.google.com']],
  ['dropbox', ['https://www.dropbox.com']],
  ['ebay', ['https://www.ebay.com', 'https://cart.ebay.com']],
  ['epic', ['https://www.epicgames.com', 'https://store.epicgames.com']],
  ['figma', ['https://www.figma.com', 'https://help.figma.com']],
  ['facebook', ['https://www.facebook.com', 'https://accountscenter.facebook.com']],
  ['galaxus', ['https://www.galaxus.ch', 'https://cockpit.galaxus.ch']],
  ['github', ['https://github.com', 'https://gist.github.com']],
  ['gitlab', ['https://gitlab.com', 'https://customers.gitlab.com']],
  ['gmail', ['https://mail.google.com']],
  ['gog', ['https://www.gog.com']],
  [
    'google',
    [
      'https://www.google.com',
      'https://myaccount.google.com',
      'https://passwords.google.com',
      'https://one.google.com',
      'https://play.google.com',
      'https://myactivity.google.com',
      'https://takeout.google.com',
    ],
  ],
  ['googlecloud', ['https://console.cloud.google.com', 'https://docs.cloud.google.com']],
  [
    'hetzner',
    [
      'https://console.hetzner.com',
      'https://robot.hetzner.com',
      'https://accounts.hetzner.com',
      'https://konsoleh.hetzner.com',
      'https://status.hetzner.com',
      'https://docs.hetzner.com',
    ],
  ],
  ['instagram', ['https://www.instagram.com', 'https://accountscenter.instagram.com']],
  ['linkedin', ['https://www.linkedin.com']],
  ['linode', ['https://cloud.linode.com', 'https://techdocs.akamai.com']],
  ['nabucasa', ['https://account.nabucasa.com', 'https://support.nabucasa.com']],
  [
    'netcup',
    [
      'https://www.netcup.com',
      'https://www.customercontrolpanel.de',
      'https://www.servercontrolpanel.de',
      'https://www.netcup-status.de',
      'https://helpcenter.netcup.com',
    ],
  ],
  ['netflix', ['https://www.netflix.com']],
  [
    'notion',
    [
      'https://www.notion.com',
      'https://www.notion.so',
      'https://app.notion.com',
      'https://calendar.notion.so',
    ],
  ],
  ['npm', ['https://www.npmjs.com', 'https://docs.npmjs.com', 'https://status.npmjs.org']],
  ['outlook', ['https://outlook.live.com', 'https://account.microsoft.com']],
  [
    'ovh',
    [
      'https://www.ovhcloud.com',
      'https://manager.eu.ovhcloud.com',
      'https://www.status-ovhcloud.com',
      'https://help.ovhcloud.com',
    ],
  ],
  ['paypal', ['https://www.paypal.com']],
  ['photos', ['https://photos.google.com']],
  ['pinterest', ['https://www.pinterest.com']],
  ['plex', ['https://app.plex.tv', 'https://support.plex.tv']],
  ['portainer-business', ['https://www.portainer.io', 'https://docs.portainer.io']],
  ['primevideo', ['https://www.primevideo.com']],
  ['proxmox-shop', ['https://shop.proxmox.com']],
  ['reddit', ['https://www.reddit.com']],
  ['slack', ['https://slack.com']],
  ['spotify', ['https://www.spotify.com', 'https://open.spotify.com']],
  [
    'steam',
    [
      'https://store.steampowered.com',
      'https://steamcommunity.com',
      'https://help.steampowered.com',
    ],
  ],
  ['tailscale', ['https://login.tailscale.com']],
  [
    'teams',
    [
      'https://teams.microsoft.com',
      'https://www.microsoft.com',
      'https://teams.live.com',
      'https://admin.teams.microsoft.com',
      'https://support.microsoft.com',
    ],
  ],
  ['tiktok', ['https://www.tiktok.com']],
  ['todoist', ['https://app.todoist.com', 'https://www.todoist.com']],
  ['toggl', ['https://track.toggl.com', 'https://support.toggl.com']],
  ['trello', ['https://trello.com', 'https://support.atlassian.com']],
  ['twitch', ['https://www.twitch.tv']],
  ['vercel', ['https://vercel.com', 'https://www.vercel-status.com']],
  ['vultr', ['https://my.vultr.com', 'https://status.vultr.com', 'https://docs.vultr.com']],
  ['x', ['https://x.com']],
  ['youtube', ['https://www.youtube.com', 'https://studio.youtube.com']],
]);

const literal =
  /^\/(?:[a-zA-Z0-9_@-]+(?:\.html)?(?:\/[a-zA-Z0-9_@-]+(?:\.html)?)*\/?)?(?:#!?[a-zA-Z0-9_/:-]+)?$/;
// Paths with query strings or special characters must match a reviewed literal.
const fixedPaths = new Map<string, string[]>([
  [
    'proxmox-shop',
    [
      '/clientarea.php?action=services',
      '/clientarea.php?action=invoices',
      '/supporttickets.php',
      '/submitticket.php',
    ],
  ],
  [
    'cloudflare',
    [
      '/?to=/:account/domains',
      '/?to=/:account/workers-and-pages',
      '/?to=/:account/r2/overview',
      '/?to=/:account/billing',
    ],
  ],
  [
    'azure',
    [
      '/#browse/Microsoft.Compute/VirtualMachines',
      '/#create/Microsoft.VirtualMachine',
      '/#create/Microsoft.ResourceGroup',
    ],
  ],
  ['gmail', ['/mail/u/0/#inbox?compose=new']],
  ['vercel', ['/~/projects']],
  ['youtube', ['/playlist?list=WL', '/playlist?list=LL']],
]);

const id = z.string().regex(/^[a-z][a-z0-9-]*$/);
const label = z.string().trim().min(1).max(80);
const schema = z.strictObject({
  id,
  name: label,
  origin: z.string(),
  aliases: z.array(label).default([]),
  destinations: z
    .array(
      z.strictObject({
        id,
        name: label,
        command: label.optional(),
        aliases: z.array(label).default([]),
        path: z.string(),
        context: z.enum(['repository', 'mailbox', 'profile']).optional(),
        hint: label.optional(),
        createsOnOpen: z.literal(true).optional(),
        origin: z.string().optional(),
      }),
    )
    .nonempty(),
});

function checkNames(
  entries: { id: string; name: string; aliases: string[]; command?: string }[],
  scope: string,
) {
  const seen = new Map<string, string>();
  for (const { id, name, aliases, command } of entries) {
    if (command !== undefined && !aliases.includes(command))
      throw new Error(`Preferred command for ${scope}/${id} must be an existing alias: ${command}`);
    for (const term of [name, ...aliases]) {
      const key = normalize(term);
      if (!key) throw new Error(`Empty search term in ${scope}: ${term}`);
      const previous = seen.get(key);
      if (previous && previous !== id) {
        // An existing Nginx Proxy Manager instance and the npm registry both use npm.
        if (
          scope === 'services' &&
          key === 'npm' &&
          [id, previous].sort().join(',') === 'nginx,npm'
        )
          continue;
        // Google One and Play both manage subscriptions. Show both for "google cancel".
        if (
          scope === 'google' &&
          key === 'cancel' &&
          !entries.some((entry) => entry.command && normalize(entry.command) === key) &&
          [id, previous].sort().join(',') === 'one,play'
        )
          continue;
        throw new Error(`Conflicting alias "${key}" in ${scope}: ${previous} and ${id}`);
      }
      seen.set(key, id);
    }
  }
}

export function validateService(input: unknown): Service {
  const service = schema.parse(input);
  const { origin, destinations } = service;
  const allowed = origins.get(service.id);
  if ((isServerId(service.id) ? 'server' : allowed?.[0]) !== origin)
    throw new Error('Unapproved service origin');
  checkNames(destinations, service.id);
  const routes = new Set<string>();
  const seen = new Set<string>();
  for (const { id, path, context, origin: alternate, createsOnOpen, hint } of destinations) {
    if (createsOnOpen && !hint) throw new Error('Describe what opening this shortcut creates');
    if (alternate !== undefined && !allowed?.includes(alternate))
      throw new Error('Unapproved destination origin');
    if (seen.has(id)) throw new Error(`Duplicate destination: ${id}`);
    seen.add(id);
    let route = path;
    if (context === 'repository') {
      if (service.id !== 'github' || !path.startsWith('/{owner}/{repo}/') || alternate)
        throw new Error('Invalid repository path');
      route = path.replace('/{owner}/{repo}/', '/owner/repo/');
    } else if (context === 'profile') {
      if (service.id !== 'github' || path !== '/{username}' || alternate)
        throw new Error('Invalid profile path');
      route = '/octocat';
    } else if (context === 'mailbox') {
      if (service.id !== 'gmail' || !path.startsWith('/mail/u/{account}/'))
        throw new Error('Invalid mailbox path');
      route = path.replace('{account}', '0');
    }
    if (!literal.test(route) && !fixedPaths.get(service.id)?.includes(route)) {
      throw new Error(`Unsafe or unsupported path: ${path}`);
    }
    const base = origin === 'server' ? 'https://server.invalid' : (alternate ?? origin);
    const url = new URL(route, base);
    if (url.origin !== base) throw new Error('Unexpected origin');
    const key = (alternate ?? origin) + path;
    if (routes.has(key)) throw new Error('Duplicate route: ' + key);
    routes.add(key);
  }
  return service;
}

export function compileCatalog(): Catalog {
  const services = readdirSync('registry')
    .filter((file) => file.endsWith('.yaml'))
    .sort()
    .map((file) => {
      const data = parse(readFileSync('registry/' + file, 'utf8'), { maxAliasCount: 0 });
      const service = validateService(data);
      if (file !== service.id + '.yaml') throw new Error(`Service ID must match ${file}`);
      return service;
    });
  for (const id of [...origins.keys(), ...serverIds]) {
    if (!services.some((service) => service.id === id)) throw new Error('Missing service: ' + id);
  }
  checkNames(chromeService.destinations, chromeService.id);
  services.push(chromeService);
  checkNames(services, 'services');
  return { version: 1, services };
}
