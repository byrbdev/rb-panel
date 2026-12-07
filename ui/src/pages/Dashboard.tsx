import { useMemo } from 'react';
import { Link } from 'react-router';
import { IconRefresh } from '@tabler/icons-react';
import { StatCards } from 'src/components/dashboard/StatCards';
import { ChartCard } from 'src/components/dashboard/ChartCard';
import { NEW_USERS_LIMIT, NewUsersTable } from 'src/components/dashboard/NewUsersTable';
import { ErrorAlert, Notice, PageHeader } from 'src/components/shared/Common';
import { Button } from 'src/components/ui/button';
import { useAsync } from 'src/hooks/useAsync';
import { useRealtime } from 'src/hooks/useRealtime';
import { get } from 'src/lib/api';
import { number, todayIso } from 'src/lib/format';
import { dashboardStats, newUsersSeries, newestUsers, salesSeries } from 'src/lib/stats';
import type { SalesResponse, UsersResponse } from 'src/lib/types';

export default function Dashboard() {
  const usersQ = useAsync(() => get<UsersResponse>('/api/users'));
  const salesQ = useAsync(() => get<SalesResponse>('/api/sales'));
  useRealtime(['sales', 'licenses', 'tools'], () => {
    void usersQ.refresh();
    void salesQ.refresh();
  });
  const users = useMemo(() => usersQ.data?.users ?? [], [usersQ.data]);
  const sales = useMemo(() => salesQ.data?.sales ?? [], [salesQ.data]);
  const today = todayIso();

  const stats = useMemo(() => (usersQ.data && salesQ.data ? dashboardStats(users, sales, today) : null), [usersQ.data, salesQ.data, users, sales, today]);
  const refreshing = usersQ.loading || salesQ.loading;
  const reload = () => {
    void usersQ.reload();
    void salesQ.reload();
  };

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={usersQ.data ? `${usersQ.data.tools.length} tools · ${number(users.length)} kode akses` : 'Memuat data...'}
        actions={
          <>
            <Button asChild>
              <Link to="/sales?baru=1">Tambah Sales</Link>
            </Button>
            <Button variant="outline" size="icon" onClick={reload} disabled={refreshing} aria-label="Muat ulang">
              <IconRefresh className={refreshing ? 'animate-spin' : ''} />
            </Button>
          </>
        }
      />

      <ErrorAlert message={usersQ.error || salesQ.error} />
      {usersQ.data?.errors.length ? (
        <Notice tone="error">Gagal memuat user dari: {usersQ.data.errors.map((e) => `${e.nama} (${e.message})`).join(', ')}</Notice>
      ) : null}
      {usersQ.data?.notConnected.length ? (
        <Notice tone="warning">
          Belum dihubungkan ke spreadsheet: <strong>{usersQ.data.notConnected.map((t) => t.nama).join(', ')}</strong>.{' '}
          <Link to="/settings" className="font-medium underline">
            Buka Setting
          </Link>
        </Notice>
      ) : null}

      <div className="grid grid-cols-12 gap-6">
        <div className="col-span-12">
          <StatCards stats={stats} loading={!stats && !(usersQ.error || salesQ.error)} />
        </div>

        <div className="col-span-12 lg:col-span-6">
          <ChartCard
            testId="chart-sales"
            title="Penjualan"
            subtitle="Pendapatan tipe Regular"
            type="bar"
            color="primary"
            name="Pendapatan"
            loading={salesQ.loading && !salesQ.data}
            series={(r) => salesSeries(sales, r, today)}
          />
        </div>
        <div className="col-span-12 lg:col-span-6">
          <ChartCard
            testId="chart-users"
            title="Users Baru"
            subtitle="Kode akses baru per periode"
            type="area"
            color="secondary"
            name="User baru"
            loading={usersQ.loading && !usersQ.data}
            series={(r) => newUsersSeries(users, r, today)}
            formatY={(v) => String(Math.round(v))}
          />
        </div>

        <div className="col-span-12">
          <NewUsersTable users={newestUsers(users, NEW_USERS_LIMIT)} total={users.length} loading={usersQ.loading && !usersQ.data} />
        </div>
      </div>
    </>
  );
}
