import { defineConfig } from "vite";
import { resolve } from "node:path";

// Halaman login (publik) → public/signin. Dibuild TERPISAH dari panel supaya pengunjung luar tidak
// pernah menerima kode panel.
export default defineConfig({
  root: __dirname,
  base: "/signin/",
  build: { outDir: resolve(__dirname, "../public/signin"), emptyOutDir: true, sourcemap: false, assetsInlineLimit: 0 },
});
