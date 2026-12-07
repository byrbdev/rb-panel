import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { IconDots, IconLoader2, IconPencil, IconPlug, IconPlus, IconRefresh, IconTrash } from '@tabler/icons-react';
import CardBox from 'src/components/shared/CardBox';
import { EmptyRow, ErrorAlert, PageHeader, SkeletonRows } from 'src/components/shared/Common';
import { useFeedback } from 'src/components/shared/Feedback';
import { Alert, AlertDescription } from 'src/components/ui/alert';
import { Badge } from 'src/components/ui/badge';
import { Button } from 'src/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from 'src/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from 'src/components/ui/dropdown-menu';
import { Input } from 'src/components/ui/input';
import { Label } from 'src/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from 'src/components/ui/table';
import { useAsync } from 'src/hooks/useAsync';
import { del, get, post, put } from 'src/lib/api';
import { rupiah } from 'src/lib/format';
import type { Tool } from 'src/lib/types';

export default function Tools() {
  const { toast, confirm } = useFeedback();
  const q = useAsync(async () => (await get<{ tools: Tool[] }>('/api/tools')).tools, '/api/tools');
  const tools = q.data ?? [];

  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState('');
  const [nama, setNama] = useState('');
  const [harga, setHarga] = useState('0');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) setError('');
  }, [open]);

  const openAdd = () => {
    setEditId('');
    setNama('');
    setHarga('0');
    setOpen(true);
  };
  const openEdit = (t: Tool) => {
    setEditId(t.id);
    setNama(t.nama);
    setHarga(String(t.harga));
    setOpen(true);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError('');
    const h = Number(harga);
    if (!nama.trim()) return setError('Nama tool wajib diisi.');
    if (!Number.isInteger(h) || h < 0) return setError('Harga harus angka bulat ≥ 0.');
    setSaving(true);
    try {
      if (editId) await put('/api/tools/' + encodeURIComponent(editId), { nama: nama.trim(), harga: h });
      else await post('/api/tools', { nama: nama.trim(), harga: h });
      setOpen(false);
      toast.success(editId ? 'Tool diperbarui' : 'Tool ditambahkan');
      await q.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (t: Tool) => {
    const yes = await confirm({
      title: `Hapus ${t.nama}?`,
      text: 'Tool dihapus dari panel. Riwayat penjualan dan kode di spreadsheet-nya tidak dihapus, tetapi user tool ini tidak akan tampil lagi di panel.',
      confirmLabel: 'Ya, hapus',
      destructive: true,
    });
    if (!yes) return;
    try {
      await del('/api/tools/' + encodeURIComponent(t.id));
      toast.success('Tool dihapus');
      await q.reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus');
    }
  };

  return (
    <>
      <PageHeader
        title="Tools"
        subtitle="Daftar tools yang dijual beserta harganya"
        actions={
          <>
            <Button onClick={openAdd}>
              <IconPlus /> Tambah Tool
            </Button>
            <Button variant="outline" size="icon" onClick={q.reload} disabled={q.loading} aria-label="Muat ulang">
              <IconRefresh className={q.loading ? 'animate-spin' : ''} />
            </Button>
          </>
        }
      />
      <ErrorAlert message={q.error} />

      <CardBox className="p-0">
        <div className="px-4 pt-4 sm:px-6 sm:pt-6">
          <h5 className="card-title">Data Tools</h5>
        </div>
        <div className="mt-4">
          <Table className="rtable">
            <TableHeader>
              <TableRow>
                <TableHead className="ps-6 w-14">No</TableHead>
                <TableHead>Nama Tool</TableHead>
                <TableHead>Harga</TableHead>
                <TableHead>Spreadsheet</TableHead>
                <TableHead className="pe-6 text-end">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {q.loading && !q.data ? (
                <SkeletonRows rows={4} cols={5} />
              ) : tools.length === 0 ? (
                <EmptyRow colSpan={5} empty="Belum ada tool. Klik “Tambah Tool”." />
              ) : (
                tools.map((t, i) => (
                  <TableRow key={t.id}>
                    <TableCell className="ps-6 text-muted-foreground m-hide">{i + 1}</TableCell>
                    <TableCell className="font-medium text-foreground" data-role="title">{t.nama}</TableCell>
                    <TableCell data-label="Harga">{rupiah(t.harga)}</TableCell>
                    <TableCell data-label="Spreadsheet">
                      <Badge variant={t.connected ? 'lightSuccess' : 'gray'}>{t.connected ? 'Terhubung' : 'Belum terhubung'}</Badge>
                    </TableCell>
                    <TableCell className="pe-6 text-end" data-role="actions">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" aria-label={`Aksi ${t.nama}`}>
                            <IconDots />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => openEdit(t)}>
                            <IconPencil size={16} /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem asChild>
                            <Link to="/settings">
                              <IconPlug size={16} /> Koneksi
                            </Link>
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="text-error focus:text-error" onClick={() => remove(t)}>
                            <IconTrash size={16} /> Hapus
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardBox>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={save} noValidate>
            <DialogHeader>
              <DialogTitle>{editId ? 'Edit Tool' : 'Tambah Tool'}</DialogTitle>
              <DialogDescription>Harga per PC untuk satu periode langganan.</DialogDescription>
            </DialogHeader>
            {error && (
              <Alert variant="lighterror" className="mt-3 py-3">
                <AlertDescription className="text-error">{error}</AlertDescription>
              </Alert>
            )}
            <div className="my-4 space-y-4">
              <div>
                <Label htmlFor="tool-nama" className="mb-2 block">
                  Nama Tool
                </Label>
                <Input id="tool-nama" value={nama} maxLength={60} autoComplete="off" placeholder="mis. AWB (SPX)" onChange={(e) => setNama(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="tool-harga" className="mb-2 block">
                  Harga Tool
                </Label>
                <div className="flex">
                  <span className="inline-flex items-center rounded-s-lg border border-e-0 border-ld bg-muted px-3 text-sm text-muted-foreground">Rp</span>
                  <Input id="tool-harga" type="number" min={0} step={1000} inputMode="numeric" className="rounded-s-none" value={harga} onChange={(e) => setHarga(e.target.value)} />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">Mengubah harga tidak mengubah penjualan yang sudah tercatat.</p>
              </div>
            </div>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <IconLoader2 className="animate-spin" />} Simpan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
