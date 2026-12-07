import type { ReactNode } from 'react';
import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react';
import { Badge } from 'src/components/ui/badge';
import { Button } from 'src/components/ui/button';
import { Alert, AlertDescription } from 'src/components/ui/alert';
import { Skeleton } from 'src/components/ui/skeleton';
import { TableCell, TableRow } from 'src/components/ui/table';
import { STATUS_LABEL, statusKind, tipeLabel } from 'src/lib/format';
import type { License } from 'src/lib/types';

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground sm:text-2xl">{title}</h1>
        {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 sm:shrink-0">{actions}</div>}
    </div>
  );
}

export function ErrorAlert({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <Alert variant="lighterror" className="mb-4">
      <AlertDescription className="text-error">{message}</AlertDescription>
    </Alert>
  );
}

export function Notice({ tone, children }: { tone: 'warning' | 'error'; children: ReactNode }) {
  return (
    <Alert variant={tone === 'error' ? 'lighterror' : 'lightwarning'} className="mb-4 py-3 text-sm">
      {children}
    </Alert>
  );
}

export function EmptyRow({ colSpan, loading, empty }: { colSpan: number; loading?: boolean; empty: string }) {
  return (
    <TableRow>
      <TableCell colSpan={colSpan} className="py-10 text-center text-muted-foreground">
        {loading ? 'Memuat...' : empty}
      </TableCell>
    </TableRow>
  );
}

export function SkeletonRows({ rows, cols }: { rows: number; cols: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <TableRow key={r}>
          {Array.from({ length: cols }, (_, c) => (
            <TableCell key={c} className="sk">
              <Skeleton className="h-4 w-full max-w-[140px] max-md:mx-auto" />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}

export function TipeBadge({ tipe }: { tipe: string }) {
  return <Badge variant={String(tipe).toUpperCase() === 'REGULAR' ? 'lightPrimary' : 'gray'}>{tipeLabel(tipe)}</Badge>;
}

export function StatusBadge({ user }: { user: License }) {
  const k = statusKind(user);
  const variant = k === 'aktif' ? 'lightSuccess' : k === 'expired' ? 'lightWarning' : 'gray';
  return <Badge variant={variant}>{STATUS_LABEL[k]}</Badge>;
}

export function Pagination({ page, totalPages, from, to, total, onPage }: { page: number; totalPages: number; from: number; to: number; total: number; onPage: (p: number) => void }) {
  if (total === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-ld px-4 py-3 text-sm sm:px-6">
      <span className="text-muted-foreground">
        {from}–{to} dari {total}
      </span>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" className="h-10 w-10 p-0 sm:h-9 sm:w-auto sm:px-3" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Halaman sebelumnya">
          <IconChevronLeft size={16} />
        </Button>
        <span className="min-w-[64px] text-center text-muted-foreground">
          {page} / {totalPages}
        </span>
        <Button variant="outline" size="sm" className="h-10 w-10 p-0 sm:h-9 sm:w-auto sm:px-3" disabled={page >= totalPages} onClick={() => onPage(page + 1)} aria-label="Halaman berikutnya">
          <IconChevronRight size={16} />
        </Button>
      </div>
    </div>
  );
}
