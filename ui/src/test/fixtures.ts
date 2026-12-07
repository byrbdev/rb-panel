import type { License, Sale, Tool } from 'src/lib/types';
import { todayIso } from 'src/lib/format';

export const iso = (offset: number) => {
  const [y, m, d] = todayIso().split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10);
};

export const TOOLS: Tool[] = [
  { id: 't_spx', nama: 'AWB (SPX)', harga: 75000, sheet_name: 'Sheet1', connected: true, script_hint: '…abc123', sheet_hint: '', has_token: true },
  { id: 't_mh', nama: 'MH', harga: 100000, sheet_name: 'Sheet1', connected: true, script_hint: '…def456', sheet_hint: '', has_token: true },
  { id: 't_aku', nama: 'Akulaku Bot', harga: 150000, sheet_name: 'Sheet1', connected: false, script_hint: '', sheet_hint: '', has_token: false },
];

let row = 1;
const lic = (o: Partial<License>): License => ({ id: 'lic_' + row, kode: 'RB-X', username: 'U', mulai: iso(-1), expire: iso(10), hwid: '-', status: 'AKTIF', tipe: 'REGULAR', daftar: '', row: row++, tool_id: 't_spx', tool_nama: 'AWB (SPX)', ...o });

// 3 aktif, 1 hampir expire (aktif), 1 expired, 1 nonaktif; 7 baris → untuk menguji batas 5 teratas
export const USERS: License[] = [
  lic({ kode: 'RB-AAAA-0001', username: 'Budi', mulai: iso(-40), expire: iso(-10) }), // expired
  lic({ kode: 'RB-AAAA-0002', username: 'Sari', mulai: iso(-30), expire: iso(3) }), // hampir expire
  lic({ kode: 'RB-AAAA-0003', username: 'Andi', mulai: iso(-20), expire: iso(20), hwid: 'HW123456789' }),
  lic({ kode: 'RB-AAAA-0004', username: 'Rina', mulai: iso(-10), expire: iso(20), status: 'NONAKTIF' }),
  lic({ kode: 'RB-BBBB-0005', username: 'Dewi', mulai: iso(-5), expire: iso(25), tool_id: 't_mh', tool_nama: 'MH', tipe: 'FREE' }),
  lic({ kode: 'RB-BBBB-0006', username: 'Fajar', mulai: iso(-3), expire: iso(27), tool_id: 't_mh', tool_nama: 'MH' }),
  lic({ kode: 'RB-BBBB-0007', username: 'Yoga', mulai: iso(-1), expire: iso(29), tool_id: 't_mh', tool_nama: 'MH' }),
];

const sale = (id: string, tanggal: string, o: Partial<Sale>): Sale => ({ id, tanggal, username: 'X', tool_id: 't_spx', tool_nama: 'AWB (SPX)', jumlah_pc: 1, tipe: 'REGULAR', total: 75000, kode: ['RB-S-' + id], expire: iso(30), dibuat: tanggal, ...o });

const thisMonth = todayIso().slice(0, 7);
const lastMonth = (() => {
  const [y, m] = thisMonth.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 2, 15));
  return d.toISOString().slice(0, 10);
})();

export const SALES: Sale[] = [
  sale('s1', `${thisMonth}-01`, { username: 'Budi', jumlah_pc: 2, total: 150000 }),
  sale('s2', `${thisMonth}-01`, { username: 'budi', tool_id: 't_mh', tool_nama: 'MH', total: 100000 }), // pembeli sama (case-insensitive)
  sale('s3', `${thisMonth}-01`, { username: 'Gratis', tipe: 'FREE', total: 0 }),
  sale('s4', lastMonth, { username: 'Lama', total: 75000 }),
];
