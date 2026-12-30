import { readLocal, UnreadableSettings } from './local';
import { recoverSettings, writeSettings } from './storage';
import { togglePalette } from './overlay';

// A page can embed the public frame URL, but only a frame we just created may load pspsps.
const pending = new Map<number, string>();
const windows = new Map<string, number>();

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'update')
    void readLocal().catch(() =>
      console.warn('Could not migrate settings. Reopen pspsps to retry.'),
    );
});

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL(''))) return;
  if (message?.type === 'pspsps:read') {
    void readLocal().then(
      (data) => reply({ data }),
      (error) =>
        reply({
          error: error.message,
          recovery: error instanceof UnreadableSettings ? error.revision : undefined,
        }),
    );
    return true;
  }
  if (message?.type === 'pspsps:recover') {
    if (
      sender.frameId !== 0 ||
      !sender.tab ||
      sender.tab.incognito ||
      sender.url.split('#')[0] !== chrome.runtime.getURL('explore.html')
    ) {
      reply({ error: 'Open recovery in a regular pspsps tab.' });
      return;
    }
    void recoverSettings(message.request).then(
      () => reply({}),
      (error: unknown) =>
        reply({
          error: error instanceof Error ? error.message : 'Could not recover your shortcuts.',
        }),
    );
    return true;
  }
  if (message?.type === 'pspsps:settings') {
    if (message.change?.kind === 'use' && sender.tab?.incognito) {
      reply({});
      return;
    }
    if (message.change?.kind === 'restore' && sender.tab?.incognito) {
      reply({ error: 'Restore backups in a regular window.' });
      return;
    }
    void writeSettings(message.change).then(
      () => reply({}),
      (error: unknown) =>
        reply({ error: error instanceof Error ? error.message : 'Could not save your settings.' }),
    );
    return true;
  }
  const tabId = sender.tab?.id;
  if (message?.type === 'pspsps:window' && sender.frameId === 0) {
    const source = windows.get(message.ticket);
    windows.delete(message.ticket);
    reply(source ?? null);
    return;
  }
  if (message?.type !== 'pspsps:open' || tabId === undefined || !sender.frameId) return;
  if (!pending.has(tabId) || pending.get(tabId) !== message.ticket) {
    reply(null);
    return;
  }
  pending.delete(tabId);
  reply(sender.tab);
});

async function openWindow(tab: chrome.tabs.Tab, tabId: number) {
  const parent = await chrome.windows.get(tab.windowId);
  const { left, top, width, height } = parent;
  if (left == null || top == null || !width || !height) return false;
  const ticket = crypto.randomUUID();
  windows.set(ticket, tabId);
  setTimeout(() => windows.delete(ticket), 10000);
  const w = Math.min(570, width);
  const h = Math.min(640, height);
  await chrome.windows.create({
    type: 'popup',
    url: chrome.runtime.getURL('index.html?window#' + ticket),
    focused: true,
    width: w,
    height: h,
    left: Math.round(left + (width - w) / 2),
    top: Math.round(top + (height - h) / 2),
  });
  return true;
}

async function openPalette(tab?: chrome.tabs.Tab) {
  const tabId = tab?.id;
  if (tabId !== undefined && tab?.url?.startsWith(chrome.runtime.getURL('index.html?window#'))) {
    await chrome.tabs.remove(tabId);
    return;
  }
  if (tabId !== undefined && /^https?:/.test(tab?.url ?? '')) {
    const ticket = crypto.randomUUID();
    pending.set(tabId, ticket);
    try {
      const [injection] = await chrome.scripting.executeScript({
        target: { tabId },
        func: togglePalette,
        args: [chrome.runtime.getURL('index.html'), ticket],
      });
      if (injection?.result) return;
    } catch (error) {
      // Chrome also restricts injection on some HTTPS pages, including the Web Store.
      console.warn('pspsps could not open on this page.', error);
    } finally {
      if (pending.get(tabId) === ticket) pending.delete(tabId);
    }
  }
  // Keep the user's New Tab page intact. Chrome doesn't allow an overlay there.
  if (tab && tabId !== undefined && !tab.incognito) {
    try {
      if (await openWindow(tab, tabId)) return;
    } catch (error) {
      console.warn('pspsps could not create a window.', error);
    }
  }
  if (chrome.action.openPopup) await chrome.action.openPopup({ windowId: tab?.windowId });
}

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'open-jump') void openPalette(tab).catch(console.error);
});
