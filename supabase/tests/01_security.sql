-- Uji keamanan RLS/hak akses/transaksi. Jalankan di Postgres LOKAL (bukan di Supabase produksi):
--   psql -d testdb -f supabase/tests/00_harness_local_only.sql -f supabase/migrations/001_schema.sql -f supabase/tests/01_security.sql
-- Harapan: semua baris PASS, "RINGKAS: 36 lulus, 0 gagal".
\set ON_ERROR_STOP off
\pset tuples_only on
create temp table res(name text, ok boolean);
grant all on res to public;

-- data awal (superuser)
insert into auth.users(id,email) values ('11111111-1111-1111-1111-111111111111','admin@x.com'),('22222222-2222-2222-2222-222222222222','orang@x.com');
insert into admins(user_id) values ('11111111-1111-1111-1111-111111111111');
insert into tools(id,nama,harga) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','AWB',50000);
insert into tool_secrets(tool_id,script_url,token) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','https://script.google.com/macros/s/x/exec','SECRET');

create or replace function t(name text, sql text, expect_err boolean default false, expect_rows int default null) returns void language plpgsql as $$
declare n int; ok boolean;
begin
  begin
    if expect_rows is not null then execute 'select count(*) from (' || sql || ') q' into n; ok := (n = expect_rows);
    else execute sql; ok := not expect_err; end if;
  exception when others then ok := expect_err; end;
  insert into res values (name, ok);
end $$;
grant execute on function t(text,text,boolean,int) to public;

-- 1) anon
set role anon;
select t('anon: select tools ditolak',            'select * from tools', true);
select t('anon: select tool_secrets ditolak',     'select * from tool_secrets', true);
select t('anon: rate_limit_hit ditolak',          $$select rate_limit_hit('k',1,60)$$, true);
select t('anon: is_admin ditolak',                'select is_admin()', true);
reset role;

-- 2) authenticated BUKAN admin
set role authenticated; set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select t('non-admin: tools kosong (RLS)',         'select * from tools', false, 0);
select t('non-admin: sales kosong (RLS)',         'select * from sales', false, 0);
select t('non-admin: licenses kosong (RLS)',      'select * from licenses', false, 0);
select t('non-admin: insert tools ditolak',       $$insert into tools(nama) values ('hack')$$, true);
select t('non-admin: tool_secrets ditolak',       'select * from tool_secrets', true);
select t('non-admin: admins ditolak',             'select * from admins', true);
select t('non-admin: jadikan diri admin ditolak', $$insert into admins(user_id) values ('22222222-2222-2222-2222-222222222222')$$, true);
select t('non-admin: audit_log ditolak',          'select * from audit_log', true);
select t('non-admin: approve_sale ditolak',       $$select approve_sale(gen_random_uuid(),current_date,'u','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','AWB',1,'REGULAR',1,array['RB-AAAA-BBBB'],current_date)$$, true);
reset role; reset request.jwt.claim.sub;

-- 3) authenticated ADMIN: hanya baca
set role authenticated; set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select t('admin: select tools boleh',             'select * from tools', false, 1);
select t('admin: select settings boleh',          'select * from settings', false, 2);
select t('admin: insert tools ditolak',           $$insert into tools(nama) values ('x')$$, true);
select t('admin: update tools ditolak',           $$update tools set harga=1$$, true);
select t('admin: delete tools ditolak',           'delete from tools', true);
select t('admin: update settings ditolak',        $$update settings set value='1'$$, true);
select t('admin: tool_secrets TETAP ditolak',     'select * from tool_secrets', true);
select t('admin: rate_limits ditolak',            'select * from rate_limits', true);
select t('admin: panggil approve_sale ditolak',   $$select approve_sale(gen_random_uuid(),current_date,'u','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','AWB',1,'REGULAR',1,array['RB-AAAA-BBBB'],current_date)$$, true);
reset role; reset request.jwt.claim.sub;

-- 4) service_role: alur server
set role service_role;
select t('server: approve_sale 2 kode',           $$select approve_sale('99999999-9999-9999-9999-999999999999',current_date,'Budi','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','AWB',2,'REGULAR',100000,array['RB-AAAA-BBBB','RB-CCCC-DDDD'],current_date+30)$$);
select t('server: 2 license ikut tersimpan',      'select * from licenses', false, 2);
select t('server: request_id sama ditolak (idempotensi)', $$select approve_sale('99999999-9999-9999-9999-999999999999',current_date,'Budi','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','AWB',1,'REGULAR',1,array['RB-EEEE-FFFF'],current_date+30)$$, true);
select t('server: atomik — kode invalid membatalkan sale', $$select approve_sale(gen_random_uuid(),current_date,'Ani','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','AWB',2,'REGULAR',1,array['RB-GGGG-HHHH','kecil'],current_date+30)$$, true);
select t('server: sale gagal tidak meninggalkan sisa', 'select * from sales', false, 1);
select t('server: license gagal tidak meninggalkan sisa', 'select * from licenses', false, 2);
select t('server: kode dobel di tool sama ditolak', $$select approve_sale(gen_random_uuid(),current_date,'Ani','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','AWB',1,'REGULAR',1,array['RB-AAAA-BBBB'],current_date+30)$$, true);
select t('server: hapus tool yg punya kode ditolak (RESTRICT)', $$delete from tools where id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$$, true);
select t('server: hapus sale tidak menghapus license', $$delete from sales$$);
select t('server: license masih ada setelah sale dihapus', 'select * from licenses', false, 2);
select t('server: rate_limit hit 1 true',  $$select 1 where rate_limit_hit('k1',2,60)$$, false, 1);
select t('server: rate_limit hit 2 true',  $$select 1 where rate_limit_hit('k1',2,60)$$, false, 1);
select t('server: rate_limit hit 3 FALSE', $$select 1 where rate_limit_hit('k1',2,60)$$, false, 0);
select t('server: tool_secrets terbaca',   'select * from tool_secrets', false, 1);
reset role;

select case when ok then 'PASS  ' else 'FAIL  ' end || name from res order by ok, name;
select 'RINGKAS: ' || count(*) filter (where ok) || ' lulus, ' || count(*) filter (where not ok) || ' gagal' from res;
