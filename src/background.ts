import { togglePalette } from './overlay';

// A page can embed the public frame URL, but only a frame we just created may load Jump.
const pending = new Map<number, string>();

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  const tabId = sender.tab?.id;
  if (message?.type !== 'jump:open' || tabId === undefined || !sender.frameId) return;
  if (!pending.has(tabId) || pending.get(tabId) !== message.ticket) {
    reply(null);
    return;
  }
  pending.delete(tabId);
  reply(tabId);
});

async function openPalette(tab?: chrome.tabs.Tab) {
  const tabId = tab?.id;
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
      console.warn('Jump could not open on this page.', error);
    } finally {
      if (pending.get(tabId) === ticket) pending.delete(tabId);
    }
  }
  // Programmatic toolbar popups are available to regular extensions from Chrome 127.
  if (chrome.action.openPopup) await chrome.action.openPopup({ windowId: tab?.windowId });
}

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'open-jump') void openPalette(tab).catch(console.error);
});
