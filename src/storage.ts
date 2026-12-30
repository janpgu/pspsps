import { marketplaces } from './core/amazon';
import { servicePreference, setService, type ServicePreference } from './core/personalization';
import { preferences, recordUse } from './core/suggestions';
import { parseBackup, planImport, type ImportMode } from './core/backup';
import type { Catalog, Shortcut, Settings } from './core/types';
import { githubUsername, validateShortcut } from './core/urls';

const prefix = 'shortcut:';
const version = 1;

export type Restore = {
  kind: 'restore';
  file: string;
  mode: ImportMode;
  includeUsage: boolean;
  expected: string;
};

export type Change =
  | { kind: 'pin'; key: string; pinned: boolean }
  | { kind: 'learn'; enabled: boolean }
  | { kind: 'reset' }
  | { kind: 'use'; key: string; choice?: string }
  | { kind: 'service'; preference: ServicePreference }
  | { kind: 'profile'; username: string }
  | { kind: 'market'; code: string }
  | { kind: 'save'; item: Shortcut }
  | { kind: 'remove'; id: string }
  | { kind: 'welcome' };

export function readSettings(data: Record<string, unknown>, incognito: boolean): Settings {
  const saved: Shortcut[] = [];
  let unavailable = 0;
  for (const [key, value] of Object.entries(data)) {
    if (!key.startsWith(prefix) || value === false) continue;
    try {
      const item = validateShortcut(value);
      if (prefix + item.id !== key) throw new Error('Invalid shortcut ID');
      saved.push(item);
    } catch {
      // A newer version may understand this record. Leave the original intact.
      unavailable++;
    }
  }
  const prefs = preferences(data);
  if (Array.isArray(data.services)) {
    prefs.services = [];
    for (const row of data.services) {
      try {
        prefs.services.push(servicePreference(row));
      } catch {
        unavailable++;
      }
    }
  }
  if (incognito) {
    prefs.usage = null;
    delete prefs.choices;
  }
  let username = '';
  if (data.githubUsername) {
    try {
      username = githubUsername(data.githubUsername);
    } catch {
      unavailable++;
    }
  }
  return {
    username,
    learningConfigured: data.usage !== undefined,
    saved,
    unavailable,
    prefs,
    defaultMarket: marketplaces.find((store) => store.code === data.amazonMarket)?.code ?? '',
  };
}

export function storagePatch(
  data: Record<string, unknown>,
  change: Change,
): Record<string, unknown> {
  const { pins, usage, choices } = preferences(data);
  switch (change.kind) {
    case 'pin': {
      const next = new Set(pins);
      if (change.pinned) next.add(change.key);
      else next.delete(change.key);
      return { pins: [...next] };
    }
    case 'service': {
      const current = Array.isArray(data.services) ? data.services.map(servicePreference) : [];
      const services = setService(current, change.preference);
      const previous = current.find((site) => site.id === change.preference.id);
      if ((previous?.alias ?? '') !== change.preference.alias && choices) {
        const keep = (key: string) => key.split(/[:/]/, 1)[0] !== change.preference.id;
        return {
          services,
          choices: Object.fromEntries(Object.entries(choices).filter(([key]) => keep(key))),
        };
      }
      return { services };
    }
    case 'use':
      if (!usage) return {};
      return {
        usage: recordUse(usage, change.key),
        ...(change.choice ? { choices: recordUse(choices ?? {}, change.choice) } : {}),
      };
    case 'learn':
      return {
        usage: change.enabled ? (usage ?? {}) : null,
        ...(!change.enabled && { choices: {} }),
      };
    case 'reset':
      return usage ? { usage: {}, choices: {} } : {};
    case 'remove': {
      const removed = 'saved:' + change.id;
      const keep = (key: string) => key !== removed && !key.startsWith(removed + ':');
      return {
        pins: pins.filter(keep),
        usage: usage && Object.fromEntries(Object.entries(usage).filter(([key]) => keep(key))),
      };
    }
    case 'profile': {
      const username = change.username === '' ? '' : githubUsername(change.username);
      if (username) return { githubUsername: username };
      if (usage) delete usage['github:profile'];
      return { githubUsername: '', pins: pins.filter((key) => key !== 'github:profile'), usage };
    }
    case 'market':
      return { amazonMarket: change.code };
    case 'save': {
      const item = validateShortcut(change.item);
      return { [prefix + item.id]: item };
    }
    case 'welcome':
      return { welcomed: true };
  }
}

export function snapshot(settings: Settings) {
  return JSON.stringify({
    ...settings,
    saved: [...settings.saved].sort((a, b) => a.id.localeCompare(b.id)),
    prefs: {
      ...settings.prefs,
      usage: settings.prefs.usage && Object.entries(settings.prefs.usage).sort(),
    },
  });
}

export function restorePatch(current: Settings, request: Restore, catalog: Catalog) {
  if (current.unavailable)
    throw new Error('Some shortcuts are unavailable. Update pspsps before restoring.');
  if (request.expected !== snapshot(current))
    throw new Error('Your saved data changed. Choose the file again to review it.');
  if (request.mode !== 'merge' && request.mode !== 'replace')
    throw new Error('Invalid restore mode.');
  const file = parseBackup(request.file, catalog);
  const plan = planImport(current, file, request.mode, request.includeUsage === true);
  const patch: Record<string, unknown> = {
    storageVersion: version,
    amazonMarket: plan.defaultMarket,
    githubUsername: plan.username,
    pins: plan.pins,
    usage: plan.usage,
  };
  if (current.prefs.services || plan.services.length) patch.services = plan.services;
  if (current.prefs.choices && (request.mode === 'replace' || !plan.usage)) patch.choices = {};
  for (const item of plan.shortcuts) patch[prefix + item.id] = item;
  // Retire old IDs in the same write as the new settings. Cleanup can be interrupted safely.
  const retired = current.saved.map((item) => prefix + item.id).filter((key) => !(key in patch));
  for (const key of retired) patch[key] = false;
  return { patch, retired };
}

// All views, including embedded frames, share one writer in the extension worker.
export async function writeSettings(change: Change | Restore) {
  return navigator.locks.request('pspsps-settings', async () => {
    const storage = chrome.storage.local;
    const data = await storage.get(
      change.kind === 'restore' ? null : ['storageVersion', 'pins', 'usage', 'choices', 'services'],
    );
    if (data.storageVersion !== undefined && data.storageVersion !== version)
      throw new Error('Update pspsps before changing settings saved by a different version.');
    if (change.kind === 'restore') {
      const response = await fetch(chrome.runtime.getURL('catalog.json'));
      if (!response.ok) throw new Error('Could not load the shortcut catalog.');
      const { patch, retired } = restorePatch(
        readSettings(data, false),
        change,
        await response.json(),
      );
      await storage.set(patch);
      if (retired.length)
        await storage
          .remove(retired)
          .catch(() => console.warn('Could not remove empty shortcut records.'));
      return;
    }
    const patch = storagePatch(data, change);
    // Unversioned installs already use individual shortcut keys. Adopt them in place.
    if (data.storageVersion === undefined) patch.storageVersion = version;
    if (Object.keys(patch).length) await storage.set(patch);
    if (change.kind === 'remove') await storage.remove(prefix + change.id);
  });
}

export async function updateSettings(change: Change | Restore) {
  const reply: { error?: string } = await chrome.runtime.sendMessage({
    type: 'pspsps:settings',
    change,
  });
  if (reply.error) throw new Error(reply.error);
}
