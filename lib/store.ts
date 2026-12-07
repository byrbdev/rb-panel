import { gas } from "./gas";
import { admin } from "./supabase";
import { HttpError } from "./auth";

// Semua data ada di Supabase. Spreadsheet (Apps Script) hanya dipanggil lewat `licenseCall`/`pingTool`:
//   - saat penjualan disetujui (tambah kode akses),
//   - saat admin mengubah kode akses (perpanjang, nonaktif, reset HWID, edit, hapus) — wajib, spreadsheet dulu,
//   - saat "Sinkron" (baca HWID/kode dari spreadsheet).

type Row = Record<string, unknown>;

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null; count?: number | null }>;

/** PostgREST membatasi 1000 baris per request: ambil halaman pertama (+ total), sisanya PARALEL. */
async function fetchAll<T>(build: (from: number, to: number, first: boolean) => Page<T>): Promise<T[]> {
  const first = await build(0, 999, true);
  if (first.error) throw new Error(first.error.message);
  const rows = first.data ?? [];
  const total = first.count ?? rows.length;
  if (rows.length < 1000 || total <= 1000) return rows;
  const starts: number[] = [];
  for (let from = 1000; from < total; from += 1000) starts.push(from);
  const rest = await Promise.all(starts.map((from) => build(from, from + 999, false)));
  for (const r of rest) {
    if (r.error) throw new Error(r.error.message);
    rows.push(...(r.data ?? []));
  }
  return rows;
}

// ── Tools ───────────────────────────────────────────────────────────────────
export interface PublicTool {
  id: string;
  nama: string;
  harga: number;
  sheet_name: string;
  connected: boolean;
  script_hint: string;
  sheet_hint: string;
  has_token: boolean;
}
export interface Tool extends PublicTool {
  script_url: string;
  token: string;
  sheet_id: string;
}

const TOOL_COLS = "id,nama,harga,sheet_name,connected,script_hint,sheet_hint,has_token";
const toPublicTool = (r: Row): PublicTool => ({
  id: String(r.id),
  nama: String(r.nama),
  harga: Number(r.harga) || 0,
  sheet_name: String(r.sheet_name || "Sheet1"),
  connected: !!r.connected,
  script_hint: String(r.script_hint ?? ""),
  sheet_hint: String(r.sheet_hint ?? ""),
  has_token: !!r.has_token,
});

export async function getTools(): Promise<PublicTool[]> {
  const { data, error } = await admin().from("tools").select(TOOL_COLS).order("created_at");
  if (error) throw new Error(error.message);
  return (data ?? []).map(toPublicTool);
}

export async function getTool(id: string): Promise<PublicTool | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await admin().from("tools").select(TOOL_COLS).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toPublicTool(data) : null;
}

/** Tool + rahasia koneksi (URL script, token). HANYA untuk dipakai server. */
export async function getToolFull(id: string): Promise<Tool | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  // Dua query berjalan bersamaan (bukan berurutan).
  const [t, sec] = await Promise.all([getTool(id), admin().from("tool_secrets").select("script_url,token,sheet_id").eq("tool_id", id).maybeSingle()]);
  if (!t) return null;
  if (sec.error) throw new Error(sec.error.message);
  const data = sec.data;
  return { ...t, script_url: String(data?.script_url ?? ""), token: String(data?.token ?? ""), sheet_id: String(data?.sheet_id ?? "") };
}

export async function createTool(nama: string, harga: number): Promise<PublicTool> {
  const { data, error } = await admin().from("tools").insert({ nama, harga }).select(TOOL_COLS).single();
  if (error) {
    if (error.code === "23505") throw new HttpError("Nama tool sudah ada");
    throw new Error(error.message);
  }
  return toPublicTool(data);
}

const tail = (s: string) => (s ? `…${s.slice(-6)}` : "");

