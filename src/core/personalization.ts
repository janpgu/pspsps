import { normalize } from './matching';
import type { Catalog } from './types';

export interface ServicePreference {
  id: string;
  alias: string;
  hidden: boolean;
}

export function servicePreference(value: unknown): ServicePreference {
  if (
    !value ||
    typeof value !== 'object' ||
    !('id' in value) ||
    typeof value.id !== 'string' ||
    !/^[a-z0-9-]+$/.test(value.id) ||
    !('hidden' in value) ||
    typeof value.hidden !== 'boolean' ||
    !('alias' in value) ||
    typeof value.alias !== 'string'
  )
    throw new Error('Invalid service preference.');
  const alias = value.alias.trim().replace(/\s+/g, ' ');
  if (alias && (alias.length > 32 || !normalize(alias)))
    throw new Error('Use up to 32 characters and include a letter or number.');
  return { id: value.id, hidden: value.hidden, alias };
}

export function setService(current: ServicePreference[], preference: ServicePreference) {
  const next = servicePreference(preference);
  const rest = current.filter((entry) => entry.id !== next.id);
  if (!next.alias && !next.hidden) return rest;
  if (next.alias && rest.some((entry) => normalize(entry.alias) === normalize(next.alias)))
    throw new Error('Another service already uses this alias.');
  return [...rest, next];
}

export function personalize(catalog: Catalog, overrides?: ServicePreference[]): Catalog {
  if (!overrides?.length) return catalog;
  const byId = new Map(overrides.map((entry) => [entry.id, entry]));
  const services = catalog.services
    .filter((site) => !byId.get(site.id)?.hidden)
    .map((site) => {
      const alias = byId.get(site.id)?.alias;
      return alias ? { ...site, aliases: [...site.aliases, alias] } : site;
    });
  return { ...catalog, services };
}
