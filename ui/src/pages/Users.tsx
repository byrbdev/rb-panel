import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { IconCalendarPlus, IconClipboard, IconDots, IconFileSpreadsheet, IconLoader2, IconLockOpen, IconPencil, IconPlayerPause, IconPlayerPlay, IconPlus, IconRefresh, IconSearch, IconTrash } from '@tabler/icons-react';
import CardBox from 'src/components/shared/CardBox';
import { EmptyRow, ErrorAlert, Notice, PageHeader, Pagination, SkeletonRows, StatusBadge, TipeBadge } from 'src/components/shared/Common';
import { useFeedback } from 'src/components/shared/Feedback';
import { Alert, AlertDescription } from 'src/components/ui/alert';
import { Button } from 'src/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from 'src/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from 'src/components/ui/dropdown-menu';
import { Input } from 'src/components/ui/input';
import { Label } from 'src/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from 'src/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from 'src/components/ui/table';
import { useAsync } from 'src/hooks/useAsync';
import { usePagination } from 'src/hooks/usePagination';
import { get, post } from 'src/lib/api';
import { byNewest, copyText, daysLeft, daysLeftLabel, fmtDate, isExpired, isFree, shortHwid, todayIso } from 'src/lib/format';
import type { License, UsersResponse } from 'src/lib/types';

const ALL = 'all';
type EditForm = { tool_id: string; tool_nama: string; kode: string; username: string; mulai: string; expire: string; tipe: string; status: string; hwid: string };