export async function updateTool(
  id: string,
  patch: { nama?: string; harga?: number; sheet_name?: string; script_url?: string; token?: string; sheet_id?: string; disconnect?: boolean }
): Promise<PublicTool> {
  const cur = await getToolFull(id);
  if (!cur) throw new HttpError("Tool tidak ditemukan", 404);

  const secrets = { script_url: cur.script_url, token: cur.token, sheet_id: cur.sheet_id };
  if (patch.disconnect) Object.assign(secrets, { script_url: "", token: "", sheet_id: "" });
  if (patch.script_url !== undefined) secrets.script_url = patch.script_url;
  if (patch.token !== undefined) secrets.token = patch.token;
  if (patch.sheet_id !== undefined) secrets.sheet_id = patch.sheet_id;

  const row: Row = {
    connected: !!secrets.script_url,
    script_hint: tail(secrets.script_url),
    sheet_hint: tail(secrets.sheet_id),
    has_token: !!secrets.token,
  };
  if (patch.nama !== undefined) row.nama = patch.nama;
  if (patch.harga !== undefined) row.harga = patch.harga;
  if (patch.sheet_name !== undefined) row.sheet_name = patch.sheet_name;

  const sec = await admin().from("tool_secrets").upsert({ tool_id: id, ...secrets });
  if (sec.error) throw new Error(sec.error.message);
  const { data, error } = await admin().from("tools").update(row).eq("id", id).select(TOOL_COLS).single();
  if (error) {
    if (error.code === "23505") throw new HttpError("Nama tool sudah ada");
    throw new Error(error.message);
  }
  return toPublicTool(data);
}

