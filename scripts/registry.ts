import { readFileSync, readdirSync } from 'node:fs';
import { parse } from 'yaml';
import { z } from 'zod';
import type { Catalog, Service } from '../src/core/types';

const origins = new Map([
  ['github', 'https://github.com'],
  ['gmail', 'https://mail.google.com'],
  ['youtube', 'https://www.youtube.com'],
  ['spotify', 'https://www.spotify.com'],
]);

const id = z.string().regex(/^[a-z][a-z0-9-]*$/);
const label = z.string().trim().min(1).max(80);
const schema = z.strictObject({
  id,
  name: label,
  origin: z.string(),
  destinations: z
    .array(
      z.strictObject({
        id,
        name: label,
        aliases: z.array(label),
        path: z.string(),
        context: z.enum(['repository', 'mailbox']).optional(),
        requiresSignIn: z.boolean().optional(),
      }),
    )
    .nonempty(),
});

export function validateService(input: unknown): Service {
  const service = schema.parse(input);
  const { origin, destinations } = service;
  if (origins.get(service.id) !== origin) throw new Error('Unapproved service origin');
  const seen = new Set<string>();
  for (const { id, path, context } of destinations) {
    if (seen.has(id)) throw new Error(`Duplicate destination: ${id}`);
    seen.add(id);
    let route = path;
    if (context === 'repository') {
      if (service.id !== 'github' || !path.startsWith('/{owner}/{repo}/'))
        throw new Error('Invalid repository path');
      route = path.replace('/{owner}/{repo}/', '/owner/repo/');
    } else if (context === 'mailbox') {
      if (service.id !== 'gmail' || !path.startsWith('/mail/u/{account}/'))
        throw new Error('Invalid mailbox path');
      route = path.replace('{account}', '0');
    }
    // Only literal segments, an optional fragment and YouTube's Watch Later query.
    if (
      !/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\/?(?:#[a-zA-Z0-9_/-]+)?$/.test(route) &&
      !(service.id === 'youtube' && route === '/playlist?list=WL')
    ) {
      throw new Error(`Unsafe or unsupported path: ${path}`);
    }
    if (new URL(route, origin).origin !== origin) throw new Error('Unexpected origin');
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
  return { version: 1, services };
}
