import { readLibrary } from './settings';
import { resolve } from 'node:path';
import { chromium, expect, test } from '@playwright/test';

// Chrome can issue the initial request before Playwright attaches to the new tab.
function isolateNewTabs() {
  const create = chrome.tabs.create.bind(chrome.tabs);
  Object.assign(chrome.tabs, {
    create: (options: chrome.tabs.CreateProperties) =>
      create({ ...options, url: 'about:blank#' + options.url }),
  });
}

test('pspsps loads its local artwork and keeps search focused across launches', async () => {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: ['--enable-unsafe-extension-debugging'],
    ignoreDefaultArgs: ['--disable-extensions'],
  });
  try {
    const cdp = await context.browser()!.newBrowserCDPSession();
    const { id } = await cdp.send('Extensions.loadUnpacked', { path: resolve('dist') });
    const page = context.pages()[0]!;
    await page.goto('chrome-extension://' + id + '/index.html');
    const search = page.getByRole('combobox');
    const welcome = page.getByAltText('pspsps — Summon your shortcuts.');
    await expect(search).toBeFocused();
    await expect(page).toHaveTitle('pspsps');
    await expect(welcome).toBeVisible();
    await welcome.evaluate((img: HTMLImageElement) => img.decode());
    await expect(search).toHaveCSS('font-family', /^Nunito/);
    expect(
      await page.evaluate(async () => {
        await document.fonts.ready;
        return document.fonts.check('500 14px Nunito');
      }),
    ).toBe(true);
    const manifest = await page.evaluate(() => chrome.runtime.getManifest());
    expect(manifest.name).toBe('pspsps');
    expect(manifest.action?.default_icon).toEqual(manifest.icons);
    const sizes = await page.evaluate(async () =>
      Promise.all(
        Object.entries(chrome.runtime.getManifest().icons ?? {}).map(async ([size, path]) => {
          const icon = new Image();
          icon.src = chrome.runtime.getURL(path);
          await icon.decode();
          return [Number(size), icon.naturalWidth, icon.naturalHeight];
        }),
      ),
    );
    expect(sizes).toEqual([16, 20, 24, 32, 48, 128].map((size) => [size, size, size]));
    expect(manifest.host_permissions ?? []).toEqual([]);
    expect(manifest.optional_host_permissions ?? []).toEqual([]);
    expect(manifest.content_scripts ?? []).toEqual([]);
    expect(manifest.web_accessible_resources).toEqual([
      { resources: ['index.html'], matches: ['http://*/*', 'https://*/*'] },
    ]);
    expect(manifest.commands?.['open-jump']?.suggested_key).toMatchObject({
      default: 'Alt+J',
      mac: 'MacCtrl+J',
    });
    await page.reload();
    await expect(search).toBeFocused();
    await expect(welcome).toHaveCount(0);
    await page.locator('img.banner').evaluate((img: HTMLImageElement) => img.decode());
    await page.getByLabel('Saved shortcuts').click();
    await expect(welcome).toBeVisible();
  } finally {
    await context.close();
  }
});

