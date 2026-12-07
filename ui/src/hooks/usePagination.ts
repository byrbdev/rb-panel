import { useEffect, useMemo, useState } from 'react';

export function usePagination<T>(items: T[], perPage: number) {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(items.length / perPage));
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);
  const paged = useMemo(() => items.slice((page - 1) * perPage, page * perPage), [items, page, perPage]);
  return { page, setPage, totalPages, paged, from: items.length ? (page - 1) * perPage + 1 : 0, to: Math.min(page * perPage, items.length) };
}
