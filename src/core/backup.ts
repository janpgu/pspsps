import { marketplaces } from './amazon';
import { normalize } from './matching';
import { servicePreference, setService, type ServicePreference } from './personalization';
import type { Usage } from './suggestions';
import type { Catalog, Shortcut, Settings } from './types';
import { githubUsername, privateUrl, validateShortcut } from './urls';

export const maxBackupBytes = 5 * 1024 * 1024;
export type ImportMode = 'merge' | 'replace';
export interface Backup {
  format: 'pspsps';
  version: 1;
  shortcuts: Shortcut[];
  pins: string[];
  preferences: {
    amazonMarket: string;
    githubUsername: string;
    suggestFrequent: boolean;
    services?: ServicePreference[];
  };
  usage?: Usage;
}

export function makeBackup(settings: Settings, includeUsage: boolean): Backup {
  const { saved, prefs, defaultMarket, username } = settings;
  return {
    format: 'pspsps',
    version: 1,
    shortcuts: saved,
    pins: prefs.pins,
    preferences: {
      amazonMarket: defaultMarket,
      githubUsername: username,
      suggestFrequent: prefs.usage !== null,
      ...(prefs.services?.length && { services: prefs.services }),
    },
    ...(includeUsage && prefs.usage ? { usage: prefs.usage } : {}),
  };
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Look up references in the backup itself, never in the importing user's library.
export function pinLabel(catalog: Catalog, shortcuts: Shortcut[], username: string) {
  const saved = new Map(shortcuts.map((item) => [item.id, item]));
  const services = new Map(catalog.services.map((site) => [site.id, site]));
  return (key: string) => {
    const parts = key.split(':');
    if (parts.length > 4 || parts.includes('')) return;
    if (parts[0] === 'saved') {
      const item = saved.get(parts[1] ?? '');
      if (!item) return;
      if (parts.length === 2) return item.kind === 'server' ? undefined : item.name;
      const service = parts[2]!;
      const destination = services.get(service)?.destinations.find((d) => d.id === parts[3]);
      if (item.kind === 'server' && item.service === service) {
        if (parts.length === 3) return item.name;
        if (destination) return item.name + ' · ' + destination.name;
      }
      if (item.kind === 'project' && service === 'github' && destination?.context === 'repository')
        return item.name + ' · ' + destination.name;
      return;
    }
    const site = services.get(parts[0]!);
    if (!site || site.origin === 'server') return;
    let name = site.name;
    if (site.id === 'amazon') {
      const code = parts.pop();
      const market = marketplaces.find((m) => m.code === code);
      if (!market) return;
      name += ' · ' + market.name;
    }
    if (parts.length === 1) return name;
    if (parts.length !== 2) return;
    const destination = site.destinations.find((d) => d.id === parts[1]);
    if (!destination || (destination.context === 'profile' && !username)) return;
    return name + ' · ' + destination.name;
  };
}

export function parseBackup(text: string, catalog: Catalog): Backup {
  if (new TextEncoder().encode(text).length > maxBackupBytes)
    throw new Error('Choose a backup smaller than 5 MB.');
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error('Choose a valid JSON backup.');
  }
  if (!object(file) || file.format !== 'pspsps') throw new Error('Choose a pspsps backup.');
  if (file.version !== 1) throw new Error('Unsupported backup version. Check for a pspsps update.');
  if (!Array.isArray(file.shortcuts) || !Array.isArray(file.pins) || !object(file.preferences))
    throw new Error('Incomplete backup. Check shortcuts, pins and preferences.');
  const { amazonMarket, githubUsername: username, suggestFrequent } = file.preferences;
  if (
    typeof suggestFrequent !== 'boolean' ||
    typeof amazonMarket !== 'string' ||
    (amazonMarket && !marketplaces.some((store) => store.code === amazonMarket))
  )
    throw new Error('Invalid preferences in the backup.');
  const profile = username === '' ? '' : githubUsername(username);
  const ids = new Set<string>();
  const shortcuts = file.shortcuts.map((raw: unknown, i) => {
    try {
      const item = validateShortcut(raw);
      if (item.kind === 'project' && object(raw)) privateUrl(String(raw.url));
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(item.id) || ids.has(item.id))
        throw new Error('Invalid or repeated shortcut ID.');
      ids.add(item.id);
      return item;
    } catch (error) {
      throw new Error(
        'Shortcut ' +
          (i + 1) +
          ' · ' +
          (error instanceof Error ? error.message : 'Invalid shortcut.'),
      );
    }
  });
  const label = pinLabel(catalog, shortcuts, profile);
  const valid = (key: unknown): key is string => typeof key === 'string' && !!label(key);
  if (!file.pins.every(valid)) throw new Error('A pin refers to an unknown shortcut.');
  const backup: Backup = {
    format: 'pspsps',
    version: 1,
    shortcuts,
    pins: [...new Set(file.pins)],
    preferences: { amazonMarket, githubUsername: profile, suggestFrequent },
  };
  if (file.preferences.services !== undefined) {
    const rows = file.preferences.services;
    if (!Array.isArray(rows) || rows.length > catalog.services.length)
      throw new Error('Invalid service preferences.');
    let services: ServicePreference[] = [];
    for (const row of rows) {
      const entry = servicePreference(row);
      if (
        !catalog.services.some((s) => s.id === entry.id) ||
        services.some((s) => s.id === entry.id)
      )
        throw new Error('Unknown or repeated service.');
      services = setService(services, entry);
    }
    if (services.length) backup.preferences.services = services;
  }
  if (file.usage !== undefined) {
    if (!suggestFrequent || !object(file.usage)) throw new Error('Invalid usage scores.');
    const usage: Usage = {};
    for (const [key, score] of Object.entries(file.usage)) {
      if (!valid(key) || typeof score !== 'number' || !Number.isFinite(score) || score <= 0)
        throw new Error('Invalid usage score or shortcut.');
      usage[key] = score;
    }
    backup.usage = usage;
  }
  return backup;
}

