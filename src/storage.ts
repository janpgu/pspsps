import { marketplaces } from './core/amazon';
import { preferences, recordUse } from './core/suggestions';
import type { Shortcut } from './core/types';
import { validateShortcut } from './core/urls';

const prefix = 'shortcut:';
const version = 1;

export type Change =
  | { kind: 'pin'; key: string; pinned: boolean }
  | { kind: 'learn'; enabled: boolean }
  | { kind: 'reset' }
  | { kind: 'use'; key: string }
  | { kind: 'market'; code: string }
  | { kind: 'save'; item: Shortcut }
  | { kind: 'remove'; id: string }
  | { kind: 'welcome' };

export function readSettings(data: Record<string, unknown>, incognito: boolean) {
  const saved: Shortcut[] = [];
  let unavailable = 0;
  for (const [key, value] of Object.entries(data)) {
    if (!key.startsWith(prefix)) continue;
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
  if (incognito) prefs.usage = null;
  return {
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
  const { pins, usage } = preferences(data);
  switch (change.kind) {
    case 'pin': {
      const next = new Set(pins);
      if (change.pinned) next.add(change.key);
      else next.delete(change.key);
      return { pins: [...next] };
    }
    case 'use':
      return usage ? { usage: recordUse(usage, change.key) } : {};
    case 'learn':
      return { usage: change.enabled ? (usage ?? {}) : null };
    case 'reset':
      return usage ? { usage: {} } : {};
    case 'remove': {
      const removed = 'saved:' + change.id;
      const keep = (key: string) => key !== removed && !key.startsWith(removed + ':');
      return {
        pins: pins.filter(keep),
        usage: usage && Object.fromEntries(Object.entries(usage).filter(([key]) => keep(key))),
      };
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

// All views, including embedded frames, share one writer in the extension worker.
export async function writeSettings(change: Change) {
  return navigator.locks.request('pspsps-settings', async () => {
    const storage = chrome.storage.local;
    const data = await storage.get(['storageVersion', 'pins', 'usage']);
    if (data.storageVersion !== undefined && data.storageVersion !== version)
      throw new Error('Update pspsps before changing settings saved by a different version.');
    const patch = storagePatch(data, change);
    // Unversioned installs already use individual shortcut keys. Adopt them in place.
    if (data.storageVersion === undefined) patch.storageVersion = version;
    if (Object.keys(patch).length) await storage.set(patch);
    if (change.kind === 'remove') await storage.remove(prefix + change.id);
  });
}

export async function updateSettings(change: Change) {
  const reply: { error?: string } = await chrome.runtime.sendMessage({
    type: 'pspsps:settings',
    change,
  });
  if (reply.error) throw new Error(reply.error);
}
