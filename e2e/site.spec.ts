import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import axe from 'axe-core';

const base = 'https://example.org/pspsps/';
const store = 'https://chromewebstore.google.com/detail/pspsps/iihdpefjbajeenmkgdnaaodkkbcogllk';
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

test('install from the Chrome Web Store and keep the repository in navigation', async ({
  page,
}) => {
  await expect(page.getByRole('link', { name: 'Add to Chrome' })).toHaveAttribute('href', store);
  await expect(page.getByRole('navigation').getByRole('link', { name: 'GitHub' })).toHaveAttribute(
    'href',
    'https://github.com/janpgu/pspsps',
  );
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('link directly to the Chrome Web Store', async ({ page }) => {
    await expect(page.getByRole('link', { name: /Chrome Web Store/ })).toHaveAttribute(
      'href',
      store,
    );
  });
});

test('serve the declared favicon sizes from the deployed site', async ({ page }) => {
  const icons = await page.locator('link[rel="icon"]').evaluateAll(async (links) =>
    Promise.all(
      links.map(async (link) => {
        const image = new Image();
        image.src = (link as HTMLLinkElement).href;
        await image.decode();
        return [link.getAttribute('sizes'), image.naturalWidth, image.naturalHeight];
      }),
    ),
  );
  expect(icons).toEqual([16, 32, 128].map((size) => [`${size}x${size}`, size, size]));
});

