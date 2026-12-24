import { readFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';
import { compileCatalog } from './scripts/registry.ts';
import pkg from './package.json' with { type: 'json' };
const { version, description } = pkg;

export default defineConfig({
  plugins: [
    svelte({ configFile: false }),
    {
      name: 'jump-extension',
      apply: 'build',
      buildStart() {
        this.addWatchFile('registry');
        this.emitFile({ type: 'asset', fileName: 'LICENSE', source: readFileSync('LICENSE') });
        this.addWatchFile('src/icon.svg');
        const icons: Record<number, string> = {};
        const svg = readFileSync('src/icon.svg');
        for (const width of [16, 32, 48, 128]) {
          const fileName = `icons/${width}.png`;
          icons[width] = fileName;
          const icon = new Resvg(svg, { fitTo: { mode: 'width', value: width } });
          this.emitFile({ type: 'asset', fileName, source: icon.render().asPng() });
        }
        const manifest: chrome.runtime.ManifestV3 = {
          manifest_version: 3,
          name: 'Jump',
          version,
          description,
          icons,
          minimum_chrome_version: '110',
          permissions: ['activeTab', 'storage', 'scripting'],
          background: { service_worker: 'background.js', type: 'module' },
          web_accessible_resources: [
            { resources: ['index.html'], matches: ['http://*/*', 'https://*/*'] },
          ],
          action: { default_popup: 'index.html', default_title: 'Jump' },
          commands: {
            'open-jump': {
              description: 'Open Jump in the center of the page',
              suggested_key: { default: 'Alt+J', mac: 'MacCtrl+J' },
            },
          },
        };
        this.emitFile({
          type: 'asset',
          fileName: 'manifest.json',
          source: JSON.stringify(manifest, null, 2),
        });
        this.emitFile({
          type: 'asset',
          fileName: 'catalog.json',
          source: JSON.stringify(compileCatalog()),
        });
      },
    },
  ],
  build: {
    target: 'chrome110',
    rolldownOptions: {
      input: { popup: 'index.html', background: 'src/background.ts' },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js',
      },
    },
  },
});
