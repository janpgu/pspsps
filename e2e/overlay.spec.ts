import { resolve } from 'node:path';
import { chromium, expect, test } from '@playwright/test';

test('the shortcut centers Jump without exposing searches to the page', async () => {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: ['--enable-unsafe-extension-debugging'],
    ignoreDefaultArgs: ['--disable-extensions'],
  });
  try {
    await context.route(/^https?:/, (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<style>iframe, dialog { display:none !important }</style><input id="draft"><script>document.onkeydown=()=>document.title="leaked"</script>',
      }),
    );
    const cdp = await context.browser()!.newBrowserCDPSession();
    const { id } = await cdp.send('Extensions.loadUnpacked', { path: resolve('dist') });
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    const page = context.pages()[0]!;
    await page.goto('https://github.com/example/project/pull/42');
    const helper = await context.newPage();
    await helper.goto('chrome-extension://' + id + '/index.html');
    await page.bringToFront();

    // CDP key events skip Chrome's shortcut handling. Grant activeTab with a real
    // toolbar invocation, then dispatch the browser command in the worker.
    const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
    const target = targetInfos.find((t) => t.url === page.url())!;
    await cdp.send('Extensions.triggerAction', { id, targetId: target.targetId });
    const waitForPopup = () =>
      helper.waitForFunction(() =>
        chrome.extension.getViews({ type: 'popup' })[0]?.document.querySelector('[role=combobox]'),
      );
    await waitForPopup();
    await helper.evaluate(() => chrome.extension.getViews({ type: 'popup' })[0]!.close());
    const invoke = () =>
      worker.evaluate(async () => {
        const [tab] = await chrome.tabs.query({ currentWindow: true, active: true });
        const event = chrome.commands.onCommand as typeof chrome.commands.onCommand & {
          dispatch: (command: string, tab?: chrome.tabs.Tab) => void;
        };
        event.dispatch('open-jump', tab);
      });
    const open = async () => {
      const loaded = page.waitForEvent('framenavigated', (f) =>
        f.url().startsWith('chrome-extension://' + id),
      );
      await invoke();
      const frame = await loaded;
      await expect(frame.getByRole('combobox')).toBeFocused();
      return frame;
    };
    // Simulate an extension frame whose first layout has no available height.
    await page.setViewportSize({ width: 2000, height: 1014 });
    const delayedLayout = await page.addInitScript(() => {
      if (location.protocol !== 'chrome-extension:') return;
      document.addEventListener('readystatechange', () => {
        if (document.readyState === 'interactive') document.body.style.maxHeight = '0px';
      });
    });
    const draft = page.locator('#draft');
    await draft.fill('unsent message');
    const palette = await open();
    await delayedLayout.dispose();
    expect(await palette.evaluate(() => document.body.offsetHeight)).toBe(0);
    await palette.evaluate(() => document.body.style.removeProperty('max-height'));
    const initial = await palette.evaluate(() => {
      const box = document.body.getBoundingClientRect();
      return {
        x: box.x + box.width / 2 - innerWidth / 2,
        y: box.y + box.height / 2 - innerHeight / 2,
        top: box.top,
      };
    });
    expect(Math.abs(initial.x)).toBeLessThan(1);
    expect(Math.abs(initial.y)).toBeLessThan(1);
    await page.keyboard.type('ci');
    await expect(palette.getByRole('option')).toContainText('github.com/example/project/actions');
    expect(await palette.evaluate(() => document.body.getBoundingClientRect().top)).toBe(
      initial.top,
    );
    await page.keyboard.press('Escape');
    await expect(draft).toBeFocused();
    await expect(draft).toHaveValue('unsent message');
    expect(await page.title()).not.toBe('leaked');
    await page.setViewportSize({ width: 1280, height: 720 });
    const normal = await open();
    const centerOffset = await normal.evaluate(() => {
      const box = document.body.getBoundingClientRect();
      return Math.abs(box.top + box.height / 2 - innerHeight / 2);
    });
    expect(centerOffset).toBeLessThan(1);
    await page.mouse.click(5, 5);
    await expect(draft).toBeFocused();
    await open();
    await invoke();
    await expect(draft).toBeFocused();

    // An unsolicited iframe must never render the user's shortcuts.
    const rogue = page.waitForEvent('framenavigated', (f) => f.url().endsWith('#forged'));
    await page.evaluate((id) => {
      const frame = document.createElement('iframe');
      frame.src = 'chrome-extension://' + id + '/index.html#forged';
      document.body.append(frame);
    }, id);
    const forged = await rogue;
    await forged.waitForLoadState();
    await expect(forged.locator('#app')).toBeEmpty();

    await page.setViewportSize({ width: 370, height: 480 });
    const narrow = await open();
    expect(await narrow.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
    await page.keyboard.type('releases');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('https://github.com/example/project/releases');

    await page.goto('chrome://version/');
    await invoke();
    await waitForPopup();
    expect(page.frames()).toHaveLength(1);
  } finally {
    await context.close();
  }
});
