import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const browser = await chromium.launch({ channel: 'chromium' });
try {
  const page = await browser.newPage();
  for (const size of [16, 20, 24, 32, 48, 128]) {
    const source = size <= 24 ? 'icon-small' : 'icon';
    const svg = readFileSync(`artwork/${source}.svg`, 'utf8');
    // Supersample the curves so thin details stay smooth on the pixel grid.
    await page.setContent(`<style>svg {width: ${size * 4}px}</style>${svg}`);
    const png = await page.locator('svg').screenshot({ omitBackground: true });
    const output = await page.evaluate(
      async ({ data, size }) => {
        const image = new Image();
        image.src = 'data:image/png;base64,' + data;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = size;
        const context = canvas.getContext('2d');
        context.imageSmoothingQuality = 'high';
        context.drawImage(image, 0, 0, size, size);
        return canvas.toDataURL().split(',')[1];
      },
      { data: png.toString('base64'), size },
    );
    writeFileSync(`public/icons/${size}.png`, Buffer.from(output, 'base64'));
  }
} finally {
  await browser.close();
}
