import type { Worker } from '@playwright/test';

// CDP key events bypass Chrome's shortcut handling. Call after a toolbar
// invocation has granted activeTab for the test page.
export function invokePalette(worker: Worker) {
  return worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ currentWindow: true, active: true });
    const event = chrome.commands.onCommand as typeof chrome.commands.onCommand & {
      dispatch(command: string, tab?: chrome.tabs.Tab): void;
    };
    event.dispatch('open-jump', tab);
  });
}
