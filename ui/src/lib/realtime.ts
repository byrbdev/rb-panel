// Realtime Supabase. Kredensial (URL, anon key, token sesi admin) TIDAK ada di bundle: diambil dari server
// setelah login lewat /api/auth/realtime, hanya disimpan di memori (bukan localStorage), dan diperbarui sebelum kedaluwarsa.
// Keamanan datanya ada di RLS Postgres: token ini hanya bisa membaca bila user terdaftar di tabel `admins`.
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import { get } from 'src/lib/api';

interface Creds {
  url: string;
  anonKey: string;
  accessToken: string;
  expiresAt: number;
}

let client: SupabaseClient | null = null;
let starting: Promise<SupabaseClient | null> | null = null;
let renewTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Map<string, Set<() => void>>();
const channels = new Map<string, RealtimeChannel>();

async function fetchCreds(): Promise<Creds> {
  return get<Creds>('/api/auth/realtime');
}

function scheduleRenew(c: Creds) {
  clearTimeout(renewTimer);
  const ms = Math.max(30_000, c.expiresAt * 1000 - Date.now() - 5 * 60_000);
  renewTimer = setTimeout(async () => {
    try {
      const next = await fetchCreds();
      await client?.realtime.setAuth(next.accessToken);
      scheduleRenew(next);
    } catch {
      scheduleRenew({ ...c, expiresAt: Math.floor(Date.now() / 1000) + 600 });
    }
  }, ms);
}

async function boot(): Promise<SupabaseClient | null> {
  if (client) return client;
  starting ??= (async () => {
    try {
      const c = await fetchCreds();
      client = createClient(c.url, c.anonKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        realtime: { params: { eventsPerSecond: 5 } },
      });
      await client.realtime.setAuth(c.accessToken);
      scheduleRenew(c);
      return client;
    } catch {
      starting = null; // coba lagi pada pemakaian berikutnya
      return null;
    }
  })();
  return starting;
}

async function ensureChannel(table: string) {
  if (channels.has(table)) return;
  const sb = await boot();
  if (!sb || channels.has(table)) return;
  const ch = sb
    .channel(`rt-${table}`)
    .on('postgres_changes', { event: '*', schema: 'public', table }, () => listeners.get(table)?.forEach((fn) => fn()))
    .subscribe();
  channels.set(table, ch);
}

/** Panggil `fn` setiap ada perubahan pada salah satu tabel. Mengembalikan fungsi berhenti. */
export function subscribeTables(tables: string[], fn: () => void): () => void {
  for (const t of tables) {
    if (!listeners.has(t)) listeners.set(t, new Set());
    listeners.get(t)!.add(fn);
    void ensureChannel(t);
  }
  return () => {
    for (const t of tables) {
      const set = listeners.get(t);
      set?.delete(fn);
      if (set && set.size === 0) {
        listeners.delete(t);
        const ch = channels.get(t);
        if (ch) void client?.removeChannel(ch);
        channels.delete(t);
      }
    }
  };
}
