// Perhitungan murni (tanpa React) untuk Dashboard & Laporan — mudah diuji.
import { byNewest, daysLeft, isActive, isExpired, monthShort } from './format';
import type { License, Sale } from './types';

export type Range = '7d' | '30d' | '6m';
export const RANGE_LABEL: Record<Range, string> = { '7d': '7 hari', '30d': '30 hari', '6m': '6 bulan' };

export interface Bucket {
  key: string; // 'YYYY-MM-DD' (harian) atau 'YYYY-MM' (bulanan)
  label: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
const isoOf = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

/** Deretan bucket yang berakhir di `today` (YYYY-MM-DD). */
export function buckets(range: Range, today: string): Bucket[] {
  const [y, m, d] = today.split('-').map(Number);
  if (range === '6m') {
    return Array.from({ length: 6 }, (_, i) => {
      const dt = new Date(Date.UTC(y, m - 1 - (5 - i), 1));
      const key = `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}`;
      return { key, label: monthShort(key) };
    });
  }
  const n = range === '7d' ? 7 : 30;
  return Array.from({ length: n }, (_, i) => {
    const dt = new Date(Date.UTC(y, m - 1, d - (n - 1 - i)));
    return { key: isoOf(dt), label: `${dt.getUTCDate()}/${dt.getUTCMonth() + 1}` };
  });
}

const bucketKey = (range: Range, date: string) => (range === '6m' ? date.slice(0, 7) : date.slice(0, 10));

/** Pendapatan (Regular) per bucket. */
export function salesSeries(sales: Sale[], range: Range, today: string) {
  const bs = buckets(range, today);
  const sum = new Map(bs.map((b) => [b.key, 0]));
  for (const s of sales) {
    if (s.tipe !== 'REGULAR') continue;
    const k = bucketKey(range, s.tanggal);
    if (sum.has(k)) sum.set(k, sum.get(k)! + s.total);
  }
  return { labels: bs.map((b) => b.label), values: bs.map((b) => sum.get(b.key)!) };
}

/** User baru (berdasarkan tanggal mulai) per bucket. */
export function newUsersSeries(users: License[], range: Range, today: string) {
  const bs = buckets(range, today);
  const cnt = new Map(bs.map((b) => [b.key, 0]));
  for (const u of users) {
    const k = bucketKey(range, u.mulai);
    if (cnt.has(k)) cnt.set(k, cnt.get(k)! + 1);
  }
  return { labels: bs.map((b) => b.label), values: bs.map((b) => cnt.get(b.key)!) };
}

const monthOf = (iso: string) => iso.slice(0, 7);
export const prevMonth = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
};
export const shiftMonth = (ym: string, delta: number) => {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
};

export function monthIncome(sales: Sale[], ym: string) {
  return sales.filter((s) => s.tipe === 'REGULAR' && monthOf(s.tanggal) === ym).reduce((a, s) => a + s.total, 0);
}

/** Selisih persen vs pembanding; null bila pembanding 0. */
export const deltaPct = (now: number, before: number) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);

export function dashboardStats(users: License[], sales: Sale[], today: string) {
  const ym = today.slice(0, 7);
  const income = monthIncome(sales, ym);
  const incomePrev = monthIncome(sales, prevMonth(ym));
  const active = users.filter(isActive).length;
  const expired = users.filter(isExpired).length;
  const soon = users.filter((u) => u.status !== 'NONAKTIF' && !isExpired(u) && daysLeft(u.expire) <= 7).length;
  return { income, incomePrev, incomeDelta: deltaPct(income, incomePrev), active, total: users.length, expired, soon };
}

export const newestUsers = (users: License[], n: number) => [...users].sort(byNewest).slice(0, n);

export function monthReport(sales: Sale[], ym: string) {
  const rows = sales.filter((s) => monthOf(s.tanggal) === ym);
  const regular = rows.filter((s) => s.tipe === 'REGULAR');
  const perTool = new Map<string, { nama: string; licenses: number; income: number }>();
  for (const s of regular) {
    const r = perTool.get(s.tool_nama) ?? { nama: s.tool_nama, licenses: 0, income: 0 };
    r.licenses += s.jumlah_pc;
    r.income += s.total;
    perTool.set(s.tool_nama, r);
  }
  return {
    income: regular.reduce((a, s) => a + s.total, 0),
    orders: regular.length,
    buyers: new Set(regular.map((s) => s.username.trim().toLowerCase())).size,
    licenses: regular.reduce((a, s) => a + s.jumlah_pc, 0),
    freeCount: rows.length - regular.length,
    perTool: [...perTool.values()].sort((a, b) => b.income - a.income),
  };
}
