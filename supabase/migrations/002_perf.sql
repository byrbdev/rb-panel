-- Optimasi performa (aman dijalankan berulang). Jalankan di SQL Editor.
create index if not exists licenses_seq_idx       on public.licenses (seq);
create index if not exists licenses_tool_kode_idx on public.licenses (tool_id, kode);
create index if not exists rate_limits_reset_idx  on public.rate_limits (reset_at);
analyze public.licenses;
analyze public.sales;

-- RLS: bungkus is_admin() dengan (select ...) agar dievaluasi SEKALI per query (InitPlan), bukan per baris.
-- Penting untuk tabel besar & Realtime. Hasil akses tidak berubah.
drop policy if exists admin_read on public.tools;
drop policy if exists admin_read on public.sales;
drop policy if exists admin_read on public.licenses;
drop policy if exists admin_read on public.settings;
create policy admin_read on public.tools    for select to authenticated using ((select public.is_admin()));
create policy admin_read on public.sales    for select to authenticated using ((select public.is_admin()));
create policy admin_read on public.licenses for select to authenticated using ((select public.is_admin()));
create policy admin_read on public.settings for select to authenticated using ((select public.is_admin()));
