import { isChromePage } from './core/chrome';
import type { Shortcut } from './core/types';
import type { Result } from './core/resolve';
import { readSettings, updateSettings } from './storage';
import { currentPage, navigationUrl } from './core/urls';

import { loadData, dismiss } from './launch';

let sourceWindow: number | undefined;
export function popupData({ tab, raw, ...data }: Awaited<ReturnType<typeof loadData>>) {
  sourceWindow = tab?.windowId;
  const page = currentPage(tab?.url);
  return {
    ...data,
    settings: readSettings(raw, data.incognito),
    page,
    tabId: tab?.id,
    title: page?.protocol === 'https:' ? tab?.title : undefined,
  };
}

export async function loadExplore() {
  const { tab, raw, ...data } = await loadData(await chrome.tabs.getCurrent());
  sourceWindow = tab?.windowId;
  return { ...data, settings: readSettings(raw, data.incognito) };
}

export async function openExplore(recover = false) {
  await chrome.tabs.create({
    windowId: sourceWindow,
    url: chrome.runtime.getURL(recover ? 'explore.html#recover' : 'explore.html'),
  });
  dismiss();
}

export async function navigate(
  tabId: number | undefined,
  result: Result,
  newTab: boolean,
  saved: Shortcut[],
  learn: boolean,
) {
  const destination =
    !result.private && isChromePage(result.key, result.url)
      ? result.url
      : navigationUrl(result.url, saved);
  if (!newTab && tabId === undefined)
    throw new Error('No active tab. Try opening a new tab instead.');
  // The popup can disappear as soon as Chrome starts navigating.
  if (learn)
    await updateSettings({ kind: 'use', key: result.key, choice: result.choice }).catch(() =>
      console.warn('Could not update suggestions.'),
    );
  if (newTab) await chrome.tabs.create({ windowId: sourceWindow, url: destination });
  else if (tabId !== undefined) await chrome.tabs.update(tabId, { url: destination });
}

export async function openShortcuts() {
  await chrome.tabs.create({ windowId: sourceWindow, url: 'chrome://extensions/shortcuts' });
  dismiss();
}
