// Format tampilan: rupiah, tanggal (WIB), sisa hari, label tipe/status.
import type { License } from './types';

const TZ = 'Asia/Jakarta';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTHS_LONG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const nf = new Intl.NumberFormat('id-ID');

export const rupiah = (n: number) => 'Rp ' + nf.format(Math.round(Number(n) || 0));
export const number = (n: number) => nf.format(n);

export const todayIso = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/;

export function fmtDate(iso?: string) {
  const m = DATE_RE.exec(iso || '');
  if (!m) return iso || '—';
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}

export function monthLabel(ym: string) {
  const [y, m] = ym.split('-').map(Number);
  return m ? `${MONTHS_LONG[m - 1]} ${y}` : '';
}
export const monthShort = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1] + ' ' + ym.slice(2, 4);

/** Sisa hari dari hari ini (WIB). Negatif = sudah lewat. NaN bila tanggal tidak valid. */
export function daysLeft(iso?: string) {
  const a = DATE_RE.exec(iso || '');
  const b = DATE_RE.exec(todayIso())!;
  if (!a) return NaN;
  return Math.round((Date.UTC(+a[1], +a[2] - 1, +a[3]) - Date.UTC(+b[1], +b[2] - 1, +b[3])) / 86400000);
}

export function daysLeftLabel(iso?: string) {
  const d = daysLeft(iso);
  if (Number.isNaN(d)) return '';
  if (d < 0) return `Expired ${-d} hari lalu`;
  if (d === 0) return 'Berakhir hari ini';
  return `${d} hari lagi`;
}

export const isExpired = (u: Pick<License, 'expire'>) => daysLeft(u.expire) < 0;
export const isActive = (u: License) => u.status !== 'NONAKTIF' && !isExpired(u);
export const shortHwid = (h?: string) => (!h || h === '-' ? '—' : h.length > 10 ? h.slice(0, 10) + '…' : h);
export const isFree = (tipe: string) => ['FREE', 'TRIAL', 'COBA', 'DEMO'].includes(String(tipe).toUpperCase());

export function tipeLabel(t: string) {
  const x = String(t).toUpperCase();
  if (x === 'REGULAR') return 'Regular';
  return x.charAt(0) + x.slice(1).toLowerCase();
}

export type StatusKind = 'aktif' | 'expired' | 'nonaktif';
export function statusKind(u: License): StatusKind {
  if (u.status === 'NONAKTIF') return 'nonaktif';
  return isExpired(u) ? 'expired' : 'aktif';
}
export const STATUS_LABEL: Record<StatusKind, string> = { aktif: 'Aktif', expired: 'Expired', nonaktif: 'Nonaktif' };

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

/** Urut terbaru dulu: tanggal mulai, lalu urutan baris di spreadsheet. */
export const byNewest = (a: License, b: License) => (a.mulai === b.mulai ? b.row - a.row : a.mulai < b.mulai ? 1 : -1);