function identity(item: Shortcut) {
  return JSON.stringify([
    normalize(item.name),
    item.kind,
    item.kind === 'server' ? item.service : '',
    item.url,
  ]);
}

export function planImport(local: Settings, file: Backup, mode: ImportMode, includeUsage: boolean) {
  const merge = mode === 'merge';
  const shortcuts = merge ? [...local.saved] : [];
  const byId = new Map(local.saved.map((item) => [item.id, item]));
  const byName = new Map(local.saved.map((item) => [normalize(item.name), item]));
  const known = new Map(shortcuts.map((item) => [identity(item), item]));
  const ids = new Map<string, string>();
  const rows = file.shortcuts.map((item) => {
    const duplicate = known.get(identity(item));
    if (duplicate) {
      ids.set(item.id, duplicate.id);
      return { item, status: 'Duplicate' };
    }
    const conflict = byId.get(item.id) ?? byName.get(normalize(item.name));
    if (merge && conflict) return { item, status: 'Conflict', conflict };
    ids.set(item.id, item.id);
    known.set(identity(item), item);
    byName.set(normalize(item.name), item);
    shortcuts.push(item);
    return { item, status: merge ? 'Add' : 'Restore' };
  });
  const { amazonMarket, githubUsername: profile, suggestFrequent } = file.preferences;
  const username = (merge && local.username) || profile;
  function remap(key: string) {
    if (key === 'github:profile' && profile.toLowerCase() !== username.toLowerCase()) return;
    if (!key.startsWith('saved:')) return key;
    const [, id, ...rest] = key.split(':');
    const target = ids.get(id!);
    if (target) return ['saved', target, ...rest].join(':');
  }
  const pins = new Set(merge ? local.prefs.pins : []);
  const pinRows = file.pins.map((key) => {
    const target = remap(key);
    const status = !target ? 'Skipped' : pins.has(target) ? 'Pinned' : 'Add';
    if (target) pins.add(target);
    return { key, status };
  });
  let services = merge ? [...(local.prefs.services ?? [])] : [];
  for (const entry of file.preferences.services ?? []) {
    if (
      services.some(
        (site) =>
          site.id === entry.id || (entry.alias && normalize(site.alias) === normalize(entry.alias)),
      )
    )
      continue;
    services = setService(services, entry);
  }
  const learning = merge && local.learningConfigured ? local.prefs.usage !== null : suggestFrequent;
  const usage: Usage | null = learning ? { ...(merge ? local.prefs.usage : {}) } : null;
  if (includeUsage && usage && file.usage) {
    for (const [key, score] of Object.entries(file.usage)) {
      const target = remap(key);
      if (target) usage[target] = Math.max(usage[target] ?? 0, score);
    }
  }
  return {
    rows,
    pinRows,
    services,
    shortcuts,
    pins: [...pins],
    usage,
    username,
    defaultMarket: (merge && local.defaultMarket) || amazonMarket,
  };
}
