// Pembaca PostgREST Supabase yang ringan (tanpa supabase-js → tidak menambah ukuran muat awal).
import { getCreds } from 'src/lib/creds';

const PAGE = 1000; // batas baris per request PostgREST

async function once(path: string, range?: [number, number], count?: boolean, force = false) {
  const c = await getCreds(force);
  const headers: Record<string, string> = { apikey: c.anonKey, Authorization: `Bearer ${c.accessToken}`, Accept: 'application/json' };
  if (range) {
    headers['Range-Unit'] = 'items';
    headers['Range'] = `${range[0]}-${range[1]}`;
  }
  if (count) headers['Prefer'] = 'count=exact';
  return fetch(`${c.url}/rest/v1/${path}`, { headers, cache: 'no-store' });
}

async function page<T>(path: string, range: [number, number], count: boolean): Promise<{ rows: T[]; total: number }> {
  let res = await once(path, range, count);
  if (res.status === 401 || res.status === 403) res = await once(path, range, count, true); // token kedaluwarsa → ambil baru, ulang sekali
  if (!res.ok && res.status !== 206) throw new Error(`Supabase ${res.status}`);
  const rows = (await res.json()) as T[];
  const m = /\/(\d+)$/.exec(res.headers.get('content-range') ?? '');
  return { rows, total: m ? Number(m[1]) : rows.length };
}

/** Ambil semua baris: halaman pertama (+ total), sisanya PARALEL. */
export async function restAll<T>(path: string): Promise<T[]> {
  const first = await page<T>(path, [0, PAGE - 1], true);
  if (first.rows.length < PAGE || first.total <= PAGE) return first.rows;
  const starts: number[] = [];
  for (let from = PAGE; from < first.total; from += PAGE) starts.push(from);
  const rest = await Promise.all(starts.map((s) => page<T>(path, [s, s + PAGE - 1], false)));
  return first.rows.concat(...rest.map((r) => r.rows));
}
