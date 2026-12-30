import { readLibrary } from './settings';
import { decryptBackup } from '../src/encryption';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium, expect, test } from '@playwright/test';

async function launch() {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: ['--enable-unsafe-extension-debugging'],
    ignoreDefaultArgs: ['--disable-extensions'],
    acceptDownloads: true,
  });
  const cdp = await context.browser()!.newBrowserCDPSession();
  const { id } = await cdp.send('Extensions.loadUnpacked', { path: resolve('dist') });
  return { context, page: context.pages()[0]!, root: 'chrome-extension://' + id + '/' };
}

test('backups stay local, preview conflicts and require confirmation to replace', async () => {
  const { context, page, root } = await launch();
  try {
    const requests: string[] = [];
    await context.route(/^https?:/, (route) => {
      requests.push(route.request().url());
      return route.abort();
    });
    const read = () => readLibrary(page);
    const seed = async (records: Record<string, unknown>) => {
      await page.evaluate(async (data) => {
        await chrome.storage.local.clear();
        await chrome.storage.local.set({ ...data, storageVersion: 1, welcomed: true });
      }, records);
      await read();
    };
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const open = () => button('Back up & restore').click();
    await page.goto(root + 'index.html');
    await expect.poll(read).toMatchObject({ welcomed: true });
    const link = { id: 'a', kind: 'link', name: 'Letters', url: 'https://example.org/' };
    const server = {
      id: 's',
      kind: 'server',
      name: 'TV',
      service: 'sonarr',
      url: 'http://nas.example:8989/tv/',
    };
    const original = {
      'shortcut:a': link,
      'shortcut:s': server,
      pins: ['saved:s:sonarr:queue', 'github:profile'],
      githubUsername: 'octocat',
      amazonMarket: 'it',
      usage: { 'spotify:plan': 3 },
    };
    await seed(original);
    await button('Saved shortcuts').click();
    await expect(button('Edit TV')).toBeVisible();
    await open();
    const secret = 'a long test phrase';
    const password = page.getByLabel('Backup passphrase');
    await button('Export backup').click();
    await expect(password).toBeFocused();
    await password.fill(secret);
    await page.getByLabel('Confirm passphrase').fill('different');
    await button('Download backup').click();
    await expect(page.getByRole('alert')).toContainText('do not match');
    await page.getByLabel('Confirm passphrase').fill(secret);
    const download = page.waitForEvent('download');
    await button('Download backup').click();
    const file = await download;
    const path = await file.path();
    expect(file.suggestedFilename()).toMatch(/^pspsps-.*\.pspsps$/);
    const bytes = new Uint8Array(await readFile(path));
    expect(new TextDecoder().decode(bytes)).not.toContain('octocat');
    const backup = JSON.parse(await decryptBackup(bytes, secret));
    expect(backup).toMatchObject({
      version: 1,
      format: 'pspsps',
      pins: original.pins,
      preferences: { githubUsername: 'octocat', amazonMarket: 'it' },
    });
    expect(backup).not.toHaveProperty('usage');
    await expect(page.getByText('Backup ready.', { exact: false })).toBeVisible();
    await expect(page.locator('.sky .blink')).toHaveCount(2);
    const other = {
      'shortcut:local': { ...server, id: 'local' },
      'shortcut:a': { ...link, url: 'https://example.org/different' },
      pins: ['gmail:filters'],
      usage: null,
    };
    await seed(other);
    await expect(page.getByLabel('Include usage scores')).toHaveCount(0);
    const before = await read();
    const picker = page.locator('input[type=file]');
    await picker.setInputFiles({
      name: 'invalid.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"version":1}'),
    });
    await expect(page.getByRole('alert')).toContainText('pspsps backup');
    const chosen = page.waitForEvent('filechooser');
    await button('Choose backup').click();
    await (await chosen).setFiles(path);
    await expect(password).toBeFocused();
    await expect(password).toHaveValue('');
    await password.fill('wrong');
    await button('Unlock backup').click();
    await expect(page.getByRole('alert')).toContainText('Incorrect passphrase');
    expect(await read()).toEqual(before);
    const unlock = async () => {
      await password.fill(secret);
      await button('Unlock backup').click();
    };
    await unlock();
    await expect(button('Merge')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Conflict', { exact: true })).toBeVisible();
    await expect(page.getByText('Duplicate', { exact: true })).toBeVisible();
    await expect(page.getByText(/HTTP servers/)).toBeVisible();
    await page.getByText('Pins in this backup', { exact: false }).click();
    await expect(page.getByText('TV · Queue', { exact: false })).toBeVisible();
    expect(await read()).toEqual(before);
    await button('Merge backup').click();
    await expect(page.getByText('Backup restored.')).toBeVisible();
    expect(await read()).toMatchObject({
      ...other,
      pins: ['gmail:filters', 'saved:local:sonarr:queue', 'github:profile'],
      githubUsername: 'octocat',
      amazonMarket: 'it',
    });
    await open();
    await picker.setInputFiles(path);
    await unlock();
    await button('Replace').click();
    await expect(button('Replace data')).toBeDisabled();
    await page.getByLabel('I understand', { exact: false }).check();
    await page.evaluate(() =>
      chrome.runtime.sendMessage({
        type: 'pspsps:settings',
        change: { kind: 'market', code: 'de' },
      }),
    );
    await expect(button('Replace data')).toBeDisabled();
    await expect(page.getByRole('alert')).toContainText('changed');
    await button('Cancel').click();
    await picker.setInputFiles({
      name: 'legacy.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(backup)),
    });
    await button('Replace').click();
    await page.getByLabel('I understand', { exact: false }).check();
    await button('Replace data').click();
    await expect(page.getByText('Backup restored.')).toBeVisible();
    expect(await read()).toEqual({ ...original, welcomed: true, usage: {} });
    await button('Back').click();
    await expect(page.getByRole('option').first()).toContainText(
      'http://nas.example:8989/tv/activity/queue',
    );
    expect(requests).toEqual([]);
  } finally {
    await context.close();
  }
});

