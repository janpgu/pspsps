import type { Catalog, Shortcut } from './core/types';
import { marketplaces } from './core/amazon';
import type { Result } from './core/resolve';
import { preferences, recordUse, type Preferences } from './core/suggestions';
import { currentPage, navigationUrl, validateShortcut } from './core/urls';

const prefix = 'shortcut:';

export const embedded = window !== window.top;

export const detached = !embedded && location.search === '?window';
let sourceWindow: number | undefined;

export function dismiss() {
  if (embedded) window.parent.postMessage('pspsps:close', '*');
  else window.close();
}

async function sourceTab() {
  if (!embedded && !detached)
    return (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  const id = await chrome.runtime.sendMessage({
    type: detached ? 'pspsps:window' : 'pspsps:open',
    ticket: location.hash.slice(1),
  });
  if (typeof id !== 'number') throw new Error('Unrecognized frame');
  return chrome.tabs.get(id);
}

export async function loadPopup() {
  const tab = await sourceTab();
  sourceWindow = tab?.windowId;
  const [response, data, commands] = await Promise.all([
    fetch(chrome.runtime.getURL('catalog.json')),
    chrome.storage.local.get(null),
    chrome.commands.getAll(),
  ]);
  if (!response.ok) throw new Error('pspsps could not load its destinations.');
  const catalog: Catalog = await response.json();
  const saved = Object.entries(data)
    .filter(([key]) => key.startsWith(prefix))
    .map(([, value]) => validateShortcut(value as Shortcut));
  const binding = commands.find((command) => command.name === 'open-jump')?.shortcut;
  const defaultMarket = marketplaces.find((store) => store.code === data.amazonMarket)?.code ?? '';
  const prefs = preferences(data);
  const incognito = !!tab?.incognito;
  if (incognito) prefs.usage = null;
  return {
    catalog,
    saved,
    defaultMarket,
    binding,
    page: currentPage(tab?.url),
    tabId: tab?.id,
    prefs,
    incognito,
    welcome: !incognito && !data.welcomed,
  };
}

export async function saveMarket(code: string) {
  if (!code) await chrome.storage.local.remove('amazonMarket');
  else await chrome.storage.local.set({ amazonMarket: code });
}

export async function saveShortcut(input: Shortcut) {
  const item = validateShortcut(input);
  await chrome.storage.local.set({ [prefix + item.id]: item });
  return item;
}

export async function removeShortcut(id: string) {
  const prefs = preferences(await chrome.storage.local.get(['pins', 'usage']));
  const removed = 'saved:' + id;
  const keep = (key: string) => key !== removed && !key.startsWith(removed + ':');
  prefs.pins = prefs.pins.filter(keep);
  if (prefs.usage)
    prefs.usage = Object.fromEntries(Object.entries(prefs.usage).filter(([key]) => keep(key)));
  await chrome.storage.local.set({ ...prefs });
  await chrome.storage.local.remove(prefix + id);
  return prefs.pins;
}

export function updatePreferences(change: Partial<Preferences>) {
  return chrome.storage.local.set({ ...change });
}

async function remember(key: string) {
  const { usage } = preferences(await chrome.storage.local.get('usage'));
  if (usage) await updatePreferences({ usage: recordUse(usage, key) });
}

export async function navigate(
  tabId: number | undefined,
  result: Result,
  newTab: boolean,
  saved: Shortcut[],
  learn: boolean,
) {
  const destination = navigationUrl(result.url, saved);
  if (!newTab && tabId === undefined)
    throw new Error('No active tab. Try opening a new tab instead.');
  // The popup can disappear as soon as Chrome starts navigating.
  if (learn) await remember(result.key).catch(() => console.warn('Could not update suggestions.'));
  if (newTab) await chrome.tabs.create({ windowId: sourceWindow, url: destination });
  else if (tabId !== undefined) await chrome.tabs.update(tabId, { url: destination });
  dismiss();
}

export async function openShortcuts() {
  await chrome.tabs.create({ windowId: sourceWindow, url: 'chrome://extensions/shortcuts' });
  dismiss();
}
