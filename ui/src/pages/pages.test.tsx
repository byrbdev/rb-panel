import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import Dashboard from './Dashboard';
import Sales from './Sales';
import Users from './Users';
import Reports from './Reports';
import Tools from './Tools';
import { mockApi, renderPage } from 'src/test/utils';
import { SALES, TOOLS, USERS } from 'src/test/fixtures';
import { todayIso } from 'src/lib/format';

const usersRes = { tools: TOOLS, users: USERS, errors: [], notConnected: [{ tool_id: 't_aku', nama: 'Akulaku Bot' }] };
const salesRes = { sales: SALES, tools: TOOLS };

describe('Dashboard', () => {
  it('menampilkan 3 kartu, 2 grafik, dan hanya 5 user teratas dengan tombol Lihat semua', async () => {
    mockApi({ 'GET /api/users': () => usersRes, 'GET /api/sales': () => salesRes });
    renderPage(
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/users" element={<div>HALAMAN USER</div>} />
      </Routes>
    );

    // Tiga kartu sesuai brief
    expect(await screen.findByText('Pendapatan Bulan ini')).toBeInTheDocument();
    expect(screen.getByText('Total Users Aktif')).toBeInTheDocument();
    expect(screen.getByText('User Expire')).toBeInTheDocument();
    expect(await screen.findByText('Rp 250.000')).toBeInTheDocument();
    expect(screen.getByText('dari 7 kode akses')).toBeInTheDocument();
    expect(screen.getByText(/1 hampir expire/)).toBeInTheDocument();

    // Chart Penjualan & Users Baru
    expect(screen.getByText('Penjualan')).toBeInTheDocument();
    expect(screen.getByText('Users Baru')).toBeInTheDocument();
    const charts = await screen.findAllByTestId('apex');
    expect(charts).toHaveLength(2);
    expect(JSON.parse(charts[0].dataset.values!)).toHaveLength(6);

    // Tabel User Baru: hanya 5 teratas
    const table = screen.getByRole('table');
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(5);
    expect(within(table).getByText('Yoga')).toBeInTheDocument();
    expect(within(table).queryByText('Budi')).not.toBeInTheDocument();

    // Lihat semua → halaman User
    await userEvent.click(screen.getByRole('link', { name: /Lihat semua/ }));
    expect(await screen.findByText('HALAMAN USER')).toBeInTheDocument();
  });

  it('menampilkan peringatan tool belum terhubung', async () => {
    mockApi({ 'GET /api/users': () => usersRes, 'GET /api/sales': () => salesRes });
    renderPage(<Dashboard />);
    expect(await screen.findByText('Akulaku Bot')).toBeInTheDocument();
  });
});

