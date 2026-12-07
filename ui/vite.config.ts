import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// UI panel di-build ke /private-ui (BUKAN /public) dan hanya disajikan oleh route /app untuk admin yang login.
export default defineConfig({
  root: __dirname,
  base: '/app/',
  // Ikon (favicon.svg, favicon.ico, apple-touch-icon.png) dilayani Next dari /public. Tanpa ini Vite menulis ulang href
  // jadi /app/favicon.svg yang dijawab 404 oleh route /app → favicon tidak muncul.
  publicDir: false,
  resolve: { alias: { src: resolve(__dirname, 'src') } },
  plugins: [react()],
  build: {
    outDir: resolve(__dirname, '../private-ui'),
    sourcemap: false,
    emptyOutDir: true,
    chunkSizeWarningLimit: 900,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: [resolve(__dirname, 'src/test/setup.tsx')],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
  },
});
