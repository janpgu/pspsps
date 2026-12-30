import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import axe from 'axe-core';

const base = 'https://example.org/pspsps/';
test.use({ channel: 'chromium', reducedMotion: 'reduce' });
test.beforeEach(async ({ page }) => {
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (!url.startsWith(base)) return route.abort();
    const file = url.slice(base.length) || 'index.html';
    return route.fulfill({ path: resolve('site/dist', file) });
  });
  await page.goto(base);
});

test('preview commands without navigating or sending queries', async ({ page }) => {
  const input = page.getByRole('textbox', { name: 'Try a shortcut' });
  const result = page.locator('.result');
  await expect(result).toContainText('mail.google.com/mail/u/0/#settings/filters');
  const requests: string[] = [];
  page.on('request', (req) => requests.push(req.url()));
  await input.fill('ci');
  await expect(result).toContainText('github.com/janpgu/pspsps/actions');
  await input.fill('kronk releases');
  await input.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('https://github.com/janpgu/kronk/releases');
  await page.keyboard.press('Escape');
  await expect(input).toBeFocused();
  await input.fill('sonarr queue');
  await expect(result).toContainText('sonarr.example.org/activity/queue');
  await input.fill('xyzxyzxyzxyz');
  await expect(result).toBeDisabled();
  await page.getByRole('button', { name: 'spotify cancel' }).click();
  await expect(result).toContainText('Manage Premium');
  await page.keyboard.type('gmail rules');
  await expect(input).toHaveValue('gmail rules');
  expect(page.url()).toBe(base);
  expect(requests.filter((url) => !url.startsWith(base + 'assets/'))).toEqual([]);
});

test('browse a category, filter tasks and try a destination', async ({ page }) => {
  const grid = page.locator('.grid');
  await page.getByLabel('Category').selectOption('Self-hosted');
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page.getByRole('button', { name: 'Previous page' })).toBeEnabled();
  const search = page.getByRole('searchbox');
  await search.fill('sonarr queue');
  await grid.getByRole('button', { name: /Sonarr/ }).click();
  await grid.getByRole('button', { name: /Queue/ }).click();
  await expect(page.getByRole('textbox')).toHaveValue('sonarr queue');
  await expect(page.locator('.result')).toContainText('sonarr.example.org/activity/queue');
  await page.getByRole('button', { name: /All services/ }).click();
  await expect(grid.getByRole('button', { name: /Sonarr/ })).toBeFocused();
  await search.fill('nothinghere');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(grid.getByRole('button', { name: /Gmail/ })).toBeVisible();
});

test('load the demo on demand and keep the directory accessible on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 720 });
  await expect(page.locator('video')).toHaveAttribute('preload', 'none');
  await expect(page.getByRole('link', { name: 'Add to Chrome' })).toHaveAttribute(
    'href',
    'https://github.com/janpgu/pspsps#install-in-chrome',
  );
  await page.evaluate(axe.source);
  const violations = await page.evaluate(async () => {
    const report = await window.axe.run({
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    });
    return report.violations.map(({ id, nodes }) => [
      id,
      nodes.slice(0, 3).map((n) => [n.target, n.failureSummary]),
    ]);
  });
  expect(violations).toEqual([]);
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Play the demo' }).click();
  await expect(page.locator('video')).toHaveJSProperty('controls', true);
  await expect(page.locator('video')).toHaveJSProperty('paused', false);
});

test('wide screens keep the scenery full width and the controls in view', async ({ page }) => {
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [
    [1366, 665],
    [1920, 970],
    [3060, 1540],
    [3440, 1330],
    [5120, 1300],
  ] as const) {
    await page.setViewportSize({ width, height });
    const layout = await page.evaluate(() => {
      const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      const palette = rect('.palette');
      return {
        fullWidth: ['header img', 'main', 'aside img', 'footer'].every((selector) => {
          const { left, right } = rect(selector);
          return left === 0 && right === innerWidth;
        }),
        pageWidth: document.body.scrollWidth,
        paletteCenter: palette.left + palette.width / 2,
        paletteWidth: palette.width,
        installBottom: rect('.install').bottom,
      };
    });
    expect(layout.fullWidth).toBe(true);
    expect(layout.pageWidth).toBe(width);
    expect(layout.paletteCenter).toBeCloseTo(width / 2, 0);
    expect(layout.paletteWidth).toBeLessThan(width / 2);
    expect(layout.installBottom).toBeLessThanOrEqual(height);
  }
});
