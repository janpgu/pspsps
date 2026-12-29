import type { Catalog, Shortcut } from './core/types';
import { marketplaces } from './core/amazon';
import { currentPage, navigationUrl, validateShortcut } from './core/urls';

const prefix = 'shortcut:';

export const embedded = window !== window.top;

export const detached = !embedded && location.search === '?window';
let sourceWindow: number | undefined;

export function dismiss() {
  if (embedded) window.parent.postMessage('jump:close', '*');
  else window.close();
}

async function sourceTab() {
  if (!embedded && !detached)
    return (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  const id = await chrome.runtime.sendMessage({
    type: detached ? 'jump:window' : 'jump:open',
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
  if (!response.ok) throw new Error('Jump could not load its destinations.');
  const catalog: Catalog = await response.json();
  const saved = Object.entries(data)
    .filter(([key]) => key.startsWith(prefix))
    .map(([, value]) => validateShortcut(value as Shortcut));
  const binding = commands.find((command) => command.name === 'open-jump')?.shortcut;
  const defaultMarket = marketplaces.find((store) => store.code === data.amazonMarket)?.code ?? '';
  return { catalog, saved, defaultMarket, binding, page: currentPage(tab?.url), tabId: tab?.id };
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

export function removeShortcut(id: string) {
  return chrome.storage.local.remove(prefix + id);
}

export async function navigate(
  tabId: number | undefined,
  url: string,
  newTab: boolean,
  saved: Shortcut[],
) {
  const destination = navigationUrl(url, saved);
  if (newTab) await chrome.tabs.create({ windowId: sourceWindow, url: destination });
  else {
    if (tabId === undefined) throw new Error('No active tab. Try opening a new tab instead.');
    await chrome.tabs.update(tabId, { url: destination });
  }
  dismiss();
}

export async function openShortcuts() {
  await chrome.tabs.create({ windowId: sourceWindow, url: 'chrome://extensions/shortcuts' });
  dismiss();
}
