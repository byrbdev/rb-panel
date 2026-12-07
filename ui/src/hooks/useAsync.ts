import { useCallback, useEffect, useRef, useState } from 'react';
import { ageMs, load, peek, setCache, subscribeKey } from 'src/lib/cache';

type Updater<T> = T | null | ((cur: T | null) => T | null);

/**
 * Muat data async + loading/error + reload manual.
 * Dengan `key`: data di-cache bersama (stale-while-revalidate) — membuka halaman lagi langsung tampil tanpa skeleton,
 * dan perubahan dari Realtime / aksi optimistis di halaman lain ikut tampil.
 */
export function useAsync<T>(fn: () => Promise<T>, key?: string) {
  const cached = key ? peek<T>(key) : undefined;
  const [data, setDataState] = useState<T | null>(cached ?? null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(cached === undefined);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const alive = useRef(true);

  const run = useCallback(
    (): Promise<T> => (key ? load(key, () => fnRef.current()) : fnRef.current()),
    [key]
  );

  /** Muat ulang dengan indikator loading. */
  const reload = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const d = await run();
      if (alive.current) setDataState(d);
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : 'Gagal memuat');
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [run]);

  /** Muat ulang diam-diam: tanpa loading, data lama tetap tampil bila gagal. */
  const refresh = useCallback(async () => {
    try {
      const d = await run();
      if (alive.current) {
        setDataState(d);
        setError('');
      }
    } catch {
      /* data terakhir tetap tampil */
    }
  }, [run]);

  const setData = useCallback(
    (u: Updater<T>) => {
      if (key) setCache<T>(key, (cur) => (typeof u === 'function' ? (u as (c: T | null) => T | null)(cur ?? null) : u) ?? undefined);
      else setDataState((cur) => (typeof u === 'function' ? (u as (c: T | null) => T | null)(cur) : u));
    },
    [key]
  );

  // Ikuti perubahan cache (Realtime, aksi optimistis, halaman lain).
  useEffect(() => {
    if (!key) return;
    return subscribeKey(key, () => {
      const v = peek<T>(key);
      if (v !== undefined && alive.current) setDataState(v);
    });
  }, [key]);

  useEffect(() => {
    alive.current = true;
    if (key && peek(key) !== undefined) {
      // Sudah ada data: tampilkan, lalu segarkan diam-diam bila lebih tua dari 5 detik.
      setLoading(false);
      if (ageMs(key) > 5000) void refresh();
    } else {
      void reload();
    }
    return () => {
      alive.current = false;
    };
  }, [key, reload, refresh]);

  return { data, error, loading, reload, refresh, setData };
}