test('GitHub profile asks once and follows the saved username across search and Explore', async () => {
  const { context, page, root } = await launch();
  try {
    await page.goto(root + 'index.html');
    const search = page.getByRole('combobox');
    await search.fill('gh profile');
    await search.press('Enter');
    const username = page.getByLabel('GitHub username');
    await expect(username).toBeFocused();
    await username.fill('github.com/octocat');
    await expect(page.getByRole('button', { name: 'Save profile' })).toBeDisabled();
    await username.fill('@octocat');
    await username.press('Enter');
    await expect(search).toHaveValue('gh profile');
    const selected = page.getByRole('option', { selected: true });
    await expect(selected).toContainText('https://github.com/octocat');
    await search.press('Alt+p');
    await expect(page.getByRole('button', { name: /Unpin GitHub Profile/ })).toBeVisible();
    await page.goto(root + 'explore.html#github');
    await expect(page.getByRole('button', { name: 'Unpin Profile' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Profile/ })).toContainText(
      'https://github.com/octocat',
    );
    await page.goto(root + 'index.html');
    await page.getByLabel('Saved shortcuts').click();
    await page.getByRole('button', { name: '@octocat' }).click();
    await page.getByRole('button', { name: 'Forget username' }).click();
    await expect(page.getByRole('button', { name: 'Set up' })).toBeVisible();
    expect(await readLibrary(page)).toMatchObject({ githubUsername: '', pins: [] });
    await page.goto(root + 'explore.html#github');
    await page.getByRole('button', { name: 'Set up profile' }).click();
    await username.fill('example');
    await username.press('Enter');
    await expect(page.getByRole('button', { name: /^Profile/ })).toContainText(
      'https://github.com/example',
    );
  } finally {
    await context.close();
  }
});

