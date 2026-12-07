import { Link } from 'react-router';
import CardBox from 'src/components/shared/CardBox';
import { EmptyRow, SkeletonRows, StatusBadge, TipeBadge } from 'src/components/shared/Common';
import { Button } from 'src/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from 'src/components/ui/table';
import { fmtDate } from 'src/lib/format';
import type { License } from 'src/lib/types';

export const NEW_USERS_LIMIT = 5;

export function NewUsersTable({ users, loading, total }: { users: License[]; loading: boolean; total: number }) {
  return (
    <CardBox className="p-0">
      <div className="flex items-center justify-between gap-3 px-6 pt-6">
        <div>
          <h5 className="card-title">User Baru</h5>
          <p className="text-sm font-normal text-muted-foreground">{NEW_USERS_LIMIT} kode akses terbaru dari semua tools</p>
        </div>
        <Button asChild variant="lightprimary" size="sm">
          <Link to="/users">Lihat semua{total > NEW_USERS_LIMIT ? ` (${total})` : ''}</Link>
        </Button>
      </div>
      <div className="mt-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="ps-6">Nama</TableHead>
              <TableHead>Kode Akses</TableHead>
              <TableHead>Tanggal</TableHead>
              <TableHead>Expire</TableHead>
              <TableHead>Tipe</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <SkeletonRows rows={NEW_USERS_LIMIT} cols={6} />
            ) : users.length === 0 ? (
              <EmptyRow colSpan={6} empty="Belum ada user" />
            ) : (
              users.map((u) => (
                <TableRow key={u.tool_id + u.kode}>
                  <TableCell className="ps-6">
                    <div className="font-medium text-foreground">{u.username}</div>
                    <div className="text-xs text-muted-foreground">{u.tool_nama}</div>
                  </TableCell>
                  <TableCell>
                    <code className="text-sm">{u.kode}</code>
                  </TableCell>
                  <TableCell>{fmtDate(u.mulai)}</TableCell>
                  <TableCell>{fmtDate(u.expire)}</TableCell>
                  <TableCell>
                    <TipeBadge tipe={u.tipe} />
                  </TableCell>
                  <TableCell>
                    <StatusBadge user={u} />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </CardBox>
  );
}
