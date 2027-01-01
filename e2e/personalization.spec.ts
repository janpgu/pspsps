import { resolve } from 'node:path';
import { chromium, expect, test } from '@playwright/test';

test('aliases, visibility and repeated choices persist and can be undone', async () => {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: ['--enable-unsafe-extension-debugging'],
    ignoreDefaultArgs: ['--disable-extensions'],
  });
  try {
    const cdp = await context.browser()!.newBrowserCDPSession();
    const { id } = await cdp.send('Extensions.loadUnpacked', { path: resolve('dist') });
    const root = 'chrome-extension://' + id + '/';
    const page = context.pages()[0]!;
    await page.goto(root + 'index.html');
    const manage = page.getByRole('button', { name: 'Saved shortcuts' });
    const services = page.getByRole('button', { name: 'Aliases & hidden services' });
    const input = page.getByRole('combobox');
    const selected = page.getByRole('option', { selected: true });
    const find = page.getByRole('searchbox');
    await manage.click();
    await services.click();
    await expect(find).toBeFocused();
    await find.fill('hetz');
    await page.getByRole('button', { name: /^Hetzner / }).click();
    const alias = page.getByLabel('Alias for Hetzner', { exact: true });
    await alias.fill('cloud');
    await alias.press('Enter');
    await expect(page.getByRole('button', { name: /^Hetzner / })).toContainText('cloud');
    await find.fill('tiktok');
    await page.getByLabel('Hide TikTok').click();
    await expect(page.getByLabel('Show TikTok')).toBeVisible();
    await page.reload();
    await input.fill('cloud invoices');
    await expect(selected).toContainText('accounts.hetzner.com/invoice');
    await input.fill('tiktok');
    await expect(page.getByRole('option').filter({ hasText: 'TikTok' })).toHaveCount(0);
    const explore = await context.newPage();
    await explore.goto(root + 'explore.html');
    await explore.getByRole('searchbox').fill('cloud invoices');
    await expect(explore.locator('#card-hetzner')).toBeVisible();
    await explore.locator('#card-hetzner').click();
    const aliases = explore.getByRole('group', { name: 'Service aliases' });
    await expect(aliases.getByText('hetzner cloud', { exact: true })).toBeVisible();
    await expect(aliases.getByText('cloud', { exact: true })).toBeVisible();
    await explore.getByRole('button', { name: 'Back' }).click();
    await explore.getByRole('searchbox').fill('tiktok');
    await expect(explore.locator('#card-tiktok')).toHaveCount(0);
    await page.bringToFront();
    await manage.click();
    await services.click();
    await find.fill('tiktok');
    await page.getByLabel('Show TikTok').click();
    await expect(explore.locator('#card-tiktok')).toBeAttached();
    await page.keyboard.press('Escape');
    await expect(services).toBeFocused();
    await page.keyboard.press('Escape');

    for (let n = 0; n < 2; n++) {
      const helper = await context.newPage();
      await helper.goto(root + 'index.html');
      await helper.evaluate(() => {
        const create = chrome.tabs.create.bind(chrome.tabs);
        chrome.tabs.create = ((options: chrome.tabs.CreateProperties) =>
          create({ ...options, url: 'about:blank#' + options.url })) as typeof chrome.tabs.create;
      });
      await helper.getByRole('combobox').fill('net');
      await expect(helper.getByRole('option', { selected: true })).toHaveCount(0);
      const opened = context.waitForEvent('page');
      await helper
        .getByRole('option')
        .filter({ hasText: 'Start page' })
        .filter({ hasText: 'Netflix' })
        .click({ modifiers: ['Control'] });
      const destination = await opened;
      await expect(destination).toHaveURL('about:blank#https://www.netflix.com/');
      await destination.close();
    }
    await page.bringToFront();
    await input.fill('net');
    await expect(selected).toContainText('Netflix');
    await manage.click();
    await page.getByRole('button', { name: 'Reset usage' }).click();
    await expect(page.getByRole('button', { name: 'Reset usage' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(input).toHaveValue('net');
    await expect(selected).toHaveCount(0);
  } finally {
    await context.close();
  }
});
