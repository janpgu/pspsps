import { resolve } from 'node:path';
import { chromium, expect, test } from '@playwright/test';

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
    ]);
    await search.fill('releases');
    await expect(helper.getByText('Which GitHub repository?')).toBeVisible();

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
    expect(
      await first.evaluate((doc) => doc.querySelector('[role=option]')?.textContent),
    ).toContain(repo + '/actions');
    await first.evaluate((doc) =>
      doc.querySelector<HTMLButtonElement>('[aria-label="Save a shortcut"]')!.click(),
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
    await second.evaluate((doc) => {
      const field = doc.querySelector('input')!;
      field.value = 'kronk releases';
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(
      await second.evaluate((doc) => doc.querySelector('[aria-selected=true]')?.textContent),
    ).toContain(repo + '/releases');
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
    await helper.getByLabel('Edit kronk').click();
    await helper.getByLabel('Name', { exact: true }).fill('work');
    await helper.getByRole('button', { name: 'Save', exact: true }).click();
    await helper.getByLabel('Delete work').click();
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
    await search.press('Enter');
    await expect(search).toBeFocused();
    await search.press('ArrowUp');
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