export default function Users() {
  const { toast, confirm, prompt } = useFeedback();
  const q = useAsync(() => get<UsersResponse>('/api/users'), '/api/users');
  const [syncing, setSyncing] = useState(false);
  const users = q.data?.users ?? [];
  const tools = q.data?.tools ?? [];

  const [search, setSearch] = useState('');
  const [toolF, setToolF] = useState(ALL);
  const [statusF, setStatusF] = useState(ALL);
  const [tipeF, setTipeF] = useState(ALL);
  const [edit, setEdit] = useState<EditForm | null>(null);
  const [editError, setEditError] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    return users
      .filter((u) => {
        if (toolF !== ALL && u.tool_id !== toolF) return false;
        if (tipeF === 'regular' && u.tipe !== 'REGULAR') return false;
        if (tipeF === 'free' && !isFree(u.tipe)) return false;
        const exp = isExpired(u);
        const off = u.status === 'NONAKTIF';
        if (statusF === 'aktif' && (exp || off)) return false;
        if (statusF === 'expired' && !exp) return false;
        if (statusF === 'soon' && (exp || off || daysLeft(u.expire) > 7)) return false;
        if (statusF === 'nonaktif' && !off) return false;
        return !s || [u.username, u.kode, u.hwid].some((v) => String(v).toLowerCase().includes(s));
      })
      .sort(byNewest);
  }, [users, search, toolF, statusF, tipeF]);
  const pg = usePagination(filtered, 15);

  // Ganti / hapus satu baris di cache (Realtime ikut mengubah baris yang sama dengan nilai identik → tidak bentrok).
  const putRow = (id: string, next: License | null) =>
    q.setData((d) => (d ? { ...d, users: next ? d.users.map((x) => (x.id === id ? next : x)) : d.users.filter((x) => x.id !== id) } : d));

  /**
   * Optimistis: layar berubah SEKETIKA, lalu server (spreadsheet → Supabase) mengonfirmasi.
   * Bila gagal, baris dikembalikan seperti semula dan pesan error ditampilkan.
   */
  const act = async (u: License, body: Record<string, unknown>, okMsg: string, optimistic?: License | null) => {
    if (optimistic !== undefined) putRow(u.id, optimistic);
    try {
      const r = await post<{ warning?: string; license?: License }>('/api/users/action', { tool_id: u.tool_id, kode: u.kode, ...body });
      if (r.license) putRow(u.id, r.license);
      toast.success(okMsg);
      if (r.warning) toast.info(r.warning);
    } catch (e) {
      if (optimistic !== undefined) {
        if (optimistic === null) q.setData((d) => (d && !d.users.some((x) => x.id === u.id) ? { ...d, users: [...d.users, u] } : d));
        else putRow(u.id, u);
      }
      toast.error(e instanceof Error ? e.message : 'Gagal');
    }
  };

  const sync = async () => {
    setSyncing(true);
    try {
      const r = await post<{ report: { tool: string; imported: number; hwid_updated: number; error?: string }[] }>('/api/sync');
      const bad = r.report.filter((x) => x.error);
      const imp = r.report.reduce((n, x) => n + x.imported, 0);
      const hw = r.report.reduce((n, x) => n + x.hwid_updated, 0);
      if (bad.length) toast.error(`Gagal: ${bad.map((x) => `${x.tool} (${x.error})`).join(', ')}`);
      else toast.success(`Sinkron selesai: ${imp} kode diimpor, ${hw} HWID diperbarui`);
      await q.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Gagal sinkron');
    } finally {
      setSyncing(false);
    }
  };

  const resetHwid = async (u: License) => {
    if (await confirm({ title: 'Reset HWID?', text: `${u.kode} bisa dipakai di PC lain setelah direset.`, confirmLabel: 'Reset' })) await act(u, { action: 'reset_hwid' }, 'HWID direset', { ...u, hwid: '-' });
  };
  const toggle = (u: License) => {
    const next = u.status === 'NONAKTIF' ? 'AKTIF' : 'NONAKTIF';
    return act(u, { action: 'set_status', status: next }, next === 'AKTIF' ? 'User diaktifkan' : 'User dinonaktifkan', { ...u, status: next });
  };
  const extend = async (u: License) => {
    const v = await prompt({ title: 'Perpanjang berapa hari?', text: 'Dihitung dari tanggal expire (atau hari ini bila sudah expire).', label: 'Jumlah hari', initial: '30', type: 'number', confirmLabel: 'Perpanjang' });
    if (v === null) return;
    const days = Number(v);
    if (!Number.isInteger(days) || days < 1) return toast.error('Jumlah hari tidak valid');
    // Sama dengan server: dari expire saat ini bila masih berlaku, kalau sudah lewat dari hari ini.
    const t = todayIso();
    const base = u.expire && u.expire >= t ? u.expire : t;
    const d = new Date(base + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + days);
    await act(u, { action: 'extend', days }, `Diperpanjang ${days} hari`, { ...u, expire: d.toISOString().slice(0, 10) });
  };
  const remove = async (u: License) => {
    if (await confirm({ title: 'Hapus kode akses?', text: `${u.kode} (${u.username}) dihapus dari spreadsheet ${u.tool_nama}. Tidak bisa dibatalkan.`, confirmLabel: 'Ya, hapus', destructive: true })) await act(u, { action: 'delete' }, 'Kode dihapus', null);
  };
  const copy = async (t: string) => ((await copyText(t)) ? toast.success('Kode disalin') : toast.error('Gagal menyalin'));

  const openEdit = (u: License) => {
    setEditError('');
    setEdit({ tool_id: u.tool_id, tool_nama: u.tool_nama, kode: u.kode, username: u.username, mulai: u.mulai, expire: u.expire, tipe: ['FREE', 'TRIAL'].includes(u.tipe) ? u.tipe : 'REGULAR', status: u.status === 'NONAKTIF' ? 'NONAKTIF' : 'AKTIF', hwid: u.hwid || '-' });
  };
  const saveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!edit || saving) return;
    setEditError('');
    if (!edit.username.trim()) return setEditError('Nama user wajib diisi.');
    if (edit.mulai && edit.expire && edit.expire < edit.mulai) return setEditError('Tanggal expire tidak boleh sebelum tanggal mulai.');
    setSaving(true);
    try {
      const r = await post<{ license?: License }>('/api/users/action', { action: 'update', tool_id: edit.tool_id, kode: edit.kode, username: edit.username.trim(), mulai: edit.mulai, expire: edit.expire, tipe: edit.tipe, status: edit.status, hwid: edit.hwid });
      setEdit(null);
      toast.success('User diperbarui');
      const old = users.find((x) => x.tool_id === edit.tool_id && x.kode === edit.kode);
      if (r.license && old) putRow(old.id, r.license);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  };
  const setE = (k: keyof EditForm, v: string) => setEdit((s) => (s ? { ...s, [k]: v } : s));

  const filt = (value: string, set: (v: string) => void, label: string, width: string, opts: [string, string][]) => (
    <Select value={value} onValueChange={set}>
      <SelectTrigger className={`h-10 w-full sm:h-9 ${width}`} aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {opts.map(([v, l]) => (
          <SelectItem key={v} value={v}>
            {l}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <>
      <PageHeader
        title="User"
        subtitle="Kode akses dari semua tools"
        actions={
          <>
            <Button asChild>
              <Link to="/sales?baru=1">
                <IconPlus /> Tambah Sales
              </Link>
            </Button>
            <Button variant="outline" onClick={sync} disabled={syncing}>
              <IconFileSpreadsheet className={syncing ? 'animate-pulse' : ''} /> Sinkron<span className="hidden sm:inline">spreadsheet</span>
            </Button>
            <Button variant="outline" size="icon" onClick={q.reload} disabled={q.loading} aria-label="Muat ulang">
              <IconRefresh className={q.loading ? 'animate-spin' : ''} />
            </Button>
          </>
        }
      />
      <ErrorAlert message={q.error} />
      {q.data?.errors.length ? <Notice tone="error">Gagal memuat: {q.data.errors.map((e) => `${e.nama} (${e.message})`).join(', ')}</Notice> : null}

      <CardBox className="p-0">
        <div className="flex flex-col gap-3 px-4 pt-4 sm:px-6 sm:pt-6 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
          <h5 className="card-title">
            Data User <span className="font-normal text-muted-foreground">({filtered.length})</span>
          </h5>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex lg:flex-wrap">
            <div className="relative col-span-2 sm:col-span-3 lg:col-span-1">
              <IconSearch size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Cari nama / kode / HWID..." aria-label="Cari user" className="h-10 w-full ps-9 sm:h-9 lg:w-[230px]" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            {filt(toolF, setToolF, 'Filter tool', 'col-span-2 sm:col-span-1 lg:w-[150px]', [[ALL, 'Semua Tools'], ...tools.map((t): [string, string] => [t.id, t.nama])])}
            {filt(statusF, setStatusF, 'Filter status', 'lg:w-[140px]', [[ALL, 'Semua Status'], ['aktif', 'Aktif'], ['expired', 'Expired'], ['soon', '≤ 7 hari'], ['nonaktif', 'Nonaktif']])}
            {filt(tipeF, setTipeF, 'Filter tipe', 'lg:w-[120px]', [[ALL, 'Semua Tipe'], ['regular', 'Regular'], ['free', 'Free']])}
          </div>
        </div>

        <div className="mt-4">
          <Table className="rtable">
            <TableHeader>
              <TableRow>
                <TableHead className="ps-6">Nama</TableHead>
                <TableHead>Kode Akses</TableHead>
                <TableHead className="col-xl">Tanggal</TableHead>
                <TableHead>Expire</TableHead>
                <TableHead className="col-lg">HWID</TableHead>
                <TableHead>Tipe</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="pe-6 text-end">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {q.loading && !q.data ? (
                <SkeletonRows rows={6} cols={8} />
              ) : pg.paged.length === 0 ? (
                <EmptyRow colSpan={8} empty={users.length ? 'Tidak ada hasil yang cocok' : 'Belum ada user'} />
              ) : (
                pg.paged.map((u) => {
                  const d = daysLeft(u.expire);
                  return (
                    <TableRow key={u.tool_id + u.kode}>
                      <TableCell className="ps-6" data-role="title">
                        <div className="font-medium text-foreground">{u.username}</div>
                        <div className="text-xs text-muted-foreground">{u.tool_nama}</div>
                      </TableCell>
                      <TableCell data-label="Kode Akses">
                        <code className="text-sm">{u.kode}</code>
                        <button type="button" className="ms-1.5 align-middle text-muted-foreground hover:text-primary max-md:p-2" onClick={() => copy(u.kode)} aria-label={`Salin ${u.kode}`}>
                          <IconClipboard size={14} />
                        </button>
                      </TableCell>
                      <TableCell className="col-xl" data-label="Tanggal">{fmtDate(u.mulai)}</TableCell>
                      <TableCell data-label="Expire">
                        <div className="max-md:text-right">
                        <div>{fmtDate(u.expire)}</div>
                        <div className={`text-xs ${d < 0 ? 'text-error' : d <= 7 ? 'text-warning' : 'text-muted-foreground'}`}>{daysLeftLabel(u.expire)}</div>
                        </div>
                      </TableCell>
                      <TableCell className="col-lg" data-label="HWID">{u.hwid === '-' ? <span className="text-muted-foreground">—</span> : <span className="font-mono text-xs" title={u.hwid}>{shortHwid(u.hwid)}</span>}</TableCell>
                      <TableCell data-label="Tipe">
                        <TipeBadge tipe={u.tipe} />
                      </TableCell>
                      <TableCell data-label="Status">
                        <StatusBadge user={u} />
                      </TableCell>
                      <TableCell className="pe-6 text-end" data-role="actions">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label={`Aksi ${u.kode}`}>
                              <IconDots />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => openEdit(u)}>
                              <IconPencil size={16} /> Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => extend(u)}>
                              <IconCalendarPlus size={16} /> Perpanjang
                            </DropdownMenuItem>
                            <DropdownMenuItem disabled={u.hwid === '-'} onClick={() => resetHwid(u)}>
                              <IconLockOpen size={16} /> Reset HWID
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => toggle(u)}>
                              {u.status === 'NONAKTIF' ? <IconPlayerPlay size={16} /> : <IconPlayerPause size={16} />}
                              {u.status === 'NONAKTIF' ? 'Aktifkan' : 'Nonaktifkan'}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="text-error focus:text-error" onClick={() => remove(u)}>
                              <IconTrash size={16} /> Hapus
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
        <Pagination page={pg.page} totalPages={pg.totalPages} from={pg.from} to={pg.to} total={filtered.length} onPage={pg.setPage} />
      </CardBox>

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent className="sm:max-w-lg">
          {edit && (
            <form onSubmit={saveEdit} noValidate>
              <DialogHeader>
                <DialogTitle>Edit User</DialogTitle>
                <DialogDescription>{edit.tool_nama}</DialogDescription>
              </DialogHeader>
              {editError && (
                <Alert variant="lighterror" className="mt-3 py-3">
                  <AlertDescription className="text-error">{editError}</AlertDescription>
                </Alert>
              )}
              <div className="my-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label className="mb-2 block">Kode Akses</Label>
                  <Input value={edit.kode} disabled className="font-mono" readOnly />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="e-username" className="mb-2 block">
                    Nama User
                  </Label>
                  <Input id="e-username" value={edit.username} maxLength={60} onChange={(e) => setE('username', e.target.value)} />
                </div>
                <div>
                  <Label htmlFor="e-mulai" className="mb-2 block">
                    Tanggal Mulai
                  </Label>
                  <Input id="e-mulai" type="date" value={edit.mulai} onChange={(e) => setE('mulai', e.target.value)} />
                </div>
                <div>
                  <Label htmlFor="e-expire" className="mb-2 block">
                    Tanggal Expire
                  </Label>
                  <Input id="e-expire" type="date" value={edit.expire} onChange={(e) => setE('expire', e.target.value)} />
                </div>
                <div>
                  <Label className="mb-2 block">Tipe</Label>
                  <Select value={edit.tipe} onValueChange={(v) => setE('tipe', v)}>
                    <SelectTrigger className="w-full" aria-label="Tipe">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="REGULAR">Regular</SelectItem>
                      <SelectItem value="FREE">Free</SelectItem>
                      <SelectItem value="TRIAL">Trial</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="mb-2 block">Status</Label>
                  <Select value={edit.status} onValueChange={(v) => setE('status', v)}>
                    <SelectTrigger className="w-full" aria-label="Status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="AKTIF">Aktif</SelectItem>
                      <SelectItem value="NONAKTIF">Nonaktif</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="e-hwid" className="mb-2 block">
                    HWID
                  </Label>
                  <Input id="e-hwid" className="font-mono" value={edit.hwid} maxLength={80} onChange={(e) => setE('hwid', e.target.value)} />
                  <p className="mt-1 text-xs text-muted-foreground">Isi “-” untuk mengosongkan (user bisa mengunci di PC lain).</p>
                </div>
              </div>
              <DialogFooter className="gap-2">
                <Button type="button" variant="outline" onClick={() => setEdit(null)}>
                  Batal
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving && <IconLoader2 className="animate-spin" />} Simpan ke Spreadsheet
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
