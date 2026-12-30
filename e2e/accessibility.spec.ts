import { resolve } from 'node:path';
import { chromium, expect, test, type Page } from '@playwright/test';
import axe from 'axe-core';

declare global {
  interface Window {
    axe: typeof axe;
  }
}

async function audit(page: Page) {
  await page.evaluate(axe.source);
  const violations = await page.evaluate(async () => {
    const report = await window.axe.run({
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    });
    return report.violations.map(({ id, nodes }) => ({
      id,
      nodes: nodes.slice(0, 3).map((node) => [node.target, node.failureSummary]),
    }));
  });
  expect.soft(violations, page.url()).toEqual([]);
  expect.soft(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
}

test('keyboard navigation and accessible controls in a narrow palette and Explore', async () => {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: ['--enable-unsafe-extension-debugging'],
    ignoreDefaultArgs: ['--disable-extensions'],
    viewport: { width: 320, height: 420 },
    reducedMotion: 'reduce',
  });
  try {
    const cdp = await context.browser()!.newBrowserCDPSession();
    const { id } = await cdp.send('Extensions.loadUnpacked', { path: resolve('dist') });
    const page = context.pages()[0]!;
    const root = 'chrome-extension://' + id + '/';
    await page.goto(root + 'index.html');
    const input = page.getByRole('combobox');
    await expect(input).toBeFocused();
    await audit(page);
    await page.emulateMedia({ colorScheme: 'dark' });
    await input.fill('amazon orders');
    await expect(input).not.toHaveAttribute('aria-activedescendant');
    await expect(
      page.getByRole('status').filter({ hasText: 'Choose an Amazon store' }),
    ).toContainText('arrow keys');
    await input.press('Enter');
    await expect(input).toBeFocused();
    await input.press('ArrowDown');
    await expect(input).toHaveAttribute('aria-activedescendant', 'result-0');
    await audit(page);
    await input.fill('gmail rules');
    await audit(page);
    await page.emulateMedia({ forcedColors: 'active' });
    await expect(page.getByRole('option', { selected: true })).toHaveCSS('outline-style', 'solid');
    await page.emulateMedia({ forcedColors: 'none' });
    await input.press('Tab');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Saved shortcuts' })).toBeFocused();
    await page.keyboard.press('Enter');
    const add = page.getByRole('button', { name: 'Add shortcut' });
    await expect(add).toBeVisible();
    await audit(page);
    const preferences = page.getByRole('button', { name: 'Aliases & hidden services' });
    await preferences.press('Enter');
    await page.getByRole('searchbox').fill('hetz');
    await page.getByRole('button', { name: /^Hetzner / }).press('Enter');
    await expect(page.getByLabel('Alias for Hetzner', { exact: true })).toBeFocused();
    await audit(page);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(preferences).toBeFocused();
    await add.press('Enter');
    await audit(page);
    await page.keyboard.press('Escape');
    await expect(add).toBeFocused();
    const backup = page.getByRole('button', { name: 'Back up & restore' });
    await backup.press('Enter');
    await audit(page);
    await page.keyboard.press('Escape');
    await expect(backup).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(input).toBeFocused();
    await page.goto(root + 'explore.html');
    await expect(page.getByRole('searchbox')).toBeFocused();
    await audit(page);
    await page.getByRole('searchbox').fill('github');
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Filter shortcuts')).toBeFocused();
    await audit(page);
    await page.keyboard.press('Escape');
    await expect(page.getByLabel('Filter shortcuts')).toHaveValue('');
    await page.keyboard.press('Escape');
    await expect(page.locator('#card-github')).toBeFocused();
  } finally {
    await context.close();
  }
});

test('a thousand matches remain reachable without mounting every option', async () => {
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
    await page.evaluate(async () => {
      await chrome.storage.local.clear();
      await chrome.storage.local.set(
        Object.fromEntries(
          Array.from({ length: 1000 }, (_, i) => [
            'shortcut:' + i,
            { kind: 'link', name: 'Zebra ' + i, id: String(i), url: 'https://example.com/' + i },
          ]),
        ),
      );
    });
    await page.reload();
    const input = page.getByRole('combobox');
    await input.fill('zebra');
    const options = page.getByRole('option');
    await expect(options.first()).toHaveAttribute('aria-setsize', '1000');
    expect(await options.count()).toBeLessThan(30);
    await input.press('ArrowUp');
    await expect(input).toHaveAttribute('aria-activedescendant', 'result-999');
    await expect(page.locator('#result-999')).toBeInViewport();
    await input.press('ArrowDown');
    await expect(page.locator('#result-0')).toBeInViewport();
    await page.getByRole('listbox').evaluate((el) => (el.scrollTop = el.scrollHeight));
    await expect(page.locator('#result-17')).toBeAttached();
    await input.fill('gmail rules');
    await expect(options).toHaveCount(1);
    await expect(options).toBeInViewport();
  } finally {
    await context.close();
  }
});
