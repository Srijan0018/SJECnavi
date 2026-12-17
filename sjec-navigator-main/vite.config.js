import { defineConfig } from 'vite';
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import basicSsl from '@vitejs/plugin-basic-ssl';

const pagesOutput = process.env.VERCEL === '1' ? resolve('dist') : resolve('..', 'docs');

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

// `npm run dev:phone` (mode "phone"): HTTPS with a self-signed certificate, reachable from other devices on the
// same Wi-Fi. Phones only allow the camera, compass and WebXR AR on https pages.
export default defineConfig(({ mode }) => ({
  base: './',
  root: '.',
  publicDir: false,
  build: {
    outDir: pagesOutput,
    emptyOutDir: true
  },
  plugins: [copyApplicationAssets(), ...(mode === 'phone' ? [basicSsl({ name: 'sjecnavi-dev' })] : [])],
  server: {
    host: mode === 'phone' ? '0.0.0.0' : '127.0.0.1',
    port: 5173,
    strictPort: false
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    strictPort: false
  }
}));
