// Realtime Supabase. Kredensial (URL, anon key, token sesi admin) TIDAK ada di bundle: diambil dari server setelah login
// lewat /api/auth/realtime, disimpan hanya di memori, dan diperbarui sebelum kedaluwarsa. Keamanan datanya ada di RLS Postgres.
//
// Perubahan diterapkan sebagai DELTA langsung ke cache (tanpa memuat ulang tabel). Bila Realtime putus, UI otomatis
// menyambung ulang dengan jeda bertahap dan, selama belum tersambung, memuat ulang data tiap 20 detik — jadi tidak pernah "beku".
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import { get } from 'src/lib/api';
import { peek, refetchAll, setCache } from 'src/lib/cache';
import { setLive } from 'src/lib/live';
import { applyLicenseChange, applySaleChange, type Change } from 'src/lib/patch';
import type { SalesResponse, UsersResponse } from 'src/lib/types';

interface Creds {
  url: string;
  anonKey: string;
  accessToken: string;
  expiresAt: number;
}

let client: SupabaseClient | null = null;
let channel: RealtimeChannel | null = null;
let started = false;
let renewTimer: ReturnType<typeof setTimeout> | undefined;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let refetchTimer: ReturnType<typeof setTimeout> | undefined;
let retries = 0;
let live = false;

const debouncedRefetchAll = () => {
  clearTimeout(refetchTimer);
  refetchTimer = setTimeout(refetchAll, 300);
};

function scheduleRenew(c: Creds) {
  clearTimeout(renewTimer);
  const ms = Math.max(30_000, c.expiresAt * 1000 - Date.now() - 5 * 60_000);
  renewTimer = setTimeout(async () => {
    try {
      const next = await get<Creds>('/api/auth/realtime');
      await client?.realtime.setAuth(next.accessToken);
      scheduleRenew(next);
    } catch {
      scheduleRenew({ ...c, expiresAt: Math.floor(Date.now() / 1000) + 600 });
    }
  }, ms);
}

function handle(table: 'licenses' | 'sales' | 'tools' | 'settings', p: { eventType: string; new: unknown; old: unknown }) {
  const ch: Change = { type: p.eventType as Change['type'], new: (p.new ?? {}) as Change['new'], old: (p.old ?? {}) as Change['old'] };
  try {
    if (table === 'licenses' && peek('/api/users')) return setCache<UsersResponse>('/api/users', (c) => applyLicenseChange(c, ch));
    if (table === 'sales' && peek('/api/sales')) return setCache<SalesResponse>('/api/sales', (c) => applySaleChange(c, ch));
    if (table === 'licenses' || table === 'sales') return;
  } catch {
    /* payload tak terduga → muat ulang penuh di bawah */
  }
  debouncedRefetchAll(); // tools / settings (jarang berubah) atau payload tak terduga
}

function drop() {
  if (channel && client) void client.removeChannel(channel);
  channel = null;
}

function scheduleRetry() {
  clearTimeout(retryTimer);
  const wait = Math.min(30_000, 2000 * 2 ** Math.min(retries++, 4));
  retryTimer = setTimeout(() => void connect(), wait);
}

async function connect() {
  drop();
  setLive('connecting');
  try {
    const c = await get<Creds>('/api/auth/realtime');
    if (!client) {
      client = createClient(c.url, c.anonKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        realtime: { params: { eventsPerSecond: 10 } },
      });
    }
    await client.realtime.setAuth(c.accessToken);
    scheduleRenew(c);

    const tables = ['licenses', 'sales', 'tools', 'settings'] as const;
    let ch = client.channel('rb-live');
    for (const t of tables) ch = ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, (p) => handle(t, p));
    channel = ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        retries = 0;
        live = true;
        setLive('live');
        debouncedRefetchAll(); // kejar perubahan yang terlewat selama putus
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        live = false;
        setLive('offline');
        scheduleRetry();
      }
    });
  } catch {
    live = false;
    setLive('offline');
    scheduleRetry();
  }
}

/** Mulai sekali per sesi halaman. */
export function startRealtime() {
  if (started) return;
  started = true;
  void connect();

  // Cadangan: selama Realtime belum tersambung, segarkan data tiap 20 detik (hanya saat tab terlihat).
  setInterval(() => {
    if (!live && document.visibilityState === 'visible') refetchAll();
  }, 20_000);
  // Kembali ke tab → segarkan.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') debouncedRefetchAll();
  });
}

export type { SupabaseClient };
