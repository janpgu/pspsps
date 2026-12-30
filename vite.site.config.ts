import { readFileSync } from 'node:fs';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';
import { compileCatalog } from './scripts/registry.ts';

export default defineConfig({
  root: 'site',
  base: './',
  define: { __CATALOG__: JSON.stringify(compileCatalog()) },
  plugins: [
    svelte({ configFile: false }),
    {
      name: 'site-licenses',
      apply: 'build',
      buildStart() {
        this.emitFile({
          type: 'asset',
          fileName: 'licenses/Nunito.txt',
          source: readFileSync('public/fonts/OFL.txt'),
        });
      },
    },
  ],
  build: { license: { fileName: 'licenses/dependencies.md' } },
});