describe('Sales', () => {
  it('tabel punya kolom sesuai brief', async () => {
    mockApi({ 'GET /api/sales': () => salesRes });
    renderPage(<Sales />);
    await screen.findByText('Budi');
    const heads = within(screen.getByRole('table')).getAllByRole('columnheader').map((h) => h.textContent);
    expect(heads).toEqual(['Nama User', 'Kode Akses', 'Tanggal', 'Tanggal Expire', 'Harga', 'Aksi']);
  });

  it('alur Setuju: total otomatis, kirim ke API, popup nama + kode + 30 hari', async () => {
    const newSale = { ...SALES[0], id: 'baru', username: 'Pelanggan', jumlah_pc: 2, total: 150000, kode: ['RB-AAAA-1111', 'RB-BBBB-2222'], tool_id: 't_spx', tool_nama: 'AWB (SPX)', expire: '2027-01-05' };
    const calls = mockApi({ 'GET /api/sales': () => salesRes, 'POST /api/sales': () => ({ sale: newSale, durasi: 30 }) });
    renderPage(<Sales />);
    await screen.findByText('Budi');

    await userEvent.click(screen.getByRole('button', { name: /Tambah Sales/ }));
    const dlg = await screen.findByRole('dialog');
    await userEvent.type(within(dlg).getByLabelText('Nama User (Username)'), 'Pelanggan');
    await userEvent.click(within(dlg).getByRole('combobox', { name: 'Nama Tools' }));
    await userEvent.click(await screen.findByRole('option', { name: 'AWB (SPX)' }));
    const pc = within(dlg).getByLabelText('Jumlah PC');
    await userEvent.clear(pc);
    await userEvent.type(pc, '2');
    await waitFor(() => expect(within(dlg).getByLabelText('Total Pembayaran')).toHaveValue(150000));

    // Tipe Free menyembunyikan total pembayaran
    await userEvent.click(within(dlg).getByRole('radio', { name: 'Free' }));
    expect(within(dlg).queryByLabelText('Total Pembayaran')).not.toBeInTheDocument();
    await userEvent.click(within(dlg).getByRole('radio', { name: 'Regular' }));

    await userEvent.click(within(dlg).getByRole('button', { name: /Setuju/ }));
    const post = calls.find((c) => c.method === 'POST')!;
    expect(post.body).toMatchObject({ username: 'Pelanggan', tool_id: 't_spx', jumlah_pc: 2, tipe: 'REGULAR', total: 150000 });

    expect(await screen.findByText('Penjualan Disetujui')).toBeInTheDocument();
    expect(screen.getByText('RB-AAAA-1111')).toBeInTheDocument();
    expect(screen.getByText('RB-BBBB-2222')).toBeInTheDocument();
    expect(screen.getByText('Berlangganan selama 30 hari')).toBeInTheDocument();
  });

  it('Tolak tidak mengirim apa pun ke API', async () => {
    const calls = mockApi({ 'GET /api/sales': () => salesRes });
    renderPage(<Sales />);
    await screen.findByText('Budi');
    await userEvent.click(screen.getByRole('button', { name: /Tambah Sales/ }));
    const dlg = await screen.findByRole('dialog');
    await userEvent.click(within(dlg).getByRole('button', { name: /Tolak/ }));
    expect(await screen.findByText(/Penjualan ditolak/)).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('validasi: tool belum dipilih menampilkan error, tidak memanggil API', async () => {
    const calls = mockApi({ 'GET /api/sales': () => salesRes });
    renderPage(<Sales />);
    await screen.findByText('Budi');
    await userEvent.click(screen.getByRole('button', { name: /Tambah Sales/ }));
    const dlg = await screen.findByRole('dialog');
    await userEvent.type(within(dlg).getByLabelText('Nama User (Username)'), 'X');
    await userEvent.click(within(dlg).getByRole('button', { name: /Setuju/ }));
    expect(await within(dlg).findByText('Pilih tool terlebih dahulu.')).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });
});

describe('User', () => {
  it('kolom sesuai brief, filter pencarian bekerja', async () => {
    mockApi({ 'GET /api/users': () => usersRes });
    renderPage(<Users />);
    await screen.findByText('Yoga');
    const heads = within(screen.getByRole('table')).getAllByRole('columnheader').map((h) => h.textContent);
    expect(heads).toEqual(['Nama', 'Kode Akses', 'Tanggal', 'Expire', 'HWID', 'Tipe', 'Status', 'Aksi']);
    await userEvent.type(screen.getByLabelText('Cari user'), 'Dewi');
    await waitFor(() => expect(screen.queryByText('Yoga')).not.toBeInTheDocument());
    expect(screen.getByText('Dewi')).toBeInTheDocument();
  });

  it('Reset HWID memanggil API aksi yang benar setelah konfirmasi', async () => {
    const calls = mockApi({ 'GET /api/users': () => usersRes, 'POST /api/users/action': () => ({}) });
    renderPage(<Users />);
    await screen.findByText('Andi');
    await userEvent.click(screen.getByRole('button', { name: 'Aksi RB-AAAA-0003' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /Reset HWID/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Reset' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ tool_id: 't_spx', kode: 'RB-AAAA-0003', action: 'reset_hwid' }));
  });
});

describe('Tools', () => {
  it('menampilkan Nama + Harga dan menambah tool', async () => {
    const calls = mockApi({ 'GET /api/tools': () => ({ tools: TOOLS }), 'POST /api/tools': () => ({ tool: TOOLS[0] }) });
    renderPage(<Tools />);
    expect(await screen.findByText('Rp 75.000')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Tambah Tool/ }));
    const dlg = await screen.findByRole('dialog');
    await userEvent.type(within(dlg).getByLabelText('Nama Tool'), 'Tool Baru');
    const harga = within(dlg).getByLabelText('Harga Tool');
    await userEvent.clear(harga);
    await userEvent.type(harga, '99000');
    await userEvent.click(within(dlg).getByRole('button', { name: /Simpan/ }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ nama: 'Tool Baru', harga: 99000 }));
  });
});

describe('Laporan', () => {
  it('tiga widget sesuai brief dengan angka yang benar', async () => {
    mockApi({ 'GET /api/sales': () => salesRes });
    renderPage(<Reports />);
    expect(await screen.findByText('Penghasilan Bulan ini')).toBeInTheDocument();
    expect(screen.getByText('Total yang Beli Bulan ini')).toBeInTheDocument();
    expect(screen.getByText('Total Tools Terjual')).toBeInTheDocument();
    expect(await screen.findByText('Rp 250.000')).toBeInTheDocument();
    expect(screen.getByText('1 transaksi Free tidak dihitung')).toBeInTheDocument();
    expect(screen.getByLabelText('Pilih bulan')).toHaveValue(todayIso().slice(0, 7));
    vi.unstubAllGlobals();
  });
});