test('publish a full-size link preview in the static page metadata', async ({ page }) => {
  const canonical = 'https://janpgu.github.io/pspsps/';
  const preview = await page.evaluate(async () => {
    const source = await (await fetch(location.href)).text();
    const doc = new DOMParser().parseFromString(source, 'text/html');
    const meta = (name: string) =>
      doc.querySelector<HTMLMetaElement>(`meta[property="${name}"], meta[name="${name}"]`)?.content;
    const image = new Image();
    image.src = new URL(meta('og:image')!).pathname;
    await image.decode();
    return {
      canonical: doc.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href,
      url: meta('og:url'),
      image: meta('og:image'),
      twitter: meta('twitter:image'),
      card: meta('twitter:card'),
      size: [image.naturalWidth, image.naturalHeight],
    };
  });
  expect(preview).toEqual({
    canonical,
    url: canonical,
    image: canonical + 'share.png',
    twitter: canonical + 'share.png',
    card: 'summary_large_image',
    size: [1200, 630],
  });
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

test('preview a local prefix immediately and wait for a choice on partial creation commands', async ({
  page,
}) => {
  const input = page.getByRole('textbox');
  const dialog = page.getByRole('dialog');
  await input.fill('bill');
  await input.press('Enter');
  await expect(dialog).toContainText('github.com/settings/billing/summary');
  await page.keyboard.press('Escape');
  await input.fill('sheets');
  await expect(page.locator('.result')).toContainText('↑ ↓');
  await input.press('Enter');
  await expect(dialog).toHaveCount(0);
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(dialog).toContainText('docs.google.com/spreadsheets/create');
  await page.keyboard.press('Escape');
  await input.fill('new');
  await expect(page.locator('.result')).toContainText('↑ ↓');
  await page.locator('.result').click();
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(base);
});

test('try abbreviated searches from Explore in the demo', async ({ page }) => {
  const directory = page.locator('#shortcuts');
  const input = page.getByRole('textbox', { name: 'Try a shortcut' });
  for (const [command, address] of [
    ['gm dra', 'mail.google.com/mail/u/0/#drafts'],
    ['spot lib', 'open.spotify.com/collection'],
  ] as const) {
    await directory.getByRole('button', { name: command, exact: true }).click();
    await expect(input).toBeFocused();
    await expect(input).toHaveValue(command);
    await expect(page.locator('.result')).toContainText(address);
    await expect(page).toHaveURL(base);
  }
});

test('use the advertised Spotify command in the hint, row and preview', async ({ page }) => {
  const directory = page.locator('#shortcuts');
  await directory.getByRole('button', { name: /^Spotify/ }).click();
  await expect(directory).toContainText(
    'On Spotify, type “cancel”. From another site, type “spotify cancel”.',
  );
  const premium = directory.getByRole('button', { name: /^Manage Premium/ });
  await expect(premium).toContainText('spotify cancel');
  await premium.click();
  await expect(page.getByRole('textbox')).toHaveValue('spotify cancel');
  await expect(page.locator('.result')).toContainText('spotify.com/account/subscription/manage/');
});

test('browse a category, filter tasks and try a destination', async ({ page }) => {
  const grid = page.locator('.grid');
  await page.getByLabel('Category').selectOption('Self-hosted');
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page.getByRole('button', { name: 'Previous page' })).toBeEnabled();
  const search = page.getByRole('searchbox');
  await search.fill('sonarr queue');
  await grid.getByRole('button', { name: /Sonarr/ }).click();
  await expect(page.getByRole('group', { name: 'Service aliases' })).toHaveCount(0);
  await grid.getByRole('button', { name: /Queue/ }).click();
  await expect(page.getByRole('textbox')).toHaveValue('sonarr queue');
  await expect(page.locator('.result')).toContainText('sonarr.example.org/activity/queue');
  await page.getByRole('button', { name: /All services/ }).click();
  await expect(grid.getByRole('button', { name: /Sonarr/ })).toBeFocused();
  await search.fill('nothinghere');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(search).toBeFocused();
  await expect(grid.getByRole('button', { name: /Gmail/ })).toBeVisible();
});

test('explain short commands and preview full GitHub commands across pages', async ({ page }) => {
  const directory = page.locator('#shortcuts');
  await directory.getByRole('button', { name: /^GitHub/ }).click();
  await expect(directory).toContainText(
    'On GitHub, type “billing”. From another site, type “github billing” or “gh billing”.',
  );
  const aliases = directory.getByRole('group', { name: 'Service aliases' });
  for (const name of ['gh', 'git']) {
    const chip = aliases.getByRole('button', { name: 'Try ' + name + ' billing' });
    await expect(chip).toHaveText(name);
    await chip.click();
    await expect(page.getByRole('textbox')).toBeFocused();
    await expect(page.getByRole('textbox')).toHaveValue(name + ' billing');
    await expect(page.locator('.result')).toContainText('github.com/settings/billing/summary');
  }
  await expect(directory.getByRole('button', { name: /^Actions/ })).toContainText('github ci');
  await directory.getByRole('button', { name: 'Next page' }).click();
  await expect(directory.getByRole('button', { name: /^Plans and licensing/ })).toContainText(
    'github cancel',
  );
  await directory.getByRole('button', { name: /^Billing/ }).click();
  await expect(page.getByRole('textbox')).toHaveValue('github billing');
  await expect(page.locator('.result')).toContainText('github.com/settings/billing/summary');
});

test('respect reduced motion and keep the preview readable across screen sizes', async ({
  page,
}) => {
  await expect(page.locator('html')).toHaveCSS('scroll-behavior', 'auto');
  const input = page.getByRole('textbox');
  await input.fill('spotify cancel');
  await input.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveAccessibleName(/Spotify.*Manage Premium/);
  for (const [width, height] of [
    [320, 680],
    [1440, 900],
    [6144, 1560],
  ] as const) {
    await page.setViewportSize({ width, height });
    const dimensions = await dialog.evaluate((el) => ({
      width: el.clientWidth,
      contentWidth: el.scrollWidth,
      height: el.scrollHeight,
    }));
    expect(dimensions.contentWidth).toBe(dimensions.width);
    expect(dimensions.height).toBeLessThan(height);
    expect(dimensions.width).toBeGreaterThanOrEqual(Math.min(width * 0.88, 500));
    expect(dimensions.width).toBeLessThanOrEqual(540);
  }
  await page.getByRole('button', { name: 'Close preview' }).click();
  await expect(input).toBeFocused();
});

test('load the demo on demand and keep the directory accessible on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 720 });
  await expect(page.locator('video')).toHaveAttribute('preload', 'none');
  await expect(page.getByRole('link', { name: 'Add to Chrome' })).toBeVisible();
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

test('keep the hero in view and the landscape in proportion on desktop', async ({ page }) => {
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [
    [840, 670],
    [1366, 665],
    [1440, 900],
    [1920, 970],
    [3060, 1540],
    [3440, 1330],
    [5120, 1300],
    [6144, 1560],
    [7680, 1960],
    [7680, 2160],
  ] as const) {
    await test.step(`${width} × ${height}`, async () => {
      await page.setViewportSize({ width, height });
      const layout = await page.evaluate(() => {
        const rect = (selector: string) =>
          document.querySelector(selector)!.getBoundingClientRect();
        const palette = rect('.palette');
        const cat = document.querySelector<SVGSVGElement>('header .cat')!;
        const bounds = cat.getBBox();
        const scale = cat.clientWidth / cat.viewBox.baseVal.width;
        return {
          fullWidth: ['header .landscape', 'main', 'aside .landscape', 'footer'].every(
            (selector) => {
              const { left, right } = rect(selector);
              return left === 0 && right === innerWidth;
            },
          ),
          pageWidth: document.body.scrollWidth,
          paletteCenter: palette.left + palette.width / 2,
          paletteWidth: palette.width,
          heroHeight: rect('header').height,
          installBottom: rect('.install').bottom,
          catLeft: cat.getBoundingClientRect().left + bounds.x * scale,
          catHeight: bounds.height * scale,
          privacyHeight: rect('aside').height,
        };
      });
      expect(layout.fullWidth).toBe(true);
      expect(layout.pageWidth).toBe(width);
      expect(layout.paletteCenter).toBeCloseTo(width / 2, 0);
      expect(layout.paletteWidth).toBeLessThan(width / 2);
      expect(layout.heroHeight).toBeLessThanOrEqual(height);
      expect(layout.installBottom).toBeLessThanOrEqual(height);
      expect(layout.catLeft).toBeGreaterThan((width + layout.paletteWidth) / 2);
      expect(layout.catHeight).toBeGreaterThan(layout.heroHeight * 0.24);
      expect(layout.catHeight).toBeLessThan(layout.heroHeight * 0.4);
      expect(layout.privacyHeight).toBeLessThan(height * 0.85);
    });
  }
});

test('cap the desktop artwork and controls on large screens', async ({ page }) => {
  await page.evaluate(() => document.fonts.ready);
  const measure = async (width: number, height: number) => {
    await page.setViewportSize({ width, height });
    return page.evaluate(() => ({
      palette: document.querySelector('.palette')!.getBoundingClientRect().width,
      cat: document.querySelector('header .cat')!.getBoundingClientRect().width,
      hero: document.querySelector('header')!.getBoundingClientRect().height,
      directory: document.querySelector('#shortcuts')!.getBoundingClientRect().width,
    }));
  };

  const desktop = await measure(1920, 975);
  expect(desktop.palette).toBeGreaterThanOrEqual(480);
  expect(desktop.palette).toBeLessThanOrEqual(520);
  expect(desktop.hero).toBeLessThanOrEqual(900);
  expect(await measure(2560, 1300)).toEqual(desktop);
  expect(await measure(5120, 1300)).toEqual(desktop);
  expect(await measure(7680, 2160)).toEqual(desktop);
});

test('keep desktop text sizes stable as browser zoom reduces the CSS viewport', async ({
  page,
}) => {
  const fontSizes = () =>
    page.evaluate(() =>
      [
        'nav',
        'h1',
        '.intro',
        '.palette input',
        '.result',
        '.install',
        '#demo p',
        '.grid button',
        '.privacy p',
      ].map((selector) => getComputedStyle(document.querySelector(selector)!).fontSize),
    );
  await page.setViewportSize({ width: 1920, height: 975 });
  const initial = await fontSizes();
  for (const zoom of [1.1, 1.25, 1.5, 1.75, 2]) {
    const width = Math.floor(1920 / zoom);
    await page.setViewportSize({ width, height: Math.floor(975 / zoom) });
    expect(await fontSizes(), `${zoom * 100}%`).toEqual(initial);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

test('bring the whole palette into view on short windows', async ({ page }) => {
  await page.setViewportSize({ width: 384, height: 195 });
  const palette = page.locator('.palette');
  await page.getByRole('button', { name: 'Try it' }).click();
  await expect(palette).toBeInViewport({ ratio: 1 });
  await page.locator('.grid').getByRole('button', { name: /Gmail/ }).click();
  await page
    .locator('.grid')
    .getByRole('button', { name: /Filters/ })
    .click();
  await expect(page.getByRole('textbox')).toBeFocused();
  await expect(palette).toBeInViewport({ ratio: 1 });
});

test('keep the mobile controls above the scenery without overflowing', async ({ page }) => {
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 600, 800]) {
    await page.setViewportSize({ width, height: 844 });
    const layout = await page.evaluate(() => {
      const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      return {
        pageWidth: document.body.scrollWidth,
        controlsBottom: rect('.benefits').bottom,
        eyesTop: rect('.cat ellipse').top,
        footerRight: rect('footer a:last-child').right,
      };
    });
    expect(layout.pageWidth).toBe(width);
    expect(layout.controlsBottom).toBeLessThan(layout.eyesTop);
    expect(layout.footerRight).toBeLessThanOrEqual(width);
  }
});
