import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { IconClipboard, IconDots, IconEye, IconPlus, IconRefresh, IconSearch, IconTrash } from '@tabler/icons-react';
import { AddSaleDialog, SaleResultDialog, type SaleResult } from 'src/components/sales/SaleDialogs';
import CardBox from 'src/components/shared/CardBox';
import { EmptyRow, ErrorAlert, PageHeader, Pagination, SkeletonRows } from 'src/components/shared/Common';
import { useFeedback } from 'src/components/shared/Feedback';
import { Badge } from 'src/components/ui/badge';
import { Button } from 'src/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from 'src/components/ui/dropdown-menu';
import { Input } from 'src/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from 'src/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from 'src/components/ui/table';
import { useAsync } from 'src/hooks/useAsync';
import { refetchAll } from 'src/lib/cache';
import { usePagination } from 'src/hooks/usePagination';
import { del, get } from 'src/lib/api';
import { copyText, fmtDate, rupiah } from 'src/lib/format';
import type { Sale, SalesResponse } from 'src/lib/types';

const ALL = 'all';

export default function Sales() {
  const { toast, confirm } = useFeedback();
  const q = useAsync(() => get<SalesResponse>('/api/sales'), '/api/sales');
  const [search, setSearch] = useState('');
  const [toolFilter, setToolFilter] = useState(ALL);
  const [addOpen, setAddOpen] = useState(false);
  const [result, setResult] = useState<SaleResult | null>(null);
  const [params, setParams] = useSearchParams();

  useEffect(() => {
    if (params.has('baru')) {
      setAddOpen(true);
      setParams({}, { replace: true });
    }
  }, [params, setParams]);

  const sales = q.data?.sales ?? [];
  const tools = q.data?.tools ?? [];
  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    return sales.filter((x) => (toolFilter === ALL || x.tool_id === toolFilter) && (!s || x.username.toLowerCase().includes(s) || x.kode.some((k) => k.toLowerCase().includes(s))));
  }, [sales, search, toolFilter]);
  const pg = usePagination(filtered, 10);

  const detail = (s: Sale) => setResult({ title: 'Detail Penjualan', sale: s, durasi: Math.round((Date.parse(s.expire) - Date.parse(s.tanggal)) / 86400000) });

  const remove = async (s: Sale) => {
    const yes = await confirm({
      title: 'Hapus catatan penjualan?',
      text: `Catatan ${s.username} (${s.tool_nama}) dihapus dari laporan. Kode akses di spreadsheet tool TIDAK ikut terhapus.`,
      confirmLabel: 'Ya, hapus',
      destructive: true,
    });
    if (!yes) return;
    try {
      q.setData((d) => (d ? { ...d, sales: d.sales.filter((x) => x.id !== s.id) } : d)); // seketika
      await del('/api/sales/' + encodeURIComponent(s.id));
      toast.success('Catatan dihapus');
    } catch (e) {
      q.setData((d) => (d && !d.sales.some((x) => x.id === s.id) ? { ...d, sales: [s, ...d.sales] } : d)); // kembalikan
      toast.error(e instanceof Error ? e.message : 'Gagal menghapus');
    }
  };

  const copy = async (text: string) => ((await copyText(text)) ? toast.success('Disalin ke clipboard') : toast.error('Gagal menyalin'));

  return (
    <>
      <PageHeader
        title="Sales"
        subtitle="Data pembelian tools"
        actions={
          <>
            <Button onClick={() => setAddOpen(true)}>
              <IconPlus /> Tambah Sales
            </Button>
            <Button variant="outline" size="icon" onClick={q.reload} disabled={q.loading} aria-label="Muat ulang">
              <IconRefresh className={q.loading ? 'animate-spin' : ''} />
            </Button>
          </>
        }
      />
      <ErrorAlert message={q.error} />

      <CardBox className="p-0">
        <div className="flex flex-col gap-3 px-4 pt-4 sm:px-6 sm:pt-6 md:flex-row md:flex-wrap md:items-center md:justify-between">
          <h5 className="card-title">Riwayat Pembelian</h5>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:flex md:flex-wrap">
            <div className="relative">
              <IconSearch size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Cari nama / kode..." aria-label="Cari penjualan" className="h-10 w-full ps-9 sm:h-9 md:w-[220px]" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Select value={toolFilter} onValueChange={setToolFilter}>
              <SelectTrigger className="h-10 w-full sm:h-9 md:w-[170px]" aria-label="Filter tool">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Semua Tools</SelectItem>
                {tools.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.nama}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="mt-4">
          <Table className="rtable">
            <TableHeader>
              <TableRow>
                <TableHead className="ps-6">Nama User</TableHead>
                <TableHead>Kode Akses</TableHead>
                <TableHead className="col-lg">Tanggal</TableHead>
                <TableHead>Tanggal Expire</TableHead>
                <TableHead>Harga</TableHead>
                <TableHead className="pe-6 text-end">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {q.loading && !q.data ? (
                <SkeletonRows rows={5} cols={6} />
              ) : pg.paged.length === 0 ? (
                <EmptyRow colSpan={6} empty={sales.length ? 'Tidak ada hasil yang cocok' : 'Belum ada penjualan. Klik “Tambah Sales” untuk mulai.'} />
              ) : (
                pg.paged.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="ps-6" data-role="title">
                      <div className="font-medium text-foreground">{s.username}</div>
                      <div className="text-xs text-muted-foreground">
                        {s.tool_nama} · {s.jumlah_pc} PC
                      </div>
                    </TableCell>
                    <TableCell data-label="Kode Akses">
                      <span>
                      <code className="text-sm">{s.kode[0] ?? '—'}</code>
                      {s.kode.length > 1 && (
                        <Badge variant="gray" className="ms-2">
                          +{s.kode.length - 1}
                        </Badge>
                      )}
                      </span>
                    </TableCell>
                    <TableCell className="col-lg" data-label="Tanggal">{fmtDate(s.tanggal)}</TableCell>
                    <TableCell data-label="Expire">{fmtDate(s.expire)}</TableCell>
                    <TableCell data-label="Harga">{s.tipe === 'FREE' ? <Badge variant="gray">Free</Badge> : <span className="font-medium text-foreground">{rupiah(s.total)}</span>}</TableCell>
                    <TableCell className="pe-6 text-end" data-role="actions">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" aria-label={`Aksi ${s.username}`}>
                            <IconDots />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => detail(s)}>
                            <IconEye size={16} /> Lihat detail
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => copy(s.kode.join('\n'))}>
                            <IconClipboard size={16} /> Salin kode
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="text-error focus:text-error" onClick={() => remove(s)}>
                            <IconTrash size={16} /> Hapus catatan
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
        <Pagination page={pg.page} totalPages={pg.totalPages} from={pg.from} to={pg.to} total={filtered.length} onPage={pg.setPage} />
      </CardBox>

      <AddSaleDialog open={addOpen} onOpenChange={setAddOpen} tools={tools} onApproved={(r) => {
          setResult(r);
          // Tampilkan penjualan baru seketika; daftar user diperbarui oleh Realtime (dan disegarkan diam-diam sebagai cadangan).
          q.setData((d) => (d && !d.sales.some((x) => x.id === r.sale.id) ? { ...d, sales: [r.sale, ...d.sales] } : d));
          void refetchAll();
        }} />
      <SaleResultDialog result={result} onClose={() => setResult(null)} />
    </>
  );
}
