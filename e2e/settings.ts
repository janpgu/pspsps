import type { Page } from '@playwright/test';

export function readLibrary(page: Page) {
  return page.evaluate(async () => {
    const reply = await chrome.runtime.sendMessage({ type: 'pspsps:read' });
    if (reply.error) throw new Error(reply.error);
    return reply.data as Record<string, unknown>;
  });
}
