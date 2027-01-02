import { readFileSync } from 'node:fs';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';
import { compileCatalog } from './scripts/registry.ts';
import { releaseVersion } from './scripts/release-version.ts';
import pkg from './package.json' with { type: 'json' };
const { name, version, description } = pkg;

const label = releaseVersion(version, process.env.RC_NUMBER);

export default defineConfig({
  plugins: [
    svelte({ configFile: false }),
    {
      name: 'pspsps-extension',
      apply: 'build',
      buildStart() {
        this.addWatchFile('registry');
        this.emitFile({ type: 'asset', fileName: 'LICENSE', source: readFileSync('LICENSE') });
        const icons = {
          16: 'icons/16.png',
          20: 'icons/20.png',
          24: 'icons/24.png',
          32: 'icons/32.png',
          48: 'icons/48.png',
          128: 'icons/128.png',
        };
        const manifest: chrome.runtime.ManifestV3 = {
          manifest_version: 3,
          name,
          version,
          version_name: label === version ? undefined : label,
          description,
          icons,
          minimum_chrome_version: '110',
          permissions: ['activeTab', 'storage', 'scripting', 'unlimitedStorage'],
          background: { service_worker: 'background.js', type: 'module' },
          web_accessible_resources: [
            { resources: ['index.html'], matches: ['http://*/*', 'https://*/*'] },
          ],
          action: { default_popup: 'index.html', default_title: name, default_icon: icons },
          commands: {
            // Keep the command ID stable so Chrome retains custom bindings on update.
            'open-jump': {
              description: 'Open pspsps in the center of the page',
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
    license: { fileName: 'THIRD-PARTY-NOTICES.md' },
    rolldownOptions: {
      input: { popup: 'index.html', explore: 'explore.html', background: 'src/background.ts' },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js',
      },
    },
  },
});
