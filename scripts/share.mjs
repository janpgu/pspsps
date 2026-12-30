import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

// Compose the share card from the built site's fonts, vectors and live example.
const browser = await chromium.launch({ channel: 'chromium' });
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    reducedMotion: 'reduce',
  });
  const base = 'https://example.org/pspsps/';
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (!url.startsWith(base)) return route.abort();
    return route.fulfill({ path: resolve('site/dist', url.slice(base.length) || 'index.html') });
  });
  await page.goto(base);
  await page.locator('.result:enabled').waitFor();
  await page.addStyleTag({
    content: `
    #app { --stage: 1120px; }
    .hero nav, .hero .intro, .hero .examples, .hero .install, .hero .benefits { display: none; }
    header .frame { max-width: none; }
    .hero { justify-content: flex-start; padding-top: 40px; }
    .hero h1 { font-size: 154px; margin: 0 auto; }
    .hero .motto { font-size: 53px; margin-top: 29px; }
    .hero .palette { width: 526px; margin-top: 44px; }
    .hero .palette label { font-size: 25px; }
    .hero .palette .result { font-size: 22px; }
  `,
  });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: 'site/dist/share.png', animations: 'disabled' });
} finally {
  await browser.close();
}