test('load, save, resolve and navigate with the packaged extension', async () => {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: ['--enable-unsafe-extension-debugging'],
    ignoreDefaultArgs: ['--disable-extensions'],
  });
  try {
    const requests: string[] = [];
    await context.route(/^https?:/, (route) => {
      requests.push(route.request().url());
      return route.fulfill({ contentType: 'text/html', body: '<title>Test page</title>' });
    });
    const cdp = await context.browser()!.newBrowserCDPSession();
    const { id } = await cdp.send('Extensions.loadUnpacked', { path: resolve('dist') });
    const tab = context.pages()[0]!;
    const repo = 'https://github.com/janpgu/kronk';
    await tab.goto(repo + '/pull/42');
    const helper = await context.newPage();
    await helper.goto('chrome-extension://' + id + '/index.html');
    const search = helper.getByRole('combobox');
    await expect(search).toBeFocused();
    expect(await helper.evaluate(() => chrome.runtime.getManifest().permissions)).toEqual([
      'activeTab',
      'storage',
      'scripting',
      'unlimitedStorage',
    ]);
    await search.fill('releases');
    await expect(helper.getByText('Which GitHub repository?')).toBeVisible();
    await search.fill('sheets');
    await expect(helper.getByRole('option', { selected: true })).toHaveCount(0);
    const footer = helper.locator('footer');
    await expect(footer).toContainText('Select');
    await expect(footer).not.toContainText(/Open|New tab/);
    await search.press('Enter');
    await expect(search).toHaveValue('sheets');
    await search.fill('sheets new');
    await expect(helper.getByRole('option', { selected: true })).toContainText(
      'Creates a blank file',
    );
    await expect(footer).toContainText('Open');
    await expect(footer).toContainText('New tab');

    // Chromium exposes action popups as extension views rather than ordinary tabs.
    async function popup() {
      await tab.bringToFront();
      const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
      const target = targetInfos.find((t) => t.url === tab.url())!;
      await cdp.send('Extensions.triggerAction', { id, targetId: target.targetId });
      await helper.waitForFunction(() =>
        chrome.extension.getViews({ type: 'popup' })[0]?.document.querySelector('[role=combobox]'),
      );
      return helper.evaluateHandle(() => chrome.extension.getViews({ type: 'popup' })[0]!.document);
    }
    const first = await popup();
    // The toolbar popup should clear the wrapping breakpoint even with a scrollbar.
    await expect.poll(() => first.evaluate((doc) => doc.body.clientWidth)).toBeGreaterThan(470);
    expect(
      await first.evaluate((doc) => doc.querySelector('[role=option]')?.textContent),
    ).toContain(repo + '/actions');
    await first.evaluate((doc) =>
      doc.querySelector<HTMLButtonElement>('[aria-label="Save a shortcut"]')!.click(),
    );
    expect(
      await first.evaluate((doc) => doc.querySelector<HTMLInputElement>('form input')?.value),
    ).toBe('Test page');
    expect(await first.evaluate((doc) => doc.querySelector('textarea')?.value)).toBe(
      repo + '/pull/42',
    );
    await first.evaluate((doc) =>
      doc.querySelectorAll<HTMLButtonElement>('form button')[1]!.click(),
    );
    expect(
      await first.evaluate((doc) => doc.querySelector<HTMLInputElement>('form input')?.value),
    ).toBe('kronk');
    expect(await first.evaluate((doc) => doc.querySelector('textarea')?.value)).toBe(repo);
    await first.evaluate((doc) => doc.querySelector('form')!.requestSubmit());
    await helper.waitForFunction(() =>
      chrome.extension
        .getViews({ type: 'popup' })[0]
        ?.document.querySelector('[aria-label="Edit kronk"]'),
    );
    await first.evaluate((doc) => doc.defaultView!.close());
    await tab.goto('https://mail.google.com/mail/u/2/#inbox');
    const second = await popup();
    expect(await second.evaluate((doc) => doc.body.innerText)).toContain(
      '/mail/u/2/#settings/filters',
    );
    for (const [command, url] of [
      ['gmail compose', 'https://mail.google.com/mail/u/2/#inbox?compose=new'],
      ['gh new token', 'https://github.com/settings/personal-access-tokens/new'],
      ['kronk new release', repo + '/releases/new'],
      ['kronk releases', repo + '/releases'],
    ] as const) {
      await second.evaluate((doc, query) => {
        const field = doc.querySelector('input')!;
        field.value = query;
        field.dispatchEvent(new Event('input', { bubbles: true }));
      }, command);
      expect(
        await second.evaluate(
          (doc) => doc.querySelector('[aria-selected=true] .address')?.textContent,
        ),
      ).toBe(url);
    }
    expect(requests).toEqual([repo + '/pull/42', 'https://mail.google.com/mail/u/2/']);
    await second.evaluate((doc) =>
      doc
        .querySelector('input')!
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })),
    );
    await expect(tab).toHaveURL(repo + '/releases');

    await helper.bringToFront();
    await helper.reload();
    await helper.getByRole('button', { name: 'Save a shortcut' }).click();
    await helper.getByLabel('Name', { exact: true }).fill('gmail rules');
    const url = helper.getByLabel('Page URL');
    await url.fill('http://example.org/');
    await helper.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(helper.getByRole('alert')).toContainText('HTTPS');
    await url.fill('https://example.org/rules');
    await helper.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(helper.getByLabel('Edit gmail rules')).toBeVisible();
    await expect(helper.getByText('Try typing “gmail rules” from any tab.')).toBeVisible();
    await helper.getByLabel('Edit kronk').click();
    await helper.getByLabel('Name', { exact: true }).fill('work');
    await helper.getByRole('button', { name: 'Save', exact: true }).click();
    const remove = helper.getByLabel('Delete work');
    await remove.click();
    const cancel = helper.getByRole('button', { name: 'Cancel' });
    await expect(cancel).toBeFocused();
    await cancel.press('Escape');
    await expect(remove).toBeFocused();
    await remove.press('Enter');
    await helper.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(helper.getByLabel('Edit work')).toHaveCount(0);
    await helper.reload();
    await helper.getByRole('button', { name: 'Saved shortcuts' }).click();
    await expect(helper.getByLabel('Edit gmail rules')).toBeVisible();
    await expect(helper.getByLabel('Edit work')).toHaveCount(0);
    await helper.getByLabel('Back').click();
    await search.fill('gmail rules');
    await expect(helper.getByRole('option')).toHaveCount(2);
    await expect(helper.getByRole('option', { selected: true })).toHaveCount(0);
    await expect(helper.getByText('Choose a destination')).toBeVisible();
    await expect(footer).not.toContainText(/Open|New tab/);
    await search.press('Enter');
    await expect(search).toBeFocused();
    await search.press('ArrowUp');
    await expect(helper.getByText('Choose a destination')).toHaveCount(0);
    await expect(footer).toContainText('Open');
    await expect(helper.getByRole('option', { selected: true })).toContainText('example.org');
    const newTab = context.waitForEvent('page');
    await search.dispatchEvent('keydown', { key: 'Enter', ctrlKey: true });
    await expect(await newTab).toHaveURL('https://example.org/rules');
    await expect(tab).toHaveURL(repo + '/releases');
  } finally {
    await context.close();
  }
});

