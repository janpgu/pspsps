import { resolve } from 'node:path';
import { chromium, expect, test } from '@playwright/test';

test('two palettes share pins and respect opt-out across a storage upgrade', async () => {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: ['--enable-unsafe-extension-debugging'],
    ignoreDefaultArgs: ['--disable-extensions'],
  });
  try {
    const cdp = await context.browser()!.newBrowserCDPSession();
    const { id } = await cdp.send('Extensions.loadUnpacked', { path: resolve('dist') });
    const url = 'chrome-extension://' + id + '/index.html';
    const first = context.pages()[0]!;
    await first.goto(url);
    const read = () => first.evaluate(() => chrome.storage.local.get(null));
    await expect.poll(read).toMatchObject({ welcomed: true });
    const legacy = {
      'shortcut:good': { id: 'good', kind: 'link', name: 'Letters', url: 'https://example.org/' },
      'shortcut:old': {
        id: 'old',
        kind: 'server',
        name: 'Archive',
        service: 'retired',
        url: 'https://archive.example.org/',
      },
      amazonMarket: 'it',
      usage: { 'spotify:recover': 2 },
    };
    await first.evaluate(async (data) => {
      await chrome.storage.local.remove('storageVersion');
      await chrome.storage.local.set(data);
    }, legacy);
    await first.reload();
    const second = await context.newPage();
    await second.goto(url);
    const a = first.getByRole('combobox');
    const b = second.getByRole('combobox');
    await a.fill('gmail rules');
    await b.fill('youtube watch later');
    await Promise.all([a.press('Alt+p'), b.press('Alt+p')]);
    await expect.poll(read).toMatchObject({
      ...legacy,
      storageVersion: 1,
      pins: expect.arrayContaining(['gmail:filters', 'youtube:watch-later']),
    });
    for (const page of [first, second]) {
      await page.getByLabel('Saved shortcuts').click();
      await expect(page.getByRole('status')).toContainText('1 shortcut is unavailable');
      await expect(page.getByLabel('Edit Letters')).toBeVisible();
    }
    await first.getByLabel('Suggest frequent pages').uncheck();
    await expect(second.getByLabel('Suggest frequent pages')).not.toBeChecked();
    await second.evaluate(async () => {
      for (const kind of ['use', 'reset']) {
        await chrome.runtime.sendMessage({
          type: 'pspsps:settings',
          change: { kind, key: 'gmail:filters' },
        });
      }
    });
    await expect.poll(read).toMatchObject({ ...legacy, usage: null });
    await first.evaluate(() => chrome.storage.local.set({ storageVersion: 2 }));
    await second.getByLabel('Suggest frequent pages').click();
    await expect(second.getByRole('alert')).toContainText('Update pspsps');
    await expect(second.getByLabel('Suggest frequent pages')).not.toBeChecked();
    expect(await read()).toMatchObject({ ...legacy, usage: null, storageVersion: 2 });
  } finally {
    await context.close();
  }
});
