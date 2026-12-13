import { defineConfig } from 'vite';
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const pagesOutput = resolve('..', 'docs');

const copyApplicationAssets = () => ({
  name: 'copy-sjec-assets',
  closeBundle() {
    for (const directory of ['vendor', 'data', 'js']) {
      const source = resolve(directory);
      if (existsSync(source)) {
        mkdirSync(pagesOutput, { recursive: true });
        cpSync(source, resolve(pagesOutput, directory), { recursive: true });
      }
    }
  }
});

export default defineConfig({
  base: './',
  root: '.',
  publicDir: false,
  build: {
    outDir: '../docs',
    emptyOutDir: true
  },
  plugins: [copyApplicationAssets()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: false
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: false
  }
});