export async function deleteTool(id: string) {
  const { count } = await admin().from("licenses").select("id", { count: "exact", head: true }).eq("tool_id", id);
  if (count) throw new HttpError(`Tool masih punya ${count} kode akses. Hapus/pindahkan kodenya dulu supaya data tidak hilang.`);
  const { error } = await admin().from("tools").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

// ── Licenses (kode akses) ───────────────────────────────────────────────────
export interface License {
  id: string;
  kode: string;
  username: string;
  mulai: string;
  expire: string;
  hwid: string;
  status: string;
  tipe: string;
  daftar: string;
  row: number;
  tool_id: string;
  tool_nama: string;
}

const LIC_COLS = "id,seq,tool_id,kode,username,mulai,expire,hwid,status,tipe,daftar";
export const toLicense = (r: Row, toolNama: string): License => ({
  id: String(r.id),
  kode: String(r.kode),
  username: String(r.username ?? ""),
  mulai: String(r.mulai ?? ""),
  expire: String(r.expire ?? ""),
  hwid: String(r.hwid || "-"),
  status: String(r.status || "AKTIF"),
  tipe: String(r.tipe || "REGULAR"),
  daftar: String(r.daftar ?? ""),
  row: Number(r.seq) || 0,
  tool_id: String(r.tool_id),
  tool_nama: toolNama,
});

/** Baris mentah (tanpa nama tool) — bisa dijalankan paralel dengan getTools(). */
export async function listLicenseRows(): Promise<Row[]> {
  return fetchAll<Row>((a, b, first) => admin().from("licenses").select(LIC_COLS, first ? { count: "exact" } : undefined).order("seq").range(a, b));
}

export function mapLicenses(rows: Row[], tools: PublicTool[]): License[] {
  const names = new Map(tools.map((t) => [t.id, t.nama]));
  return rows.map((r) => toLicense(r, names.get(String(r.tool_id)) ?? ""));
}

export async function getLicense(toolId: string, kode: string): Promise<Row | null> {
  const { data, error } = await admin().from("licenses").select(LIC_COLS).eq("tool_id", toolId).eq("kode", kode).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function patchLicense(toolId: string, kode: string, patch: Row): Promise<Row | null> {
  const { data, error } = await admin().from("licenses").update(patch).eq("tool_id", toolId).eq("kode", kode).select(LIC_COLS).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function removeLicense(toolId: string, kode: string) {
  const { error } = await admin().from("licenses").delete().eq("tool_id", toolId).eq("kode", kode);
  if (error) throw new Error(error.message);
}

// ── Spreadsheet tool (Apps Script) ──────────────────────────────────────────
export function assertConnected(t: Tool) {
  if (!t.script_url) throw new HttpError(`Tool "${t.nama}" belum dihubungkan ke spreadsheet (Setting → Koneksi)`);
}

export async function licenseCall(t: Tool, params: Record<string, string | number | undefined>) {
  assertConnected(t);
  return gas(t.script_url, t.token, { ...params, sheet: t.sheet_name });
}

export async function sheetList(t: Tool) {
  assertConnected(t);
  const r = await gas<{ rows: Array<Record<string, string>> }>(t.script_url, t.token, { action: "list", sheet: t.sheet_name });
  return r.rows;
}

export async function pingTool(url: string, token: string, sheet: string) {
  return gas<{ spreadsheet: string; sheet: string; sheet_found: boolean; rows: number }>(url, token, { action: "ping", sheet });
}

// ── Sales ───────────────────────────────────────────────────────────────────
export interface Sale {
  id: string;
  tanggal: string;
  username: string;
  tool_id: string;
  tool_nama: string;
  jumlah_pc: number;
  tipe: "REGULAR" | "FREE";
  total: number;
  kode: string[];
  expire: string;
  dibuat: string;
}

export const toSale = (r: Row): Sale => ({
  id: String(r.id),
  tanggal: String(r.tanggal ?? ""),
  username: String(r.username ?? ""),
  tool_id: String(r.tool_id ?? ""),
  tool_nama: String(r.tool_nama ?? ""),
  jumlah_pc: Number(r.jumlah_pc) || 1,
  tipe: String(r.tipe).toUpperCase() === "FREE" ? "FREE" : "REGULAR",
  total: Number(r.total) || 0,
  kode: Array.isArray(r.kode) ? (r.kode as string[]) : [],
  expire: String(r.expire ?? ""),
  dibuat: String(r.created_at ?? ""),
});

export async function getSales(): Promise<Sale[]> {
  const rows = await fetchAll<Row>((a, b, first) => admin().from("sales").select("*", first ? { count: "exact" } : undefined).order("created_at", { ascending: false }).range(a, b));
  return rows.map(toSale);
}

export async function getSaleByRequest(requestId: string): Promise<Sale | null> {
  const { data, error } = await admin().from("sales").select("*").eq("request_id", requestId).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toSale(data) : null;
}

/** Sale + semua license dalam satu transaksi database (fungsi SQL approve_sale). */
export async function approveSale(a: {
  request_id: string; tanggal: string; username: string; tool_id: string; tool_nama: string;
  jumlah_pc: number; tipe: string; total: number; kode: string[]; expire: string;
}): Promise<Sale> {
  const { data, error } = await admin().rpc("approve_sale", {
    p_request_id: a.request_id, p_tanggal: a.tanggal, p_username: a.username, p_tool_id: a.tool_id, p_tool_nama: a.tool_nama,
    p_jumlah_pc: a.jumlah_pc, p_tipe: a.tipe, p_total: a.total, p_kode: a.kode, p_expire: a.expire,
  });
  if (error) throw new Error(error.message);
  return toSale(data as Row);
}

export async function deleteSale(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError("Data tidak ditemukan", 404);
  const { error } = await admin().from("sales").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

// ── Settings ────────────────────────────────────────────────────────────────
export interface Settings {
  prefix: string;
  durasi: number;
}
const DEFAULTS: Settings = { prefix: "RB-", durasi: 30 };

export async function getSettings(): Promise<Settings> {
  const { data, error } = await admin().from("settings").select("key,value");
  if (error) throw new Error(error.message);
  const m = new Map((data ?? []).map((r) => [String(r.key), String(r.value ?? "")]));
  const durasi = Number(m.get("durasi"));
  return { prefix: m.get("prefix") || DEFAULTS.prefix, durasi: Number.isInteger(durasi) && durasi > 0 ? durasi : DEFAULTS.durasi };
}

export async function saveSettings(s: Settings) {
  const { error } = await admin().from("settings").upsert(Object.entries(s).map(([key, value]) => ({ key, value: String(value) })));
  if (error) throw new Error(error.message);
}
