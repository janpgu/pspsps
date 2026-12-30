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
    const read = () => page.evaluate(() => chrome.storage.local.get(null));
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
    await page.evaluate((data) => chrome.storage.local.set(data), original);
    await button('Saved shortcuts').click();
    await expect(button('Edit TV')).toBeVisible();
    await open();
    await expect(page.getByText(/JSON backups are unencrypted/)).toBeVisible();
    const download = page.waitForEvent('download');
    await button('Export JSON').click();
    const file = await download;
    const path = await file.path();
    expect(file.suggestedFilename()).toMatch(/^pspsps-.*\.json$/);
    const backup = JSON.parse(await readFile(path, 'utf8'));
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
    await page.evaluate(async (data) => {
      await chrome.storage.local.remove(['shortcut:s', 'amazonMarket', 'githubUsername']);
      await chrome.storage.local.set(data);
    }, other);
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
    await button('Replace').click();
    await expect(button('Replace data')).toBeDisabled();
    await page.getByLabel('I understand', { exact: false }).check();
    await page.evaluate(() => chrome.storage.local.set({ amazonMarket: 'de' }));
    await expect(button('Replace data')).toBeDisabled();
    await expect(page.getByRole('alert')).toContainText('changed');
    await button('Cancel').click();
    await picker.setInputFiles(path);
    await button('Replace').click();
    await page.getByLabel('I understand', { exact: false }).check();
    await button('Replace data').click();
    await expect(page.getByText('Backup restored.')).toBeVisible();
    expect(await read()).toEqual({ ...original, storageVersion: 1, welcomed: true, usage: {} });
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
    expect(await page.evaluate(() => chrome.storage.local.get(['githubUsername', 'pins']))).toEqual(
      { githubUsername: '', pins: [] },
    );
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
