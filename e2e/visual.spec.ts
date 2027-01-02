import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium, expect, test, type CDPSession, type JSHandle } from '@playwright/test';
import { invokePalette } from './command';

// The toolbar popup has a Chromium target but no Playwright Page. Capture that
// target directly so the screenshot includes Chrome's actual popup sizing.
async function capturePopup(cdp: CDPSession, url: string) {
  const { targetInfos } = await cdp.send('Target.getTargets');
  const targetId = targetInfos.find((target) => target.url === url)!.targetId;
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId });
  try {
    const reply = new Promise<string>((resolve) =>
      cdp.once('Target.receivedMessageFromTarget', (event) => resolve(event.message)),
    );
    await cdp.send('Target.sendMessageToTarget', {
      sessionId,
      message: JSON.stringify({ id: 1, method: 'Page.captureScreenshot' }),
    });
    const { result, error } = JSON.parse(await reply);
    if (error) throw new Error(error.message);
    return Buffer.from(result.data, 'base64');
  } finally {
    await cdp.send('Target.detachFromTarget', { sessionId });
  }
}

async function checkLayout(doc: JSHandle<Document>, welcome: boolean, png: Buffer) {
  const layout = await doc.evaluate(async (d, image) => {
    const view = d.defaultView!;
    const bytes = Uint8Array.from(atob(image), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = new OffscreenCanvas(view.innerWidth, view.innerHeight);
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    // Check for painted detail inside each region. DOM bounds alone miss
    // blank screenshots, and exact pixel matches depend on system fonts.
    const regions = ['header input', '[aria-selected=true] strong', '.address', 'footer'];
    // The centered palette intentionally hides the artwork on short pages.
    if (!d.documentElement.classList.contains('overlay') || view.innerHeight > 480)
      regions.push('.banner');
    if (d.querySelector('.examples')) regions.push('.examples button');
    const blank = regions.filter((selector) => {
      const box = d.querySelector(selector)?.getBoundingClientRect();
      if (!box || box.width < 5 || box.height < 5) return true;
      const pixels = ctx.getImageData(box.x + 2, box.y + 2, box.width - 4, box.height - 4).data;
      let min = 255,
        max = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        const brightness = (pixels[i]! + pixels[i + 1]! + pixels[i + 2]!) / 3;
        min = Math.min(min, brightness);
        max = Math.max(max, brightness);
      }
      return max - min < 60;
    });
    const root = d.documentElement;
    const search = d.querySelector<HTMLInputElement>('[role=combobox]')!;
    const results = d.getElementById('results')!;
    const controls = d.querySelectorAll(
      'header input, header button, .examples button, [role=option]:first-child, footer > *',
    );
    const clipped = [...controls].filter((el) => {
      const box = el.getBoundingClientRect();
      return (
        box.left < 0 ||
        box.right > root.clientWidth + 1 ||
        box.top < 0 ||
        box.bottom > root.clientHeight + 1 ||
        !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ||
        !el.contains(d.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
      );
    });
    const box = d.body.getBoundingClientRect();
    return {
      blank,
      fullBanner: d.querySelector('img.banner')!.clientHeight > 100,
      offset: Math.max(
        Math.abs(box.x + box.width / 2 - view.innerWidth / 2),
        Math.abs(box.y + box.height / 2 - view.innerHeight / 2),
      ),
      focused: d.activeElement === search,
      inputWidth: search.clientWidth,
      examples: !!d.querySelector('.examples button'),
      overflow: Math.max(
        root.scrollWidth - root.clientWidth,
        results.scrollWidth - results.clientWidth,
      ),
      clipped: clipped.map((el) => el.getAttribute('aria-label') || el.textContent),
    };
  }, png.toString('base64'));
  expect(layout.offset).toBeLessThan(2);
  expect(layout.fullBanner).toBe(welcome);
  expect(layout.blank).toEqual([]);
  expect(layout.focused).toBe(true);
  expect(layout.inputWidth).toBeGreaterThan(250);
  expect(layout.examples).toBe(welcome);
  expect(layout.overflow).toBeLessThanOrEqual(1);
  expect(layout.clipped).toEqual([]);
}

for (const [theme, scale, screen, size] of [
  ['light', 1, '1920x1080', '1440,900'],
  ['dark', 1.25, '1366x768', '1080,610'],
  ['light', 2, '1920x1080', '960,540'],
] as const) {
  test(`palette layout in ${theme} mode at ${scale * 100}% scaling`, async () => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      // Keep the tab and the extension frame at the same native display scale.
      viewport: null,
      colorScheme: theme,
      reducedMotion: 'reduce',
      args: [
        '--enable-unsafe-extension-debugging',
        '--screen-info={' + screen + '}',
        '--window-size=' + size,
        '--force-device-scale-factor=' + scale,
        ...(theme === 'dark' ? ['--force-dark-mode'] : []),
      ],
      ignoreDefaultArgs: ['--disable-extensions', '--hide-scrollbars'],
    });
    try {
      const cdp = await context.browser()!.newBrowserCDPSession();
      const { id } = await cdp.send('Extensions.loadUnpacked', { path: resolve('dist') });
      const origin = 'chrome-extension://' + id;
      const tab = context.pages()[0]!;
      await tab.route('https://example.org/', (route) =>
        route.fulfill({ contentType: 'text/html', body: '<title>Example</title>' }),
      );
      await tab.goto('https://example.org/');
      const helper = await context.newPage();
      // Loading index.html in a tab would consume the first-run experience.
      await helper.goto(origin + '/explore.html');
      const shortcut = await helper.evaluate(
        async () =>
          (await chrome.commands.getAll()).find((command) => command.name === 'open-jump')
            ?.shortcut,
      );
      expect(shortcut).toBeTruthy();
      if (process.platform !== 'darwin') expect(shortcut).toBe('Alt+J');
      await tab.bringToFront();
      const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
      const targetId = targetInfos.find((t) => t.url === tab.url())!.targetId;
      for (const state of ['welcome', 'toolbar']) {
        await cdp.send('Extensions.triggerAction', { id, targetId });
        await helper.waitForFunction(() =>
          chrome.extension
            .getViews({ type: 'popup' })[0]
            ?.document.querySelector('[role=combobox]'),
        );
        const doc = await helper.evaluateHandle(
          () => chrome.extension.getViews({ type: 'popup' })[0]!.document,
        );
        await doc.evaluate(async (d) => {
          await d.fonts.ready;
          await d.querySelector('img')!.decode();
          await new Promise<void>((done) => d.defaultView!.requestAnimationFrame(() => done()));
        });
        const png = await capturePopup(cdp, origin + '/index.html');
        await writeFile(
          test.info().outputPath(state + '-' + theme + '-' + scale * 100 + '.png'),
          png,
        );
        await checkLayout(doc, state === 'welcome', png);
        if (state === 'toolbar') {
          // A short result list must not permanently shrink the next search.
          const height = await doc.evaluate((d) => d.body.clientHeight);
          const search = (value: string) =>
            doc.evaluate((d, query) => {
              const input = d.querySelector('input')!;
              input.value = query;
              input.dispatchEvent(new Event('input', { bubbles: true }));
            }, value);
          await search('gmail rules');
          await expect.poll(() => doc.evaluate((d) => d.body.clientHeight)).toBeLessThan(height);
          await search('');
          await expect.poll(() => doc.evaluate((d) => d.body.clientHeight)).toBe(height);
        }
        await doc.evaluate((d) => d.defaultView!.close());
      }

      const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
      const opened = tab.waitForEvent('framenavigated', (frame) => frame.url().startsWith(origin));
      await invokePalette(worker);
      const frame = await opened;
      await expect(frame.getByRole('combobox')).toBeFocused();
      await frame.locator('img.banner').evaluate((img: HTMLImageElement) => img.decode());
      await frame.evaluate(async () => {
        await document.fonts.ready;
      });
      const png = await tab.screenshot({
        path: test.info().outputPath('centered-' + theme + '-' + scale * 100 + '.png'),
      });
      await checkLayout(await frame.evaluateHandle(() => document), false, png);
    } finally {
      await context.close();
    }
  });
}
