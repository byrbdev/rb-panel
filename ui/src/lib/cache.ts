// Cache data di memori (stale-while-revalidate): pindah halaman langsung menampilkan data terakhir,
// sambil diam-diam memuat versi terbaru. Realtime & aksi pengguna menulis ke cache yang sama,
// jadi semua halaman yang memakai data itu ikut berubah seketika.
interface Entry {
  data?: unknown;
  at: number;
  fn?: () => Promise<unknown>;
  inflight?: Promise<unknown>;
}

const store = new Map<string, Entry>();
const subs = new Map<string, Set<() => void>>();

const entry = (key: string): Entry => {
  let e = store.get(key);
  if (!e) store.set(key, (e = { at: 0 }));
  return e;
};
const notify = (key: string) => subs.get(key)?.forEach((f) => f());

export const peek = <T>(key: string): T | undefined => store.get(key)?.data as T | undefined;
export const ageMs = (key: string) => Date.now() - (store.get(key)?.at ?? 0);

/** Tulis ke cache (nilai langsung atau fungsi pengubah). Semua pemakai key itu diberi tahu. */
export function setCache<T>(key: string, next: T | ((cur: T | undefined) => T | undefined)) {
  const e = entry(key);
  const val = typeof next === 'function' ? (next as (c: T | undefined) => T | undefined)(e.data as T | undefined) : next;
  if (val === undefined) return;
  e.data = val;
  e.at = Date.now();
  notify(key);
}

/** Muat dari jaringan. Panggilan bersamaan untuk key yang sama digabung jadi satu request. */
export function load<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const e = entry(key);
  e.fn = fn;
  if (e.inflight) return e.inflight as Promise<T>;
  const p = fn()
    .then((d) => {
      e.data = d;
      e.at = Date.now();
      notify(key);
      return d;
    })
    .finally(() => {
      if (e.inflight === p) e.inflight = undefined;
    });
  e.inflight = p;
  return p;
}

/** Muat ulang diam-diam semua key yang sedang dipakai (dipanggil saat tersambung ulang / tab kembali aktif). */
export function refetchAll() {
  for (const [key, e] of store) if (e.fn && e.data !== undefined) void load(key, e.fn).catch(() => undefined);
}

export function subscribeKey(key: string, cb: () => void) {
  if (!subs.has(key)) subs.set(key, new Set());
  subs.get(key)!.add(cb);
  return () => {
    subs.get(key)?.delete(cb);
  };
}

export const clearCache = () => store.clear();
