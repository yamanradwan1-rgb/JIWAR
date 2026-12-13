import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    host: '127.0.0.1',
    // Workers can write image binaries concurrently on Windows; avoid native
    // watchers on those files while still serving them normally.
    watch: { ignored: ['**/public/images/**', '**/docs/**'] },
  },
  preview: { host: '127.0.0.1' },
});