test('recover a missing profile key from an encrypted backup without reinstalling', async () => {
  const { context, page, root } = await launch();
  try {
    await page.goto(root + 'index.html');
    await expect.poll(() => readLibrary(page)).toMatchObject({ welcomed: true });
    const shortcut = { id: 'a', kind: 'link', name: 'Letters', url: 'https://example.org/' };
    await page.evaluate(
      (item) =>
        chrome.runtime.sendMessage({ type: 'pspsps:settings', change: { kind: 'save', item } }),
      shortcut,
    );
    await page.getByLabel('Saved shortcuts').click();
    await expect(page.getByLabel('Edit Letters')).toBeVisible();
    await page.getByText('Back up & restore').click();
    await page.getByText('Export backup').click();
    const passphrase = 'a long test phrase';
    await page.getByLabel('Backup passphrase').fill(passphrase);
    await page.getByLabel('Confirm passphrase').fill(passphrase);
    const download = page.waitForEvent('download');
    await page.getByText('Download backup').click();
    const file = await (await download).path();
    const snapshot = await page.evaluate(() => chrome.storage.local.get(null));
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const request = indexedDB.deleteDatabase('pspsps');
          request.onerror = () => reject(request.error);
          request.onsuccess = () => resolve();
        }),
    );
    await page.reload();
    await page.getByRole('combobox').fill('gmail rules');
    await expect(page.getByRole('option', { selected: true })).toContainText('#settings/filters');
    await page.getByRole('combobox').press('Alt+p');
    await expect(page.getByLabel('Save a shortcut')).toHaveCount(0);
    const next = context.waitForEvent('page');
    await page.getByRole('button', { name: 'Recover shortcuts' }).click();
    const recovery = await next;
    await expect(recovery).toHaveURL(root + 'explore.html#recover');
    const button = (name: string) => recovery.getByRole('button', { name, exact: true });
    await expect(button('Export backup')).toHaveCount(0);
    await recovery.locator('input[type=file]').setInputFiles(file);
    await recovery.getByLabel('Backup passphrase').fill('wrong');
    await button('Unlock backup').click();
    await expect(recovery.getByRole('alert')).toContainText('Incorrect passphrase');
    await recovery.getByLabel('Backup passphrase').fill(passphrase);
    await button('Unlock backup').click();
    await expect(recovery.getByText(shortcut.url)).toBeVisible();
    await expect(button('Merge')).toHaveCount(0);
    await expect(button('Replace data')).toBeDisabled();
    expect(await recovery.evaluate(() => chrome.storage.local.get(null))).toEqual(snapshot);
    await recovery.getByLabel('I understand', { exact: false }).check();
    await button('Replace data').click();
    await expect(recovery.getByText('Backup restored.')).toBeVisible();
    await recovery.reload();
    expect(await readLibrary(recovery)).toMatchObject({ 'shortcut:a': shortcut });
    const disk = await recovery.evaluate(() => chrome.storage.local.get(null));
    expect(disk).toEqual({ storageVersion: 2, encrypted: expect.any(String) });
    expect(disk.encrypted).not.toEqual(snapshot.encrypted);
  } finally {
    await context.close();
  }
});

test('only an explicitly confirmed reset can erase the same unreadable snapshot', async () => {
  const { context, page, root } = await launch();
  try {
    await page.goto(root + 'index.html');
    await expect.poll(() => readLibrary(page)).toMatchObject({ welcomed: true });
    const damaged = { storageVersion: 2, encrypted: 'broken' };
    await page.evaluate((data) => chrome.storage.local.set(data), damaged);
    const { recovery: revision } = await page.evaluate(() =>
      chrome.runtime.sendMessage({ type: 'pspsps:read' }),
    );
    const reset = (confirmed = true) =>
      page.evaluate(
        (request) =>
          chrome.runtime.sendMessage({
            type: 'pspsps:recover',
            request,
          }),
        { action: 'erase', revision, confirmed },
      );
    expect((await reset()).error).toContain('regular pspsps tab');
    await page.goto(root + 'explore.html#recover');
    const stored = () => page.evaluate(() => chrome.storage.local.get(null));
    const start = page.getByRole('button', { name: 'Reset saved data' });
    const erase = page.getByRole('button', { name: 'Erase saved data' });
    expect((await reset(false)).error).toContain('confirm');
    expect(await stored()).toEqual(damaged);
    await page.locator('input[type=file]').setInputFiles({
      name: 'invalid.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{}'),
    });
    await expect(page.getByRole('alert')).toBeVisible();
    await start.click();
    await expect(erase).toBeDisabled();
    await page.getByRole('button', { name: 'Cancel' }).click();
    expect(await stored()).toEqual(damaged);
    await page.evaluate(() => chrome.storage.local.set({ encrypted: 'other' }));
    expect((await reset()).error).toContain('changed');
    expect((await stored()).encrypted).toBe('other');
    await page.reload();
    await start.click();
    await page.getByRole('checkbox').check();
    await erase.click();
    await expect(page.getByText('Saved data erased.')).toBeVisible();
    expect(await readLibrary(page)).toEqual({ welcomed: true });
    const clean = await stored();
    expect((await reset()).error).toContain('changed');
    expect(await stored()).toEqual(clean);
  } finally {
    await context.close();
  }
});
