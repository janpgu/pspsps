import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

function p95(samples: number[]) {
  return samples.sort((a, b) => a - b)[Math.ceil(samples.length * 0.95) - 1]!;
}

const context = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  headless: true,
  args: ['--enable-unsafe-extension-debugging'],
  ignoreDefaultArgs: ['--disable-extensions'],
});
try {
  const page = context.pages()[0]!;
  await context.route(/^https?:/, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Repository</title>' }),
  );
  const cdp = await context.browser()!.newBrowserCDPSession();
  const { id } = await cdp.send('Extensions.loadUnpacked', { path: resolve('dist') });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  await page.goto('https://github.com/example/project');
  const helper = await context.newPage();
  const origin = 'chrome-extension://' + id;
  await helper.goto(origin + '/index.html');
  await helper.getByRole('combobox').waitFor();
  await page.bringToFront();
  const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
  await cdp.send('Extensions.triggerAction', {
    id,
    targetId: targetInfos.find((t) => t.url === page.url())!.targetId,
  });
  await helper.waitForFunction(() =>
    chrome.extension.getViews({ type: 'popup' })[0]?.document.querySelector('[role=combobox]'),
  );
  await helper.evaluate(() => chrome.extension.getViews({ type: 'popup' })[0]!.close());
  await page.bringToFront();
  await page.mouse.click(10, 10);
  await page.addInitScript(() => {
    document.addEventListener('focusin', (event) => {
      if (!(event.target instanceof HTMLInputElement)) return;
      if (!performance.getEntriesByName('input-ready').length) performance.mark('input-ready');
      if (event.target.role === 'combobox') performance.mark('results-ready');
    });
  });
  const focus: number[] = [];
  const ready: number[] = [];
  const input: number[] = [];
  await worker.evaluate(async () => {
    await chrome.storage.local.clear();
    await chrome.storage.local.set(
      Object.fromEntries(
        Array.from({ length: 1000 }, (_, i) => [
          'shortcut:' + i,
          { kind: 'link', name: 'Alpha ' + i, id: String(i), url: 'https://example.com/' + i },
        ]),
      ),
    );
  });
  for (let run = 0; run < 11; run++) {
    const navigation =
      page.frames().find((f) => f.url().startsWith(origin)) ??
      page.waitForEvent('framenavigated', (f) => f.url().startsWith(origin));
    const start = await worker.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ currentWindow: true, active: true });
      const event = chrome.commands.onCommand as typeof chrome.commands.onCommand & {
        dispatch(command: string, tab?: chrome.tabs.Tab): void;
      };
      const time = performance.timeOrigin + performance.now();
      event.dispatch('open-jump', tab);
      return time;
    });
    const frame = await navigation;
    await frame.waitForFunction(() => document.activeElement?.role === 'combobox');
    const timings = await frame.evaluate(async () => {
      const field = document.querySelector<HTMLInputElement>('[role=combobox]')!;
      const samples: number[] = [];
      await document.fonts.ready;
      for (const query of ['a', 'al', 'alp', 'alpha 9', 'yt', 'ci']) {
        await new Promise(requestAnimationFrame);
        const start = performance.now();
        field.value = query;
        field.dispatchEvent(new Event('input', { bubbles: true }));
        await Promise.resolve();
        await Promise.resolve();
        void document.body.offsetHeight;
        samples.push(performance.now() - start);
        if (
          query === 'alp' &&
          document.querySelector('[role=option]')?.getAttribute('aria-setsize') !== '1000'
        )
          throw new Error('Expected all 1,000 private matches.');
      }
      const when = (name: string) =>
        performance.timeOrigin + performance.getEntriesByName(name)[0]!.startTime;
      return { focus: when('input-ready'), ready: when('results-ready'), samples };
    });
    if (run === 0) {
      console.log(
        'First frame with an active worker, ' + (timings.ready - start).toFixed(1) + ' ms',
      );
    } else {
      focus.push(timings.focus - start);
      ready.push(timings.ready - start);
      input.push(...timings.samples);
    }
    await frame.evaluate(() => performance.clearMarks());
    await frame.evaluate(() =>
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })),
    );
    await frame.waitForFunction(() => !document.querySelector('#app')?.childElementCount);
    await page.waitForFunction(() => document.hasFocus());
  }
  for (const [label, samples, goal] of [
    ['Command to input focus', focus, 100],
    ['Command to populated palette', ready, 100],
    ['Input to layout', input, 16],
  ] as const) {
    const elapsed = p95(samples);
    console.log(label + ' p95 ' + elapsed.toFixed(1) + ' ms (target <' + goal + ' ms)');
    if (elapsed >= goal && process.env.GITHUB_ACTIONS)
      console.log('::warning::' + label + ' exceeded its target');
  }
} finally {
  await context.close();
}
