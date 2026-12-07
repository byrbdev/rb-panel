import { describe, expect, it } from 'vitest';
import { applyLicenseChange, applySaleChange } from './patch';
import { clearCache, load, peek, refetchAll, setCache } from './cache';
import type { SalesResponse, Tool, UsersResponse } from './types';

const tool: Tool = { id: 't1', nama: 'AWB', harga: 1, sheet_name: 'Sheet1', connected: true, script_hint: '', sheet_hint: '', has_token: true };
const users: UsersResponse = { tools: [tool], users: [], errors: [], notConnected: [] };
const licRow = { id: 'l1', seq: 5, tool_id: 't1', kode: 'RB-AAAA-BBBB', username: 'Budi', mulai: '2026-12-01', expire: '2026-12-31', hwid: '-', status: 'AKTIF', tipe: 'REGULAR', daftar: '2026-12-01' };

describe('Realtime → cache (delta)', () => {
  it('INSERT license masuk dengan nama tool; UPDATE HWID mengganti baris yang sama; DELETE menghapus', () => {
    let s = applyLicenseChange(users, { type: 'INSERT', new: licRow, old: {} })!;
    expect(s.users).toHaveLength(1);
    expect(s.users[0]).toMatchObject({ kode: 'RB-AAAA-BBBB', tool_nama: 'AWB', row: 5 });
    s = applyLicenseChange(s, { type: 'UPDATE', new: { ...licRow, hwid: 'ABCDEF0123456789' }, old: {} })!;
    expect(s.users).toHaveLength(1);
    expect(s.users[0].hwid).toBe('ABCDEF0123456789');
    s = applyLicenseChange(s, { type: 'DELETE', new: {}, old: { id: 'l1' } })!;
    expect(s.users).toHaveLength(0);
  });
  it('event yang sama dua kali tidak menggandakan baris (idempoten)', () => {
    let s = applyLicenseChange(users, { type: 'INSERT', new: licRow, old: {} })!;
    s = applyLicenseChange(s, { type: 'INSERT', new: licRow, old: {} })!;
    expect(s.users).toHaveLength(1);
  });
  it('payload tidak lengkap melempar error (pemanggil lalu memuat ulang penuh)', () => {
    expect(() => applyLicenseChange(users, { type: 'UPDATE', new: { id: 'x' }, old: {} })).toThrow();
  });
  it('sales: kolom array dari Postgres berbentuk string {A,B} dibaca benar; INSERT di depan', () => {
    const cur: SalesResponse = { sales: [], tools: [tool] };
    const s = applySaleChange(cur, { type: 'INSERT', new: { id: 's1', tanggal: '2026-12-07', username: 'Ani', tool_id: 't1', tool_nama: 'AWB', jumlah_pc: 2, tipe: 'REGULAR', total: 100, kode: '{RB-AAAA-0001,RB-AAAA-0002}', expire: '2026-12-31', created_at: 'x' }, old: {} })!;
    expect(s.sales[0].kode).toEqual(['RB-AAAA-0001', 'RB-AAAA-0002']);
    expect(applySaleChange(s, { type: 'DELETE', new: {}, old: { id: 's1' } })!.sales).toHaveLength(0);
  });
  it('tanpa cache (halaman belum pernah dibuka) → tidak melakukan apa-apa', () => {
    expect(applyLicenseChange(undefined, { type: 'INSERT', new: licRow, old: {} })).toBeUndefined();
  });
});

describe('cache', () => {
  it('request bersamaan untuk key yang sama digabung jadi satu', async () => {
    clearCache();
    let n = 0;
    const fn = async () => ++n;
    const [a, b] = await Promise.all([load('/k', fn), load('/k', fn)]);
    expect([a, b, n]).toEqual([1, 1, 1]);
    expect(peek('/k')).toBe(1);
  });
  it('setCache memberi tahu pelanggan & refetchAll menyegarkan data yang sudah ada', async () => {
    clearCache();
    let v = 1;
    await load('/z', async () => v);
    setCache('/z', 5);
    expect(peek('/z')).toBe(5);
    v = 9;
    refetchAll();
    await new Promise((r) => setTimeout(r, 10));
    expect(peek('/z')).toBe(9);
  });
});
