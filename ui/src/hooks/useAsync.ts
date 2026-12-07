import { useCallback, useEffect, useRef, useState } from 'react';

/** Muat data async + status loading/error + reload manual. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const alive = useRef(true);

  const reload = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const d = await fnRef.current();
      if (alive.current) setData(d);
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : 'Gagal memuat');
    } finally {
      if (alive.current) setLoading(false);
    }
  }, []);

  /** Muat ulang diam-diam (dipakai Realtime): tidak menyalakan loading dan tidak menimpa data lama bila gagal. */
  const refresh = useCallback(async () => {
    try {
      const d = await fnRef.current();
      if (alive.current) {
        setData(d);
        setError('');
      }
    } catch {
      // biarkan data terakhir tetap tampil
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    void reload();
    return () => {
      alive.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, error, loading, reload, refresh, setData };
}