test('configure a server and choose an Amazon default locally', async () => {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: ['--enable-unsafe-extension-debugging'],
    ignoreDefaultArgs: ['--disable-extensions'],
  });
  try {
    const cdp = await context.browser()!.newBrowserCDPSession();
    const { id } = await cdp.send('Extensions.loadUnpacked', { path: resolve('dist') });
    const page = context.pages()[0]!;
    const requests: string[] = [];
    await context.route(/^https?:/, (route) => {
      requests.push(route.request().url());
      return route.fulfill({ contentType: 'text/html', body: '<title>Queue</title>' });
    });
    await page.goto('chrome-extension://' + id + '/index.html');
    const search = page.getByRole('combobox', { name: 'Jump to a page' });
    await search.fill('amazon orders');
    await expect(page.getByRole('option', { selected: true })).toHaveCount(0);
    await search.press('Enter');
    await expect(page.getByText('Choose an Amazon store')).toBeVisible();
    await page.getByRole('button', { name: 'Set default' }).click();
    await page.getByLabel('Amazon default').selectOption('de');
    await expect(page.getByLabel('Amazon default')).toBeEnabled();
    await page.reload();
    await search.fill('amazon orders');
    await expect(page.getByRole('option', { selected: true })).toContainText('amazon.de/');
    await search.fill('sonarr queue');
    await expect(page.locator('footer')).toContainText('Set up');
    await search.press('Enter');
    await expect(page.getByRole('combobox', { name: 'App', exact: true })).toHaveValue('sonarr');
    await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Sonarr');
    await page.getByLabel('Server URL').fill('http://nas:8989/tv');
    await expect(page.getByText('HTTP is unencrypted.', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(search).toHaveValue('sonarr queue');
    const result = page.getByRole('option', { selected: true });
    await expect(result).toContainText('HTTP');
    await expect(result).toContainText('http://nas:8989/tv/activity/queue');
    expect(requests).toEqual([]);
    const tab = context.waitForEvent('page');
    await search.dispatchEvent('keydown', { key: 'Enter', ctrlKey: true });
    await expect(await tab).toHaveURL('http://nas:8989/tv/activity/queue');
  } finally {
    await context.close();
  }
});

