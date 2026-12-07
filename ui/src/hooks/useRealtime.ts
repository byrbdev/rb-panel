import { useEffect, useRef } from 'react';
import { subscribeTables } from 'src/lib/realtime';

/**
 * Jalankan `onChange` (dengan jeda 400 ms supaya banyak event beruntun jadi satu muat ulang)
 * setiap ada perubahan di tabel Supabase. Di lingkungan tes tidak aktif.
 */
export function useRealtime(tables: string[], onChange: () => void) {
  const cb = useRef(onChange);
  cb.current = onChange;
  const key = tables.join(',');
  useEffect(() => {
    if (import.meta.env.MODE === 'test') return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const off = subscribeTables(key.split(','), () => {
      clearTimeout(t);
      t = setTimeout(() => cb.current(), 400);
    });
    return () => {
      clearTimeout(t);
      off();
    };
  }, [key]);
}
