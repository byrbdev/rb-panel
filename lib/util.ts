import { randomInt, randomUUID } from "node:crypto";

export const TZ = "Asia/Jakarta";

/** Tanggal ISO (YYYY-MM-DD) menurut WIB. */
export function todayWib(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function newId(prefix: string): string {
  return `${prefix}_${randomUUID().replace(/-/g, "").slice(0, 10)}`;
}

// Tanpa 0/O/1/I supaya mudah dibaca pelanggan.
const CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function chunk(n: number) {
  let s = "";
  for (let i = 0; i < n; i++) s += CHARSET[randomInt(CHARSET.length)];
  return s;
}

/** Contoh: RB-K7QX-M2TD */
export function generateCode(prefix: string): string {
  return `${prefix}${chunk(4)}-${chunk(4)}`;
}

export function cleanText(v: unknown, max: number): string {
  return String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
}

export function toInt(v: unknown): number | null {
  const n = typeof v === "number" ? v : Number(String(v ?? "").trim());
  return Number.isFinite(n) && Number.isInteger(n) ? n : null;
}
