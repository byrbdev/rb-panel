// Pembacaan data LANGSUNG browser → Supabase (RLS: hanya SELECT, hanya admin). Menghindari fungsi server (cold start,
// verifikasi, dua lompatan jaringan). Bentuk hasil sama persis dengan endpoint /api/* — bila gagal, api.ts jatuh ke endpoint server.
import { restAll } from 'src/lib/rest';
import { bootEmail } from 'src/lib/creds';
import { toLicense, toSale } from 'src/lib/patch';
import type { SalesResponse, Tool, UsersResponse } from 'src/lib/types';

type Row = Record<string, unknown>;
const TOOLS = 'tools?select=id,nama,harga,sheet_name,connected,script_hint,sheet_hint,has_token&order=created_at';
const LICENSES = 'licenses?select=id,seq,tool_id,kode,username,mulai,expire,hwid,status,tipe,daftar&order=seq';
const SALES = 'sales?select=id,tanggal,username,tool_id,tool_nama,jumlah_pc,tipe,total,kode,expire,created_at&order=created_at.desc';

const tools = async (): Promise<Tool[]> =>
  (await restAll<Row>(TOOLS)).map((r) => ({
    id: String(r.id),
    nama: String(r.nama),
    harga: Number(r.harga) || 0,
    sheet_name: String(r.sheet_name || 'Sheet1'),
    connected: !!r.connected,
    script_hint: String(r.script_hint ?? ''),
    sheet_hint: String(r.sheet_hint ?? ''),
    has_token: !!r.has_token,
  }));

export const DIRECT: Record<string, () => Promise<unknown>> = {
  '/api/users': async (): Promise<UsersResponse> => {
    const [t, rows] = await Promise.all([tools(), restAll<Row>(LICENSES)]);
    return { tools: t, users: rows.map((r) => toLicense(r, t)), errors: [], notConnected: t.filter((x) => !x.connected).map((x) => ({ tool_id: x.id, nama: x.nama })) };
  },
  '/api/sales': async (): Promise<SalesResponse> => {
    const [t, rows] = await Promise.all([tools(), restAll<Row>(SALES)]);
    return { sales: rows.map(toSale), tools: t };
  },
  '/api/tools': async () => ({ tools: await tools() }),
  '/api/settings': async () => {
    const [t, rows] = await Promise.all([tools(), restAll<Row>('settings?select=key,value')]);
    const m = new Map(rows.map((r) => [String(r.key), String(r.value ?? '')]));
    const durasi = Number(m.get('durasi'));
    return { settings: { prefix: m.get('prefix') || 'RB-', durasi: Number.isInteger(durasi) && durasi > 0 ? durasi : 30 }, tools: t, master: { configured: true } };
  },
  '/api/auth/me': async () => {
    const e = bootEmail();
    if (!e) throw new Error('tanpa boot');
    return { username: e };
  },
};
