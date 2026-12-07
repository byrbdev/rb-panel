-- ============================================================================
-- RB Panel — skema Supabase (jalankan SEKALI di SQL Editor, urut dari atas)
-- ============================================================================
-- Prinsip keamanan:
--   * Semua tabel RLS ON. Browser (role authenticated) HANYA boleh SELECT, dan hanya
--     bila user ada di tabel `admins`. Tidak ada policy INSERT/UPDATE/DELETE sama sekali:
--     semua penulisan lewat server Next.js memakai service_role.
--   * Rahasia (URL Apps Script + token) ada di `tool_secrets` -> tanpa grant/policy untuk
--     browser, jadi TIDAK PERNAH bisa dibaca dari browser/Realtime.
--   * Role anon tidak punya akses apa pun ke tabel/fungsi.
-- ============================================================================

create extension if not exists pgcrypto;

-- ── Admin ───────────────────────────────────────────────────────────────────
create table public.admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$ select exists (select 1 from public.admins a where a.user_id = auth.uid()) $$;

-- ── Tools ───────────────────────────────────────────────────────────────────
create table public.tools (
  id         uuid primary key default gen_random_uuid(),
  nama       text not null check (char_length(nama) between 1 and 60),
  harga      bigint not null default 0 check (harga between 0 and 1000000000),
  sheet_name text not null default 'Sheet1',
  connected  boolean not null default false,
  script_hint text not null default '',
  sheet_hint  text not null default '',
  has_token   boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index tools_nama_uq on public.tools (lower(nama));

-- Rahasia koneksi spreadsheet: hanya service_role.
create table public.tool_secrets (
  tool_id    uuid primary key references public.tools(id) on delete cascade,
  script_url text not null default '',
  token      text not null default '',
  sheet_id   text not null default ''
);

-- ── Sales ───────────────────────────────────────────────────────────────────
create table public.sales (
  id         uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,                 -- idempotensi: klik ganda tidak bikin dobel
  tanggal    date not null,
  username   text not null check (char_length(username) between 1 and 60),
  tool_id    uuid references public.tools(id) on delete set null,
  tool_nama  text not null,
  jumlah_pc  int  not null check (jumlah_pc between 1 and 50),
  tipe       text not null check (tipe in ('REGULAR','FREE')),
  total      bigint not null default 0 check (total between 0 and 10000000000),
  kode       text[] not null default '{}',
  expire     date not null,
  created_at timestamptz not null default now()
);
create index sales_created_idx on public.sales (created_at desc);

-- ── Licenses (kode akses) ───────────────────────────────────────────────────
create table public.licenses (
  id       uuid primary key default gen_random_uuid(),
  seq      bigint generated always as identity,    -- urutan masuk (tie-break "terbaru")
  tool_id  uuid not null references public.tools(id) on delete restrict,  -- tool tidak bisa dihapus selama masih punya kode
  sale_id  uuid references public.sales(id) on delete set null,
  kode     text not null check (kode ~ '^[A-Z0-9-]{3,40}$'),
  username text not null,
  mulai    date not null,
  expire   date not null,
  hwid     text not null default '-',
  status   text not null default 'AKTIF' check (status in ('AKTIF','NONAKTIF')),
  tipe     text not null default 'REGULAR' check (tipe in ('REGULAR','FREE','TRIAL')),
  daftar   date,
  created_at timestamptz not null default now(),
  unique (tool_id, kode)
);
create index licenses_tool_idx on public.licenses (tool_id);

-- ── Settings ────────────────────────────────────────────────────────────────
create table public.settings (
  key   text primary key,
  value text not null
);
insert into public.settings(key, value) values ('prefix','RB-'), ('durasi','30');

-- ── Audit & rate limit (hanya server) ───────────────────────────────────────
create table public.audit_log (
  id     bigint generated always as identity primary key,
  at     timestamptz not null default now(),
  actor  text,
  action text not null,
  detail jsonb,
  ip     text
);
create table public.rate_limits (
  key      text primary key,
  hits     int not null,
  reset_at timestamptz not null
);

-- Pembatas laju atomik. Mengembalikan TRUE bila request masih diizinkan.
create or replace function public.rate_limit_hit(p_key text, p_max int, p_window_seconds int)
returns boolean
language plpgsql security definer set search_path = public, pg_temp
as $$
declare r public.rate_limits;
begin
  delete from public.rate_limits where reset_at < now() - interval '1 hour';
  insert into public.rate_limits as t (key, hits, reset_at)
  values (p_key, 1, now() + make_interval(secs => p_window_seconds))
  on conflict (key) do update
    set hits     = case when t.reset_at < now() then 1 else t.hits + 1 end,
        reset_at = case when t.reset_at < now() then now() + make_interval(secs => p_window_seconds) else t.reset_at end
  returning * into r;
  return r.hits <= p_max;
end $$;

-- Setuju penjualan: sale + semua license dalam SATU transaksi (semua atau tidak sama sekali).
create or replace function public.approve_sale(
  p_request_id uuid, p_tanggal date, p_username text, p_tool_id uuid, p_tool_nama text,
  p_jumlah_pc int, p_tipe text, p_total bigint, p_kode text[], p_expire date
) returns public.sales
language plpgsql security definer set search_path = public, pg_temp
as $$
declare s public.sales; k text;
begin
  insert into public.sales (request_id, tanggal, username, tool_id, tool_nama, jumlah_pc, tipe, total, kode, expire)
  values (p_request_id, p_tanggal, p_username, p_tool_id, p_tool_nama, p_jumlah_pc, p_tipe, p_total, p_kode, p_expire)
  returning * into s;
  foreach k in array p_kode loop
    insert into public.licenses (tool_id, sale_id, kode, username, mulai, expire, hwid, status, tipe, daftar)
    values (p_tool_id, s.id, k, p_username, p_tanggal, p_expire, '-', 'AKTIF', p_tipe, p_tanggal);
  end loop;
  return s;
end $$;

-- ── Hak akses ───────────────────────────────────────────────────────────────
-- Cabut semua default Supabase, lalu beri seminimal mungkin.
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated, public;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

revoke all on all tables    in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated, public;
revoke all on all sequences in schema public from anon, authenticated;

grant usage on schema public to authenticated;
grant select on public.tools, public.sales, public.licenses, public.settings to authenticated;
grant execute on function public.is_admin() to authenticated;

grant all on all tables    in schema public to service_role;
grant all on all functions in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- ── RLS ─────────────────────────────────────────────────────────────────────
alter table public.admins       enable row level security;
alter table public.tools        enable row level security;
alter table public.tool_secrets enable row level security;
alter table public.sales        enable row level security;
alter table public.licenses     enable row level security;
alter table public.settings     enable row level security;
alter table public.audit_log    enable row level security;
alter table public.rate_limits  enable row level security;

-- Hanya SELECT, hanya admin. (admins/tool_secrets/audit_log/rate_limits: tanpa policy = tertutup.)
create policy admin_read on public.tools    for select to authenticated using (public.is_admin());
create policy admin_read on public.sales    for select to authenticated using (public.is_admin());
create policy admin_read on public.licenses for select to authenticated using (public.is_admin());
create policy admin_read on public.settings for select to authenticated using (public.is_admin());

-- ── Realtime ────────────────────────────────────────────────────────────────
-- Realtime menghormati RLS: event hanya sampai ke admin yang login.
alter publication supabase_realtime add table public.tools, public.sales, public.licenses, public.settings;