test('suggestions learn from opens, keep pins and respect the local privacy setting', async () => {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: ['--enable-unsafe-extension-debugging'],
    ignoreDefaultArgs: ['--disable-extensions'],
  });
  try {
    await context.route(/^https?:/, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<title>Test</title>' }),
    );
    const cdp = await context.browser()!.newBrowserCDPSession();
    const { id } = await cdp.send('Extensions.loadUnpacked', { path: resolve('dist') });
    const url = 'chrome-extension://' + id + '/index.html';
    const page = context.pages()[0]!;
    await page.goto(url);
    const search = page.getByRole('combobox', { name: 'Jump to a page' });
    const selected = page.getByRole('option', { selected: true });
    const visit = async () => {
      const helper = await context.newPage();
      await helper.goto(url);
      await helper.evaluate(isolateNewTabs);
      const input = helper.getByRole('combobox');
      await input.fill('netflix activity');
      const opened = context.waitForEvent('page');
      await input.dispatchEvent('keydown', { key: 'Enter', ctrlKey: true });
      const destination = await opened;
      await expect(destination).toHaveURL('about:blank#https://www.netflix.com/settings/viewed');
      await destination.close();
      await page.bringToFront();
      await page.reload();
    };
    await search.fill('qzxqzxqzx');
    await expect(search).toHaveAttribute('aria-expanded', 'false');
    await expect(search).not.toHaveAttribute('aria-activedescendant');
    await search.fill('spotify restore');
    await expect(search).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('listbox').getByRole('button')).toHaveCount(0);
    const pin = page.getByRole('button', { name: 'Pin Spotify Recover playlists' });
    await search.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Explore shortcuts' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(pin).toBeFocused();
    await pin.press('Enter');
    await expect(search).toBeFocused();
    await selected.locator('.pin').click();
    await expect(pin).toBeVisible();
    await search.press('Alt+p');
    await expect(
      page.getByRole('button', { name: 'Unpin Spotify Recover playlists' }),
    ).toBeAttached();
    await expect(search).toBeFocused();
    await search.fill('');
    await expect(selected).toContainText('Recover playlists');
    await visit();
    await visit();
    await expect(selected).toContainText('Recover playlists');
    await expect(page.getByRole('option').nth(1)).toContainText('Viewing activity');
    await page.getByRole('button', { name: 'Unpin Spotify Recover playlists' }).click();
    await expect(page.getByRole('option').first()).toContainText('Viewing activity');
    await expect(search).toBeFocused();
    await search.fill('amazon de orders');
    await page.getByRole('button', { name: 'Pin Amazon Orders · Germany' }).click();
    await expect(page.getByRole('button', { name: 'Unpin Amazon Orders · Germany' })).toBeVisible();
    const data = await readLibrary(page);
    expect(data.pins).toEqual(['amazon:orders:de']);
    expect(data.usage).toEqual({ 'netflix:activity': expect.any(Number) });
    await page.getByLabel('Saved shortcuts').click();
    await page.getByRole('button', { name: 'Reset usage' }).click();
    await expect(page.getByRole('button', { name: 'Reset usage' })).toHaveCount(0);
    await expect(page.getByLabel('Suggest frequent pages')).toBeFocused();
    await page.reload();
    await expect(selected).toContainText('Orders · Germany');
    await expect(page.getByRole('option').nth(1)).toContainText('Filters');
    await page.getByLabel('Saved shortcuts').click();
    await page.getByLabel('Suggest frequent pages').uncheck();
    await expect(page.getByLabel('Suggest frequent pages')).toBeEnabled();
    await visit();
    await expect(selected).toContainText('Orders · Germany');
    expect(await readLibrary(page)).toMatchObject({ usage: null });
  } finally {
    await context.close();
  }
});

test('cold launch keeps arrow selection and discards stale keystrokes when the query changes', async () => {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: ['--enable-unsafe-extension-debugging'],
    ignoreDefaultArgs: ['--disable-extensions'],
  });
  try {
    const cdp = await context.browser()!.newBrowserCDPSession();
    const { id } = await cdp.send('Extensions.loadUnpacked', { path: resolve('dist') });
    const page = context.pages()[0]!;
    await page.addInitScript(() => {
      const load = window.fetch;
      window.fetch = async (...args) => {
        await new Promise((resolve) =>
          window.addEventListener('load-catalog', resolve, { once: true }),
        );
        return load(...args);
      };
    });
    await page.goto('chrome-extension://' + id + '/index.html');
    await page.evaluate(isolateNewTabs);
    const early = page.locator('header input');
    await expect(early).toBeFocused();
    await early.fill('gmail');
    await early.press('ArrowDown');
    await early.press('Enter');
    await early.fill('youtube');
    await early.press('ArrowDown');
    const created = context.waitForEvent('page');
    await early.press('Control+Enter');
    await page.evaluate(() => window.dispatchEvent(new Event('load-catalog')));
    await expect(await created).toHaveURL('about:blank#https://www.youtube.com/feed/subscriptions');
  } finally {
    await context.close();
  }
});
