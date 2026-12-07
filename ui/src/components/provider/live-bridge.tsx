import { useEffect } from 'react';
import { post } from 'src/lib/api';
import { refetchAll } from 'src/lib/cache';

// Prefetch kode halaman saat browser menganggur → pindah halaman instan.
const prefetchPages = () => {
  void import('src/pages/Sales');
  void import('src/pages/Users');
  void import('src/pages/Tools');
  void import('src/pages/Reports');
  void import('src/pages/Settings');
};

/**
 * Dipasang sekali di layout panel:
 *  1. menyalakan Realtime (dimuat belakangan agar tidak menunda tampilan pertama),
 *  2. memuat kode halaman lain saat idle,
 *  3. tiap ±60 dtk menyelaraskan spreadsheet → database (HWID dari pelanggan, edit manual di sheet). Hasilnya
 *     mengalir ke layar lewat Realtime; throttle global di server mencegah banjir bila banyak tab terbuka.
 */
export function LiveBridge() {
  useEffect(() => {
    if (import.meta.env.MODE === 'test') return;
    const w = window as Window & { requestIdleCallback?: (fn: () => void, o?: { timeout: number }) => number };
    const idle = (fn: () => void) => (w.requestIdleCallback ? w.requestIdleCallback(fn, { timeout: 3000 }) : window.setTimeout(fn, 1200));
    idle(() => {
      prefetchPages();
      // Hangatkan fungsi server untuk aksi tulis (cold start dibayar di belakang layar, bukan saat user menekan tombol).
      for (const u of ['/api/sales', '/api/users/action', '/api/sync']) void fetch(u, { method: 'OPTIONS', credentials: 'same-origin' }).catch(() => undefined);
      void import('src/lib/realtime').then((m) => m.startRealtime());
    });

    const sync = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const r = await post<{ report: { imported: number; updated: number }[]; skipped?: boolean }>('/api/sync?auto=1');
        if (!r.skipped && r.report.some((x) => x.imported || x.updated)) refetchAll(); // jaring pengaman bila Realtime lambat
      } catch {
        /* abaikan: akan dicoba lagi */
      }
    };
    const first = window.setTimeout(sync, 4000);
    const timer = window.setInterval(sync, 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);
  return null;
}
