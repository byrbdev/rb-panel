import { lazy, Suspense, useState } from 'react';
import CardBox from 'src/components/shared/CardBox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from 'src/components/ui/select';
import { Skeleton } from 'src/components/ui/skeleton';
import { RANGE_LABEL, type Range } from 'src/lib/stats';

interface Props {
  title: string;
  subtitle: string;
  type: 'bar' | 'area';
  color: 'primary' | 'secondary';
  name: string;
  loading: boolean;
  series: (range: Range) => { labels: string[]; values: number[] };
  formatY?: (v: number) => string;
  formatTip?: (v: number) => string;
  testId: string;
}

// ApexCharts ±600 KB: dimuat terpisah supaya kartu & tabel langsung tampil tanpa menunggu grafik.
const ChartBox = lazy(() => import('src/components/shared/ChartBox'));

export function ChartCard({ title, subtitle, type, color, name, loading, series, formatY, formatTip, testId }: Props) {
  const [range, setRange] = useState<Range>('6m');
  const { labels, values } = series(range);
  return (
    <CardBox className="h-full" >
      <div className="mb-4 flex items-center justify-between gap-3" data-testid={testId}>
        <div>
          <h5 className="card-title">{title}</h5>
          <p className="text-sm font-normal text-muted-foreground">{subtitle}</p>
        </div>
        <Select value={range} onValueChange={(v) => setRange(v as Range)}>
          <SelectTrigger className="w-[120px]" aria-label={`Rentang ${title}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(RANGE_LABEL) as Range[]).map((r) => (
              <SelectItem key={r} value={r}>
                {RANGE_LABEL[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {loading ? <Skeleton className="h-[280px] w-full" /> : (
        <Suspense fallback={<Skeleton className="h-[280px] w-full" />}>
          <ChartBox type={type} color={color} name={name} labels={labels} values={values} formatY={formatY} formatTip={formatTip} />
        </Suspense>
      )}
    </CardBox>
  );
}
