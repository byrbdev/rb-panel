import { describe, expect, it } from 'vitest';
import { buckets, dashboardStats, deltaPct, monthReport, newUsersSeries, newestUsers, salesSeries } from './stats';
import { SALES, USERS } from 'src/test/fixtures';
import { todayIso } from './format';

const today = todayIso();

describe('stats', () => {
  it('buckets: jumlah & urutan', () => {
    expect(buckets('7d', '2026-12-06').map((b) => b.key)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(buckets('30d', today)).toHaveLength(30);
    expect(buckets('6m', '2026-02-10').map((b) => b.key)).toEqual(['2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02']);
  });

  it('dashboardStats: pendapatan bulan ini hanya Regular, aktif/expire dihitung benar', () => {
    const s = dashboardStats(USERS, SALES, today);
    expect(s.income).toBe(250000); // 150000 + 100000, Free tidak dihitung
    expect(s.incomePrev).toBe(75000);
    expect(s.incomeDelta).toBe(233);
    expect(s.total).toBe(7);
    expect(s.expired).toBe(1);
    expect(s.active).toBe(5); // 7 - 1 expired - 1 nonaktif
    expect(s.soon).toBe(1);
  });

  it('deltaPct: null bila pembanding 0', () => {
    expect(deltaPct(100, 0)).toBeNull();
    expect(deltaPct(50, 100)).toBe(-50);
  });

  it('salesSeries & newUsersSeries mengisi bucket yang tepat', () => {
    const s6 = salesSeries(SALES, '6m', today);
    expect(s6.values).toHaveLength(6);
    expect(s6.values[5]).toBe(250000);
    expect(s6.values.reduce((a, b) => a + b, 0)).toBe(325000);
    const u30 = newUsersSeries(USERS, '30d', today);
    expect(u30.values.reduce((a, b) => a + b, 0)).toBe(5); // 2 user lebih tua dari 30 hari
  });

  it('newestUsers: terbaru dulu dan dibatasi', () => {
    const top = newestUsers(USERS, 5);
    expect(top).toHaveLength(5);
    expect(top[0].username).toBe('Yoga');
    expect(top.map((u) => u.username)).not.toContain('Budi');
  });

  it('monthReport: pembeli unik case-insensitive, lisensi = jumlah PC', () => {
    const r = monthReport(SALES, today.slice(0, 7));
    expect(r).toMatchObject({ income: 250000, orders: 2, buyers: 1, licenses: 3, freeCount: 1 });
    expect(r.perTool.map((t) => t.nama)).toEqual(['AWB (SPX)', 'MH']);
  });
});
