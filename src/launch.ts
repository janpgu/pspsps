import { loadSettings } from './storage';
import type { Catalog } from './core/types';
export const embedded = window !== window.top;

export const detached = !embedded && location.search === '?window';

export function dismiss() {
  if (embedded) window.dispatchEvent(new Event('pspsps:dismiss'));
  else window.close();
}

export async function sourceTab(ticket: string) {
  if (!embedded && !detached)
    return (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  const source: chrome.tabs.Tab | number | null = await chrome.runtime.sendMessage({
    type: detached ? 'pspsps:window' : 'pspsps:open',
    ticket,
  });
  if (!source) throw new Error('Unrecognized frame');
  return typeof source === 'number' ? chrome.tabs.get(source) : source;
}

let bundledCatalog: Promise<Catalog> | undefined;
export async function loadData(tab: chrome.tabs.Tab | undefined) {
  bundledCatalog ??= fetch(chrome.runtime.getURL('catalog.json')).then(
    (response): Promise<Catalog> => {
      if (!response.ok) throw new Error('pspsps could not load its destinations.');
      return response.json();
    },
  );
  const [catalog, commands, { raw, recovery }] = await Promise.all([
    bundledCatalog,
    chrome.commands.getAll(),
    loadSettings(),
  ]);

  const binding = commands.find((command) => command.name === 'open-jump')?.shortcut;
  const incognito = !!tab?.incognito;
  return {
    tab,
    catalog,
    raw,
    recovery,
    binding,
    incognito,
    welcome: !incognito && !recovery && !raw.welcomed,
  };
}
