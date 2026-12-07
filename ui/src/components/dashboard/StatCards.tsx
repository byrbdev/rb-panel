import type { ReactNode } from 'react';
import { IconCash, IconClockExclamation, IconUserCheck } from '@tabler/icons-react';
import CardBox from 'src/components/shared/CardBox';
import { Badge } from 'src/components/ui/badge';
import { Skeleton } from 'src/components/ui/skeleton';
import { number, rupiah } from 'src/lib/format';
import type { dashboardStats } from 'src/lib/stats';

type Stats = ReturnType<typeof dashboardStats>;

function Card({ label, value, icon, tone, loading, children }: { label: string; value: string; icon: ReactNode; tone: string; loading: boolean; children?: ReactNode }) {
  return (
    <CardBox>
      <div className="flex items-start gap-3 sm:gap-4 md:max-xl:flex-col md:max-xl:gap-3">
        <span className={`flex h-11 w-11 shrink-0 sm:h-12 sm:w-12 items-center justify-center rounded-full ${tone}`}>{icon}</span>
        <div className="min-w-0 flex-1 md:max-xl:w-full">
          <p className="text-sm text-muted-foreground">{label}</p>
          {loading ? <Skeleton className="mt-2 h-8 w-32" /> : <h3 className="mt-1 truncate text-xl font-semibold text-foreground sm:text-2xl">{value}</h3>}
          <div className="mt-2 text-xs text-muted-foreground">{loading ? <Skeleton className="h-4 w-24" /> : children}</div>
        </div>
      </div>
    </CardBox>
  );
}

export function StatCards({ stats, loading }: { stats: Stats | null; loading: boolean }) {
  const s = stats;
  const delta = s?.incomeDelta;
  return (
    <div className="grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-3">
      <Card label="Pendapatan Bulan ini" value={s ? rupiah(s.income) : ''} icon={<IconCash size={24} />} tone="bg-lightprimary text-primary" loading={loading}>
        {delta === null || delta === undefined ? (
          <span>Belum ada pembanding bulan lalu</span>
        ) : (
          <span className="flex items-center gap-2">
            <Badge variant={delta >= 0 ? 'lightSuccess' : 'lightError'}>
              {delta >= 0 ? '+' : ''}
              {delta}%
            </Badge>
            dari bulan lalu
          </span>
        )}
      </Card>
      <Card label="Total Users Aktif" value={s ? number(s.active) : ''} icon={<IconUserCheck size={24} />} tone="bg-lightsuccess text-success" loading={loading}>
        dari {s ? number(s.total) : 0} kode akses
      </Card>
      <Card label="User Expire" value={s ? number(s.expired) : ''} icon={<IconClockExclamation size={24} />} tone="bg-lighterror text-error" loading={loading}>
        {s ? number(s.soon) : 0} hampir expire (≤ 7 hari)
      </Card>
    </div>
  );
}
