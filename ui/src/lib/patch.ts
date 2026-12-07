// Menerapkan satu event Realtime ke data di cache (murni, mudah diuji) — tanpa memuat ulang seluruh tabel.
import type { License, Sale, SalesResponse, Tool, UsersResponse } from './types';

type Row = Record<string, unknown>;
export interface Change {
  type: 'INSERT' | 'UPDATE' | 'DELETE';
  new: Row;
  old: Row;
}

/** Kolom array Postgres bisa datang sebagai array atau string '{A,B}'. */
function toArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v === 'string' && v.startsWith('{') && v.endsWith('}')) return v.slice(1, -1).split(',').map((s) => s.replace(/^"|"$/g, '')).filter(Boolean);
  return [];
}

export function toLicense(r: Row, tools: Tool[]): License {
  if (!r.id || !r.kode || !r.tool_id) throw new Error('baris license tidak lengkap');
  return {
    id: String(r.id),
    kode: String(r.kode),
    username: String(r.username ?? ''),
    mulai: String(r.mulai ?? ''),
    expire: String(r.expire ?? ''),
    hwid: String(r.hwid || '-'),
    status: String(r.status || 'AKTIF'),
    tipe: String(r.tipe || 'REGULAR'),
    daftar: String(r.daftar ?? ''),
    row: Number(r.seq) || 0,
    tool_id: String(r.tool_id),
    tool_nama: tools.find((t) => t.id === String(r.tool_id))?.nama ?? '',
  };
}

export function toSale(r: Row): Sale {
  if (!r.id) throw new Error('baris sales tidak lengkap');
  return {
    id: String(r.id),
    tanggal: String(r.tanggal ?? ''),
    username: String(r.username ?? ''),
    tool_id: String(r.tool_id ?? ''),
    tool_nama: String(r.tool_nama ?? ''),
    jumlah_pc: Number(r.jumlah_pc) || 1,
    tipe: String(r.tipe).toUpperCase() === 'FREE' ? 'FREE' : 'REGULAR',
    total: Number(r.total) || 0,
    kode: toArray(r.kode),
    expire: String(r.expire ?? ''),
    dibuat: String(r.created_at ?? ''),
  };
}

function upsert<T extends { id: string }>(list: T[], item: T, front: boolean): T[] {
  const i = list.findIndex((x) => x.id === item.id);
  if (i >= 0) {
    const next = list.slice();
    next[i] = item;
    return next;
  }
  return front ? [item, ...list] : [...list, item];
}

export function applyLicenseChange(cur: UsersResponse | undefined, ch: Change): UsersResponse | undefined {
  if (!cur) return cur;
  if (ch.type === 'DELETE') {
    const id = String(ch.old.id ?? '');
    return id ? { ...cur, users: cur.users.filter((u) => u.id !== id) } : cur;
  }
  return { ...cur, users: upsert(cur.users, toLicense(ch.new, cur.tools), false) };
}

export function applySaleChange(cur: SalesResponse | undefined, ch: Change): SalesResponse | undefined {
  if (!cur) return cur;
  if (ch.type === 'DELETE') {
    const id = String(ch.old.id ?? '');
    return id ? { ...cur, sales: cur.sales.filter((s) => s.id !== id) } : cur;
  }
  return { ...cur, sales: upsert(cur.sales, toSale(ch.new), true) };
}
