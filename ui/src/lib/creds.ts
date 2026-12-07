// Kredensial BACA ke Supabase (URL, anon key, token sesi admin ±1 jam). Hanya di memori — tidak pernah ke localStorage.
// Sumber pertama: blok JSON yang disematkan server di HTML (tanpa request tambahan). Perpanjangan: /api/auth/realtime.
// Keamanan datanya ada di RLS Postgres: token ini hanya bisa SELECT, dan hanya bila user terdaftar di tabel `admins`.
export interface Creds {
  url: string;
  anonKey: string;
  accessToken: string;
  expiresAt: number; // detik epoch
  email?: string;
}

let creds: Creds | null = readBoot();
let refreshing: Promise<Creds> | null = null;
const listeners = new Set<(c: Creds) => void>();

function readBoot(): Creds | null {
  try {
    const el = document.getElementById('rb-boot');
    if (!el?.textContent) return null;
    const c = JSON.parse(el.textContent) as Creds;
    return c.url && c.anonKey && c.accessToken ? c : null;
  } catch {
    return null;
  }
}

export const bootEmail = () => creds?.email;
export const onCreds = (fn: (c: Creds) => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

async function fetchCreds(): Promise<Creds> {
  const res = await fetch('/api/auth/realtime', { credentials: 'same-origin', cache: 'no-store' });
  if (res.status === 401) {
    window.location.href = '/signin';
    throw new Error('Sesi berakhir');
  }
  const j = (await res.json()) as Creds & { success?: boolean };
  if (!res.ok || !j.accessToken) throw new Error('Gagal mengambil kredensial');
  return { url: j.url, anonKey: j.anonKey, accessToken: j.accessToken, expiresAt: j.expiresAt, email: creds?.email };
}

/** Kredensial yang masih berlaku (>60 dtk). `force` = ambil baru. Panggilan bersamaan digabung. */
export async function getCreds(force = false): Promise<Creds> {
  if (!force && creds && creds.expiresAt * 1000 - Date.now() > 60_000) return creds;
  refreshing ??= fetchCreds()
    .then((c) => {
      creds = c;
      listeners.forEach((f) => f(c));
      return c;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

// Perpanjang otomatis 5 menit sebelum kedaluwarsa (selama tab terbuka).
if (typeof window !== 'undefined' && import.meta.env.MODE !== 'test') {
  setInterval(() => {
    if (creds && creds.expiresAt * 1000 - Date.now() < 5 * 60_000) void getCreds(true).catch(() => undefined);
  }, 60_000);
}
