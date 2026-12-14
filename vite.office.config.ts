import { readFile } from 'node:fs/promises';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Keep this entry separate from the presentation, its assets and its fixtures.
const shared = [
  'fonts/alexandria-variable.woff2', 'fonts/LICENSE-Alexandria.txt',
  'brand/compact-en-primary.svg', 'brand/compact-en-reversed.svg',
  'brand/compact-ar-primary.svg', 'brand/compact-ar-reversed.svg',
];
export default defineConfig(({mode})=>({
  plugins: [
    react(),
    {
      name: 'jiwar-hotel-assets',
      async generateBundle() {
        for (const fileName of shared) {
          this.emitFile({ type:'asset', fileName, source:await readFile('public/'+fileName) });
        }
      },
    },
  ],
  build: {
    copyPublicDir:false,
    outDir:mode==='guest'?'build/guest':'build/office',
    rollupOptions:{input:mode==='guest'?'apps/guest-web/index.html':'apps/hotel-web/index.html'},
  },
}));
