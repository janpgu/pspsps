import { resolve } from 'node:path';
import { chromium, expect, test, type Frame } from '@playwright/test';
import { compileCatalog } from '../scripts/registry';

const github = compileCatalog().services.find((site) => site.id === 'github')!;

test('the shortcut centers pspsps without exposing searches to the page', async () => {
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
      const own = (frame: Frame) =>
        frame.url().startsWith('chrome-extension://' + id) && !frame.url().endsWith('#forged');
      const loaded = page.frames().find(own) ?? page.waitForEvent('framenavigated', own);
      await invoke();
      const frame = await loaded;
      await expect(frame.getByRole('combobox')).toBeFocused();
      return frame;
    };
    // Simulate an extension frame whose first layout has no available height.
    await page.setViewportSize({ width: 2000, height: 1014 });
    const delayedLayout = await page.addInitScript(() => {
      if (location.protocol !== 'chrome-extension:') return;
      // Simulate the browser dropping the initial focus during frame activation.
      document.addEventListener(
        'focusin',
        (event) => {
          if (event.target instanceof HTMLInputElement) event.target.blur();
        },
        { once: true },
      );
      document.addEventListener('readystatechange', () => {
        if (document.readyState === 'interactive') document.body.style.maxHeight = '0px';
      });
    });
    const draft = page.locator('#draft');
    await draft.fill('unsent message');
    const palette = await open();
    await delayedLayout.dispose();
    expect(await palette.evaluate(() => document.body.offsetHeight)).toBe(0);
    await palette.evaluate(async () => {
      document.body.style.removeProperty('max-height');
      // Let the first visible layout paint before typing into the search field.
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
    });
    await expect(palette.getByText('On GitHub')).toBeVisible();
    await palette.getByRole('button', { name: 'See all ' + github.destinations.length }).click();
    const filter = palette.getByLabel('Filter shortcuts');
    await expect(filter).toBeFocused();
    await expect(
      palette.getByText(
        'On GitHub, type “billing”. From another site, type “github billing” or “gh billing”.',
      ),
    ).toBeVisible();
    await filter.fill('ci');
    await filter.press('ArrowDown');
    const actions = palette.getByRole('button', { name: /^Actions/ });
    await expect(actions).toBeFocused();
    await expect(actions).toContainText('https://github.com/example/project/actions');
    await palette.getByRole('button', { name: 'Pin Actions' }).click();
    await expect(palette.getByRole('button', { name: 'Unpin Actions' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(palette.getByRole('combobox')).toBeFocused();
    await expect(palette.getByText('Pinned', { exact: true }).first()).toBeVisible();
    await palette.getByRole('combobox').press('Alt+p');
    await expect(
      palette.getByRole('button', { name: /^(Alt\+P|⌥P) Pin GitHub Actions/ }),
    ).toBeVisible();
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
    // Escape removes the focused frame. Wait for focus to return before sending keyup.
    await page.keyboard.down('Escape');
    await expect(draft).toBeFocused();
    await page.keyboard.up('Escape');
    await expect(draft).toHaveValue('unsent message');
    expect(await page.title()).not.toBe('leaked');
    await expect(palette.locator('#app')).toBeEmpty();
    await page.setViewportSize({ width: 1280, height: 720 });
    // A cached frame starts empty and must read the latest tab context on every invocation.
    await page.evaluate(() => history.replaceState(null, '', '/example/other/issues'));
    const normal = await open();
    expect(normal).toBe(palette);
    await expect(normal.getByRole('combobox')).toHaveValue('');
    await expect(normal.getByRole('option').first()).toContainText('example/other/actions');
    await page.evaluate(() => history.replaceState(null, '', '/example/project/pull/42'));
    const centerOffset = await normal.evaluate(() => {
      const box = document.body.getBoundingClientRect();
      return Math.abs(box.top + box.height / 2 - innerHeight / 2);
    });
    expect(centerOffset).toBeLessThan(1);
    await normal.getByRole('button', { name: 'Saved shortcuts' }).click();
    await normal.getByRole('button', { name: 'Back up & restore' }).click();
    const download = page.waitForEvent('download');
    await normal.getByRole('button', { name: 'Export backup' }).click();
    const secret = 'other test phrase';
    await normal.getByLabel('Backup passphrase').fill(secret);
    await normal.getByLabel('Confirm passphrase').fill(secret);
    await normal.getByRole('button', { name: 'Download backup' }).click();
    const backup = await download;
    expect(await backup.failure()).toBeNull();
    await normal.locator('input[type=file]').setInputFiles(await backup.path());
    await normal.getByLabel('Backup passphrase').fill(secret);
    await normal.getByRole('button', { name: 'Unlock backup' }).click();
    await expect(normal.getByRole('button', { name: 'Merge backup' })).toBeEnabled();
    await page.mouse.click(5, 5);
    await expect(draft).toBeFocused();
    await test.step('video frames remain visible under the dark overlay', async () => {
      await page.emulateMedia({ colorScheme: 'dark' });
      const paint = await page.evaluateHandle(async () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d')!;
        const draw = (color: string) => {
          ctx.fillStyle = color;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        };
        draw('red');
        const video = document.createElement('video');
        video.tabIndex = 0;
        video.style.cssText = 'position:fixed;top:80px;left:0;width:300px;height:150px';
        video.muted = true;
        video.srcObject = canvas.captureStream();
        document.body.append(video);
        await video.play();
        return draw;
      });
      // Sample the composited page, since playback can continue behind an opaque frame.
      const sample = () => page.screenshot({ clip: { x: 50, y: 100, width: 16, height: 16 } });
      const original = await sample();
      const videoPalette = await open();
      await expect.poll(sample).not.toEqual(original);
      const dimmed = await sample();
      await paint.evaluate((draw) => draw('lime'));
      await expect.poll(sample).not.toEqual(dimmed);

      // A late player update can take focus after the palette is already visible.
      await page.evaluate(() => document.querySelector('video')!.focus());
      const search = videoPalette.getByRole('combobox');
      await expect(search).toBeFocused();
      await page.keyboard.type('ci');
      await expect(search).toHaveValue('ci');
      expect(await page.title()).not.toBe('leaked');
      await page.keyboard.press('Tab');
      await expect(videoPalette.getByRole('button', { name: 'Save a shortcut' })).toBeFocused();
      await invoke();
      await expect(draft).toBeFocused();
    });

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

    await page.setViewportSize({ width: 740, height: 960 });
    await worker.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ currentWindow: true, active: true });
      await chrome.tabs.setZoom(tab!.id!, 2);
    });
    const slow = await page.addInitScript(() => {
      if (location.protocol !== 'chrome-extension:') return;
      const load = window.fetch;
      window.fetch = async (...args) => {
        await new Promise((resolve) =>
          window.addEventListener('load-catalog', resolve, { once: true }),
        );
        return load(...args);
      };
    });
    const firstKeys = page.waitForEvent('framenavigated', (f) =>
      f.url().startsWith('chrome-extension://' + id),
    );
    await invoke();
    const narrow = await firstKeys;
    await expect(narrow.locator('header input')).toBeFocused();
    await page.keyboard.type('rel');
    await narrow.evaluate(() => window.dispatchEvent(new Event('load-catalog')));
    await slow.dispose();
    await expect(narrow.getByRole('combobox')).toHaveValue('rel');
    await expect(narrow.getByRole('combobox')).toBeFocused();
    await expect.poll(() => narrow.evaluate(() => innerWidth)).toBe(370);
    expect(
      await narrow.evaluate(() => document.body.scrollWidth <= document.body.clientWidth),
    ).toBe(true);
    await page.keyboard.type('eases');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('https://github.com/example/project/releases');

    const billing = await open();
    const input = billing.getByRole('combobox');
    await input.fill('noti');
    await expect(billing.getByRole('option', { selected: true })).toContainText(
      'github.com/notifications',
    );
    await input.fill('bill');
    await expect(input).toHaveAttribute('aria-activedescendant', 'result-0');
    await expect(billing.getByRole('option', { selected: true })).toContainText(
      'github.com/settings/billing/summary',
    );
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('https://github.com/settings/billing/summary');

    await worker.evaluate(async () => {
      await chrome.storage.local.clear();
      await chrome.storage.local.set({
        amazonMarket: 'de',
        'shortcut:sab': {
          id: 'sab',
          name: 'SABnzbd',
          kind: 'server',
          service: 'sabnzbd',
          url: 'https://nas.example/media/sabnzbd/',
        },
      });
    });
    for (const action of ['escape', 'new tab', 'same tab', 'ama', 'sab']) {
      const url = action === 'escape' ? 'chrome://version/' : 'chrome://newtab/';
      await page.bringToFront();
      await page.goto(url);
      const original = page.url();
      const opened = context.waitForEvent('page');
      await invoke();
      const popup = await opened;
      const search = popup.getByRole('combobox');
      await expect(search).toBeFocused();
      if (url === 'chrome://version/') expect(page.frames()).toHaveLength(1);
      expect(
        page.frames().some((frame) => frame.url().startsWith('chrome-extension://' + id)),
      ).toBe(false);
      const closed = popup.waitForEvent('close');
      if (action === 'escape') {
        await search.dispatchEvent('keydown', { key: 'Escape' });
        await closed;
        await expect(page).toHaveURL(original);
      } else if (action === 'new tab') {
        // Chrome may start a new window's first request before Playwright can intercept it.
        await popup.evaluate(() => {
          const create = chrome.tabs.create.bind(chrome.tabs);
          Object.assign(chrome.tabs, {
            create: (options: chrome.tabs.CreateProperties) =>
              create({ ...options, url: 'about:blank#' + options.url }),
          });
        });
        const created = context.waitForEvent('page');
        await search.fill('gmail rules');
        await search.dispatchEvent('keydown', { key: 'Enter', ctrlKey: true });
        await closed;
        const destination = await created;
        await expect(destination).toHaveURL(
          'about:blank#https://mail.google.com/mail/u/0/#settings/filters',
        );
        const count = await helper.evaluate(
          async () => (await chrome.tabs.query({ currentWindow: true })).length,
        );
        expect(count).toBe(3);
        await expect(page).toHaveURL(original);
        await destination.close();
      } else if (action === 'same tab') {
        await search.fill('gmail rules');
        await search.dispatchEvent('keydown', { key: 'Enter' });
        await closed;
        await expect(page).toHaveURL('https://mail.google.com/mail/u/0/#settings/filters');
      } else {
        const home =
          action === 'ama' ? 'https://www.amazon.de/' : 'https://nas.example/media/sabnzbd/';
        const selected = popup.getByRole('option', { selected: true }).locator('.address');
        await search.fill(action);
        await expect(selected).toHaveText(home);
        await search.pressSequentially(action === 'ama' ? ' ord' : ' his');
        await expect(selected).toHaveText(
          home + (action === 'ama' ? 'gp/your-account/order-history' : '#history-tab'),
        );
        await search.fill(action);
        await expect(selected).toHaveText(home);
        await search.dispatchEvent('keydown', { key: 'Enter' });
        await closed;
        await expect(page).toHaveURL(home);
      }
    }
  } finally {
    await context.close();
  }
});
