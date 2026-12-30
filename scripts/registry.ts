import { readFileSync, readdirSync } from 'node:fs';
import { normalize } from '../src/core/matching.ts';
import { parse } from 'yaml';
import { z } from 'zod';
import { isServerId, type Catalog, type Service } from '../src/core/types.ts';

const origins = new Map<string, string[]>([
  ['github', ['https://github.com']],
  ['gmail', ['https://mail.google.com']],
  ['youtube', ['https://www.youtube.com']],
  ['spotify', ['https://www.spotify.com']],
  [
    'google',
    [
      'https://www.google.com',
      'https://myaccount.google.com',
      'https://passwords.google.com',
      'https://one.google.com',
      'https://play.google.com',
    ],
  ],
  ['reddit', ['https://www.reddit.com']],
  ['discord', ['https://discord.com']],
  ['amazon', ['https://www.amazon.com']],
  ['netflix', ['https://www.netflix.com']],
  ['disney', ['https://www.disneyplus.com']],
  ['x', ['https://x.com']],
  ['linkedin', ['https://www.linkedin.com']],
  ['nabucasa', ['https://account.nabucasa.com']],
  ['proxmox-shop', ['https://shop.proxmox.com']],
  ['portainer-business', ['https://www.portainer.io']],
  ['brack', ['https://www.brack.ch']],
  ['digitec', ['https://www.digitec.ch', 'https://helpcenter.connect.digitec.ch']],
  ['galaxus', ['https://www.galaxus.ch', 'https://cockpit.galaxus.ch']],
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
        aliases: z.array(label).default([]),
        path: z.string(),
        context: z.enum(['repository', 'mailbox', 'profile']).optional(),
        hint: label.optional(),
        origin: z.string().optional(),
      }),
    )
    .nonempty(),
});

function checkNames(entries: { id: string; name: string; aliases: string[] }[], scope: string) {
  const seen = new Map<string, string>();
  for (const { id, name, aliases } of entries) {
    for (const term of [name, ...aliases]) {
      const key = normalize(term);
      if (!key) throw new Error(`Empty search term in ${scope}: ${term}`);
      const previous = seen.get(key);
      if (previous && previous !== id) {
        // Google One and Play both manage subscriptions. Show both for "google cancel".
        if (
          scope === 'google' &&
          key === 'cancel' &&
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
  for (const { id, path, context, origin: alternate } of destinations) {
    if (alternate !== undefined && !allowed?.includes(alternate))
      throw new Error('Unapproved destination origin');
    if (seen.has(id)) throw new Error(`Duplicate destination: ${id}`);
    seen.add(id);
    let route = path;
    if (context === 'repository') {
      if (service.id !== 'github' || !path.startsWith('/{owner}/{repo}/'))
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
    // Only reviewed, fixed links can include a query string.
    const literal =
      /^\/(?:[a-zA-Z0-9_@-]+(?:\.html)?(?:\/[a-zA-Z0-9_@-]+(?:\.html)?)*\/?)?(?:#!?[a-zA-Z0-9_/:-]+)?$/;
    if (
      !literal.test(route) &&
      !(service.id === 'proxmox-shop' && route === '/clientarea.php?action=services') &&
      !(service.id === 'youtube' && /^\/playlist\?list=(WL|LL)$/.test(route))
    ) {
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
  checkNames(services, 'services');
  return { version: 1, services };
}
