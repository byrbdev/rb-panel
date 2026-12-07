import { useMemo, useState } from 'react';
import { IconBox, IconCash, IconRefresh, IconUserCheck } from '@tabler/icons-react';
import CardBox from 'src/components/shared/CardBox';
import ChartBox from 'src/components/shared/ChartBox';
import { EmptyRow, ErrorAlert, PageHeader } from 'src/components/shared/Common';
import { Button } from 'src/components/ui/button';
import { Input } from 'src/components/ui/input';
import { Skeleton } from 'src/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from 'src/components/ui/table';
import { useAsync } from 'src/hooks/useAsync';
import { get } from 'src/lib/api';
import { monthLabel, monthShort, number, rupiah, todayIso } from 'src/lib/format';
import { monthIncome, monthReport, shiftMonth } from 'src/lib/stats';
import type { SalesResponse } from 'src/lib/types';

export default function Reports() {
  const q = useAsync(() => get<SalesResponse>('/api/sales'), '/api/sales');
  const thisMonth = todayIso().slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const sales = useMemo(() => q.data?.sales ?? [], [q.data]);
  const isCurrent = month === thisMonth;
  const r = useMemo(() => monthReport(sales, month), [sales, month]);
  const months = useMemo(() => Array.from({ length: 6 }, (_, i) => shiftMonth(month, i - 5)), [month]);
  const loading = q.loading && !q.data;

  const stat = (label: string, value: string, sub: string, icon: React.ReactNode, tone: string) => (
    <CardBox>
      <div className="flex items-start gap-3 sm:gap-4 md:max-xl:flex-col md:max-xl:gap-3">
        <span className={`flex h-11 w-11 shrink-0 sm:h-12 sm:w-12 items-center justify-center rounded-full ${tone}`}>{icon}</span>
        <div className="min-w-0 flex-1 md:max-xl:w-full">
          <p className="text-sm text-muted-foreground">{label}</p>
          {loading ? <Skeleton className="mt-2 h-8 w-32" /> : <h3 className="mt-1 truncate text-xl font-semibold text-foreground sm:text-2xl">{value}</h3>}
          <p className="mt-2 text-xs text-muted-foreground">{sub}</p>
        </div>
      </div>
    </CardBox>
  );

  return (
    <>
      <PageHeader
        title="Laporan"
        subtitle={`Ringkasan penjualan ${isCurrent ? 'bulan ini' : monthLabel(month)}`}
        actions={
          <>
            <Input type="month" aria-label="Pilih bulan" className="w-full sm:w-[180px]" value={month} max={thisMonth} onChange={(e) => e.target.value && setMonth(e.target.value)} />
            <Button variant="outline" size="icon" onClick={q.reload} disabled={q.loading} aria-label="Muat ulang">
              <IconRefresh className={q.loading ? 'animate-spin' : ''} />
            </Button>
          </>
        }
      />
      <ErrorAlert message={q.error} />

      <div className="grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-3">
        {stat(isCurrent ? 'Penghasilan Bulan ini' : 'Penghasilan', rupiah(r.income), r.freeCount ? `${r.freeCount} transaksi Free tidak dihitung` : 'Hanya tipe Regular', <IconCash size={24} />, 'bg-lightprimary text-primary')}
        {stat(isCurrent ? 'Total yang Beli Bulan ini' : 'Total yang Beli', number(r.buyers), `${number(r.orders)} transaksi`, <IconUserCheck size={24} />, 'bg-lightsuccess text-success')}
        {stat('Total Tools Terjual', number(r.licenses), 'Jumlah lisensi (PC)', <IconBox size={24} />, 'bg-lightinfo text-info')}
      </div>

      <div className="mt-4 grid grid-cols-12 gap-4 sm:mt-6 sm:gap-6">
        <div className="col-span-12 xl:col-span-7">
          <CardBox className="h-full">
            <h5 className="card-title mb-4">Penghasilan 6 Bulan Terakhir</h5>
            {loading ? <Skeleton className="h-[280px] w-full" /> : <ChartBox type="bar" color="primary" name="Penghasilan" labels={months.map(monthShort)} values={months.map((m) => monthIncome(sales, m))} formatTip={rupiah} />}
          </CardBox>
        </div>
        <div className="col-span-12 xl:col-span-5">
          <CardBox className="h-full p-0">
            <h5 className="card-title px-4 pt-4 sm:px-6 sm:pt-6">Per Tool</h5>
            <div className="mt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="ps-4 sm:ps-6">Tool</TableHead>
                    <TableHead className="text-end">Terjual</TableHead>
                    <TableHead className="pe-4 text-end sm:pe-6">Penghasilan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {r.perTool.length === 0 ? (
                    <EmptyRow colSpan={3} loading={loading} empty="Belum ada penjualan Regular di bulan ini" />
                  ) : (
                    r.perTool.map((t) => (
                      <TableRow key={t.nama}>
                        <TableCell className="ps-4 font-medium text-foreground sm:ps-6">{t.nama}</TableCell>
                        <TableCell className="text-end">{t.licenses}</TableCell>
                        <TableCell className="pe-4 text-end sm:pe-6">{rupiah(t.income)}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardBox>
        </div>
      </div>
    </>
  );
}
