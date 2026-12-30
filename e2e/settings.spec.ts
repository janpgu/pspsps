import { readLibrary } from './settings';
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
    const read = () => readLibrary(first);
    const stored = () => first.evaluate(() => chrome.storage.local.get(null));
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
      await chrome.storage.local.clear();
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
      pins: expect.arrayContaining(['gmail:filters', 'youtube:watch-later']),
    });
    const disk = await stored();
    expect(disk).toEqual({ storageVersion: 2, encrypted: expect.any(String) });
    expect(JSON.stringify(disk)).not.toContain('example.org');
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
    const latest = await stored();
    await first.evaluate(() => chrome.storage.local.set({ storageVersion: 3 }));
    await second.getByLabel('Suggest frequent pages').click();
    await expect(second.getByRole('alert')).toContainText('Update pspsps');
    await expect(second.getByLabel('Suggest frequent pages')).not.toBeChecked();
    expect(await stored()).toEqual({ ...latest, storageVersion: 3 });
    await first.evaluate(() =>
      chrome.storage.local.set({ storageVersion: 2, encrypted: 'broken' }),
    );
    await expect(read()).rejects.toThrow('decrypt');
    await expect(second.getByRole('alert')).toContainText('decrypt');
    await expect(second.getByLabel('Suggest frequent pages')).toHaveCount(0);
    const failed = await second.evaluate(() =>
      chrome.runtime.sendMessage({
        type: 'pspsps:settings',
        change: { kind: 'learn', enabled: true },
      }),
    );
    expect(failed.error).toContain('decrypt');
    expect(await stored()).toEqual({ storageVersion: 2, encrypted: 'broken' });
    await first.evaluate((data) => chrome.storage.local.set(data), latest);
    await expect.poll(read).toMatchObject({ ...legacy, usage: null });
    await first.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const request = indexedDB.deleteDatabase('pspsps');
          request.onerror = () => reject(request.error);
          request.onsuccess = () => resolve();
        }),
    );
    await expect(read()).rejects.toThrow('decrypt');
    expect(await stored()).toEqual(latest);
    await first.reload();
    await expect(first.getByRole('alert')).toContainText('Could not decrypt saved data');
    expect(await stored()).toEqual(latest);
  } finally {
    await context.close();
  }
});
