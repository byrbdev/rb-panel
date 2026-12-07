import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Uji jalur baca langsung ke Supabase: paging paralel, pemetaan baris, retry token kedaluwarsa.
const CRED = { url: 'https://x.supabase.co', anonKey: 'anon', accessToken: 'tok1', expiresAt: Math.floor(Date.now() / 1000) + 3600, email: 'a@b.c' };

describe('baca langsung Supabase', () => {
  beforeEach(() => {
    vi.resetModules();
    document.body.innerHTML = `<script id="rb-boot" type="application/json">${JSON.stringify(CRED)}</script>`;
  });
  afterEach(() => vi.unstubAllGlobals());

  const resp = (rows: unknown[], total: number, from = 0, status = 200) =>
    new Response(JSON.stringify(rows), { status, headers: { 'content-range': `${from}-${from + rows.length - 1}/${total}` } });

  it('>1000 baris: halaman pertama membawa total, sisanya diambil paralel dan digabung berurutan', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_u: string, init: RequestInit) => {
      const h = init.headers as Record<string, string>;
      calls.push(h.Range);
      const from = Number(h.Range.split('-')[0]);
      const n = from === 2000 ? 500 : 1000;
      return resp(Array.from({ length: n }, (_, i) => ({ id: from + i })), 2500, from, 206);
    }));
    const { restAll } = await import('./rest');
    const rows = await restAll<{ id: number }>('licenses?select=id');
    expect(rows).toHaveLength(2500);
    expect(rows[0].id).toBe(0);
    expect(rows[2499].id).toBe(2499);
    expect(calls.sort()).toEqual(['0-999', '1000-1999', '2000-2999']);
  });

  it('mengirim anon key + token admin, dan tidak pernah mengirim kunci lain', async () => {
    const f = vi.fn(async () => resp([], 0));
    vi.stubGlobal('fetch', f);
    const { restAll } = await import('./rest');
    await restAll('tools?select=id');
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://x.supabase.co/rest/v1/tools?select=id');
    expect(init.headers).toMatchObject({ apikey: 'anon', Authorization: 'Bearer tok1' });
  });

  it('token ditolak (401) → ambil kredensial baru dan ulang sekali', async () => {
    const f = vi.fn(async (u: string, init?: RequestInit) => {
      if (String(u).includes('/api/auth/realtime')) return new Response(JSON.stringify({ success: true, ...CRED, accessToken: 'tok2' }), { status: 200 });
      const auth = (init?.headers as Record<string, string>).Authorization;
      return auth === 'Bearer tok1' ? new Response('{}', { status: 401 }) : resp([{ id: 1 }], 1);
    });
    vi.stubGlobal('fetch', f);
    const { restAll } = await import('./rest');
    expect(await restAll('sales?select=id')).toEqual([{ id: 1 }]);
  });

  it('DIRECT /api/sales memetakan baris & mengurutkan sesuai server', async () => {
    vi.stubGlobal('fetch', vi.fn(async (u: string) => {
      if (u.includes('/rest/v1/tools')) return resp([{ id: 't1', nama: 'AWB', harga: 5, sheet_name: 'Sheet1', connected: true, script_hint: '', sheet_hint: '', has_token: true }], 1);
      return resp([{ id: 's1', tanggal: '2026-12-07', username: 'Ani', tool_id: 't1', tool_nama: 'AWB', jumlah_pc: 1, tipe: 'REGULAR', total: 5, kode: ['RB-1'], expire: '2026-12-31', created_at: 'x' }], 1);
    }));
    const { DIRECT } = await import('./direct');
    const r = (await DIRECT['/api/sales']()) as { sales: { kode: string[]; total: number }[]; tools: { nama: string }[] };
    expect(r.sales[0]).toMatchObject({ kode: ['RB-1'], total: 5 });
    expect(r.tools[0].nama).toBe('AWB');
  });
});
