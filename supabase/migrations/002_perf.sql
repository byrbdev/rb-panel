-- Optimasi performa (aman dijalankan berulang). Jalankan di SQL Editor.
create index if not exists licenses_seq_idx       on public.licenses (seq);
create index if not exists licenses_tool_kode_idx on public.licenses (tool_id, kode);
create index if not exists rate_limits_reset_idx  on public.rate_limits (reset_at);
analyze public.licenses;
analyze public.sales;
