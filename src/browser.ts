import type { Catalog, Shortcut } from './core/types';
import type { Result } from './core/resolve';
import { readSettings, updateSettings } from './storage';
import { currentPage, navigationUrl } from './core/urls';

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

async function loadData(source: Promise<chrome.tabs.Tab | undefined>) {
  const [response, tab, commands] = await Promise.all([
    fetch(chrome.runtime.getURL('catalog.json')),
    source,
    chrome.commands.getAll(),
  ]);
  if (!response.ok) throw new Error('pspsps could not load its destinations.');
  sourceWindow = tab?.windowId;
  const [catalog, data]: [Catalog, Record<string, unknown>] = await Promise.all([
    response.json(),
    chrome.storage.local.get(null),
  ]);
  const binding = commands.find((command) => command.name === 'open-jump')?.shortcut;
  const incognito = !!tab?.incognito;
  return {
    tab,
    catalog,
    settings: readSettings(data, incognito),
    binding,
    incognito,
    welcome: !incognito && !data.welcomed,
  };
}

export async function loadPopup() {
  const { tab, ...data } = await loadData(sourceTab());
  const page = currentPage(tab?.url);
  return {
    ...data,
    page,
    tabId: tab?.id,
    title: page?.protocol === 'https:' ? tab?.title : undefined,
  };
}

export async function loadExplore() {
  return loadData(chrome.tabs.getCurrent());
}

export async function openExplore() {
  await chrome.tabs.create({ windowId: sourceWindow, url: chrome.runtime.getURL('explore.html') });
  dismiss();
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
  if (learn)
    await updateSettings({ kind: 'use', key: result.key }).catch(() =>
      console.warn('Could not update suggestions.'),
    );
  if (newTab) await chrome.tabs.create({ windowId: sourceWindow, url: destination });
  else if (tabId !== undefined) await chrome.tabs.update(tabId, { url: destination });
}

export async function openShortcuts() {
  await chrome.tabs.create({ windowId: sourceWindow, url: 'chrome://extensions/shortcuts' });
  dismiss();
}
