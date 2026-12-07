// Setelah deploy baru, tab yang masih terbuka memegang index.html lama → meminta berkas ber-hash lama yang sudah tidak ada.
// Solusi: muat ulang halaman SEKALI (mengambil index.html + hash terbaru). Penjaga mencegah loop bila masalahnya lain
// (mis. sesi habis → aset dialihkan ke /signin).
const KEY = 'rb-chunk-reload-at';
const WINDOW_MS = 30_000;

export function isChunkError(err: unknown): boolean {
  const msg = String((err as { message?: string } | null)?.message ?? err ?? '');
  return /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(msg);
}

/** true bila reload dijalankan; false bila baru saja reload (hindari loop). */
export function reloadOnce(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0);
    if (Date.now() - last < WINDOW_MS) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* sessionStorage tak tersedia: tetap coba sekali */
  }
  location.reload();
  return true;
}

export function installChunkReload() {
  // Vite memicu event ini saat import dinamis / preload gagal.
  window.addEventListener('vite:preloadError', (e) => {
    e.preventDefault();
    reloadOnce();
  });
}
