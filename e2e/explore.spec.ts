import { compileCatalog } from '../scripts/registry';
import { inCategory } from '../src/core/explore';
import { shortcutCount } from '../src/core/types';
import { resolve } from 'node:path';
import { chromium, expect, test } from '@playwright/test';

test('examples preview a search, Explore filters the local catalog and shares pins', async () => {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: ['--enable-unsafe-extension-debugging'],
    ignoreDefaultArgs: ['--disable-extensions'],
  });
  try {
    const { services } = compileCatalog();
    const requests: string[] = [];
    await context.route(/^https?:/, (route) => {
      requests.push(route.request().url());
      return route.fulfill({ contentType: 'text/html', body: '<title>Test</title>' });
    });
    const cdp = await context.browser()!.newBrowserCDPSession();
    const { id } = await cdp.send('Extensions.loadUnpacked', { path: resolve('dist') });
    const popup = context.pages()[0]!;
    const root = 'chrome-extension://' + id + '/';
    await popup.goto(root + 'index.html');
    const field = popup.getByRole('combobox');
    await expect(
      popup.getByText('Explore all ' + shortcutCount(services), { exact: false }),
    ).toBeVisible();
    await popup.getByRole('button', { name: 'yt subscriptions' }).click();
    await expect(field).toBeFocused();
    await expect(field).toHaveValue('yt subscriptions');
    await expect(popup.getByRole('option', { selected: true })).toContainText(
      'youtube.com/feed/subscriptions',
    );
    await popup.reload();
    await expect(field).toBeFocused();
    await expect(popup.getByText('Try a shortcut')).toHaveCount(0);
    const pupil = popup.locator('.sky circle').first();
    const direction = () => pupil.evaluate((node) => getComputedStyle(node).transform);
    const initial = await direction();
    await field.press('ArrowDown');
    await expect.poll(direction).not.toEqual(initial);
    await popup.emulateMedia({ reducedMotion: 'reduce' });
    const fixed = await direction();
    await field.press('ArrowDown');
    expect(await direction()).toBe(fixed);
    await field.fill('xyzxyzxyz');
    await expect(popup.locator('.sky text')).toHaveCount(2);
    expect(await popup.evaluate(() => document.getAnimations().length)).toBe(0);
    const opened = context.waitForEvent('page');
    await popup.getByRole('button', { name: 'Explore shortcuts' }).click();
    const page = await opened;
    await expect(page).toHaveURL(root + 'explore.html');
    const cards = page.getByRole('link');
    await expect(cards).toHaveCount(services.length);
    const search = page.getByLabel('Search services and shortcuts');
    await expect(
      page.getByText('Try gm dra for Gmail Drafts or spot lib for Spotify Library.'),
    ).toBeVisible();
    await search.fill('gm dra');
    await expect(cards).toHaveText([/Gmail.*Drafts/s]);
    await search.fill('spot lib');
    await expect(cards).toHaveText([/Spotify.*Library/s]);
    await search.fill('spotify cancel');
    await expect(cards).toHaveCount(1);
    await search.press('Enter');
    const filter = page.getByLabel('Filter shortcuts');
    await expect(filter).toHaveValue('spotify cancel');
    const premium = page.getByRole('button', { name: /^Manage Premium/ });
    await expect(premium).toBeVisible();
    await expect(premium).toContainText('spotify cancel');
    await page.getByRole('button', { name: 'Pin Manage Premium' }).click();
    await expect(page.getByRole('button', { name: 'Unpin Manage Premium' })).toBeVisible();
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(cards).toHaveCount(1);
    await expect(cards).toBeFocused();
    await search.fill('');
    await page.getByRole('link', { name: /^Amazon \d+ shortcuts/ }).click();
    await expect(page.getByRole('button', { name: /^Orders/ })).toBeDisabled();
    await page.getByLabel('Amazon store').selectOption('de');
    await expect(page.getByRole('button', { name: /^Orders/ })).toContainText('amazon.de/');
    await page.getByRole('button', { name: 'Pin Orders' }).click();
    await expect(page.getByRole('button', { name: 'Unpin Orders' })).toBeVisible();
    await page.getByRole('button', { name: 'Back' }).click();
    await search.fill('jira dashboards');
    await search.press('Enter');
    await page.getByRole('button', { name: 'Set up Jira' }).click();
    await page.getByLabel('Server URL').fill('https://team.example.org/');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('button', { name: /^Dashboards/ })).toContainText(
      'https://team.example.org/jira/dashboards',
    );
    await page.getByRole('button', { name: 'Back' }).click();
    await search.fill('');
    await page.getByRole('button', { name: 'Self-hosted' }).click();
    await expect(cards).toHaveCount(
      services.filter((site) => inCategory(site, 'Self-hosted')).length,
    );
    await page.getByRole('link', { name: /Sonarr/ }).click();
    await page.getByRole('button', { name: 'Set up Sonarr' }).click();
    await page.getByLabel('Server URL').fill('http://nas.example:8989/tv/');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await filter.fill('queue');
    await expect(page.getByRole('button', { name: /^Queue/ })).toContainText(
      'http://nas.example:8989/tv/activity/queue',
    );
    const report = page.getByRole('link', { name: 'Report broken shortcut on GitHub: Queue' });
    await expect(report).toHaveAttribute('rel', 'noopener noreferrer');
    const url = new URL((await report.getAttribute('href'))!);
    expect(url.origin + url.pathname).toBe('https://github.com/janpgu/pspsps/issues/new');
    expect([...url.searchParams]).toEqual([
      ['template', 'broken-link.md'],
      ['title', 'Broken shortcut: Sonarr · Queue'],
    ]);
    expect(requests).toEqual([]);
    const helper = await context.newPage();
    await helper.goto(root + 'index.html');
    await expect(helper.getByRole('option').first()).toContainText('Manage Premium');
    await expect(helper.getByRole('option').nth(1)).toContainText('Orders · Germany');
    const destination = context.waitForEvent('page');
    await filter.press('Enter');
    await expect(await destination).toHaveURL('http://nas.example:8989/tv/activity/queue');
    await expect(page).toHaveURL(root + 'explore.html#sonarr');
  } finally {
    await context.close();
  }
});

test('open browser pages without access to history or bookmarks', async () => {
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
    const permissions = await page.evaluate(() => chrome.runtime.getManifest().permissions);
    expect(permissions).not.toContain('history');
    expect(permissions).not.toContain('bookmarks');
    const field = page.getByRole('combobox');
    await field.fill('chrome history');
    const opened = context.waitForEvent('page');
    await field.press('Control+Enter');
    await expect(await opened).toHaveURL('chrome://history/');
  } finally {
    await context.close();
  }
});
