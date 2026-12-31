import { marketplaces } from './amazon';
import type { ServicePreference } from './personalization';
import type { Candidate, Result } from './resolve';

export type Usage = Record<string, number>;
export interface Preferences {
  pins: string[];
  usage: Usage | null;
  choices?: Usage;
  services?: ServicePreference[];
}

export function preferences(data: Record<string, unknown>): Preferences {
  const pins = Array.isArray(data.pins)
    ? data.pins.filter((key): key is string => typeof key === 'string')
    : [];
  const prefs: Preferences = {
    pins: [...new Set(pins)],
    usage: data.usage === null ? null : scores(data.usage),
  };
  if (prefs.usage && data.choices) prefs.choices = scores(data.choices);
  return prefs;
}

function scores(value: unknown) {
  const valid: Usage = {};
  if (value && typeof value === 'object') {
    for (const [key, count] of Object.entries(value)) {
      if (typeof count === 'number' && Number.isFinite(count) && count > 0) valid[key] = count;
    }
  }
  return valid;
}

// Fade older choices as new ones are made, without recording times or a navigation log.
export function recordUse(usage: Usage, key: string): Usage {
  const next: Usage = {};
  for (const [id, count] of Object.entries(usage)) {
    const score = count * 0.95;
    if (score >= 0.1) next[id] = score;
  }
  next[key] = (next[key] ?? 0) + 1;
  return next;
}

type Market = (typeof marketplaces)[number];

export function forMarket<T extends Result>(item: T, market: Market): T {
  return {
    ...item,
    key: item.key + ':' + market.code,
    url: 'https://www.' + market.domain + new URL(item.url).pathname,
    detail: market.name,
  };
}

const defaults = ['Gmail', 'YouTube', 'Spotify', 'GitHub', 'Google', 'Netflix', 'LinkedIn'];

export function suggestions(
  candidates: Candidate[],
  market: Market | undefined,
  here: string | undefined,
  { pins, usage }: Preferences,
): Result[] {
  const pinned = new Set(pins);
  const items = candidates
    .flatMap((item) => {
      // Only suggest immediate file creation when the user has pinned it.
      if (item.destination?.createsOnOpen && !pinned.has(item.key)) return [];
      if (!item.amazon) return [item];
      // An explicit pin keeps the chosen store, even when there is no default.
      return marketplaces
        .filter((store) => store === market || pinned.has(item.key + ':' + store.code))
        .map((store) => forMarket(item, store));
    })
    .filter((item) => item.url.replace(/\/$/, '') !== here);

  const byKey = new Map(items.map((item) => [item.key, item]));
  const favorites = pins.flatMap((key) => byKey.get(key) ?? []);
  const weight = (item: Candidate) => usage?.[item.key] ?? 0;
  const ranked = items
    .filter((item) => !pinned.has(item.key) && (!item.homepage || weight(item) > 1))
    .sort((a, b) => weight(b) - weight(a));
  const local = ranked.filter((item) => item.contextual);
  const frequent = ranked.filter((item) => !item.private && !item.contextual && weight(item) > 1);
  const rest = defaults.flatMap(
    (name) =>
      items.find(
        (item) => item.service === name && !item.private && !item.contextual && !item.homepage,
      ) ?? [],
  );
  const results: Result[] = [];
  const seen = new Set<string>();
  for (const item of [
    ...favorites,
    ...local.slice(0, 4),
    ...frequent,
    ...rest,
    ...local.slice(4),
  ]) {
    if (seen.has(item.url)) continue;
    seen.add(item.url);
    results.push(item);
    if (results.length >= Math.max(7, favorites.length + 3)) break;
  }
  return results;
}
