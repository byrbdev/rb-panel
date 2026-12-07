// Status koneksi Realtime (kecil & terpisah dari supabase-js agar tidak ikut memberatkan muat awal).
export type LiveStatus = 'connecting' | 'live' | 'offline';
let status: LiveStatus = 'connecting';
const subs = new Set<() => void>();

export const getLive = () => status;
export function setLive(s: LiveStatus) {
  if (s === status) return;
  status = s;
  subs.forEach((f) => f());
}
export function subscribeLive(cb: () => void) {
  subs.add(cb);
  return () => {
    subs.delete(cb);
  };
}
