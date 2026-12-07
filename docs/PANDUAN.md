# Panduan RB Panel — Supabase + Spreadsheet + Vercel

## 1. Cara kerja

```
Browser ──(cookie httpOnly)──► Next.js di Vercel ──► Supabase (semua data, auth, realtime)
                                       └──► Apps Script spreadsheet tool (HANYA kode akses)
```

- **Supabase** = database panel: Tools, Sales, User/kode akses, Setting, akun login (Supabase Auth).
- **Setuju penjualan**: kode dibuat → **ditulis ke spreadsheet dulu** → baru Sales + User disimpan ke Supabase (satu transaksi).
  Spreadsheet gagal → tidak ada yang tersimpan. Supabase gagal → kode di spreadsheet dibatalkan otomatis.
  Klik ganda/retry aman (`request_id`), tidak membuat penjualan dobel.
- **Realtime**: halaman berubah sendiri saat data berubah (Sales, User, Tools, Dashboard, Laporan) tanpa refresh.
- **Spreadsheet** tetap dibaca aplikasi tool pelanggan, jadi **setiap perubahan di halaman User** (perpanjang, nonaktif/aktif, reset HWID, edit, hapus)
  **wajib ditulis ke spreadsheet dulu**, baru Supabase. Spreadsheet gagal → perubahan dibatalkan (data tetap konsisten).
  Bila baris kodenya sudah tidak ada di spreadsheet, database tetap diperbarui dan muncul peringatan.
- **HWID** didaftarkan pelanggan langsung ke spreadsheet. Agar tampil di panel: isi `PANEL_URL`+`TOOL_ID` (langkah 5) → realtime,
  dan/atau klik **Sinkron spreadsheet** di halaman User.

## 2. Supabase

1. supabase.com → **New project** (pilih region terdekat, mis. Singapore). Simpan database password.
2. **SQL Editor** → New query → tempel isi `supabase/migrations/001_schema.sql` → **Run**. (Sekali saja.)
3. **Authentication → Sign In / Providers → Email**: **matikan “Allow new users to sign up”** (WAJIB), matikan magic link/OTP bila tidak dipakai.
   Provider lain biarkan mati.
4. **Authentication → Users → Add user → Create new user**: isi email + password kuat (≥ 16 karakter), centang *Auto Confirm User*.
5. Jadikan admin (SQL Editor):
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'email-kamu@contoh.com';
   ```
   Tanpa baris ini akun **tidak bisa login** walau password benar.
6. **Authentication → Policies/Settings** (bila ada di plan-mu): *Time-box user sessions* & *Inactivity timeout* sebagai lapis tambahan
   (panel sudah membatasi 8 jam sendiri).
7. **Database → Replication**: pastikan tabel `tools, sales, licenses, settings` aktif (migrasi sudah mendaftarkan).
8. **Project Settings → API**: catat `Project URL`, `anon` key, dan `service_role` key (Reveal).
   - Bila memakai **JWT Signing Keys** baru (default proyek baru): tidak perlu apa-apa.
9. (Disarankan) **Authentication → Multi-Factor**: aktifkan TOTP untuk akun admin.

## 3. Spreadsheet tiap tool

1. Buka spreadsheet tool → **Extensions → Apps Script** → hapus isi → tempel `apps-script/Code.gs`.
   Header baris 1 sheet kode: `kode | username | mulai | expire | hwid | status | tipe | tgl_daftar`.
2. **Project Settings → Script properties → Add**:
   - `TOKEN` = string acak ≥ 32 karakter (`openssl rand -hex 32`). Catat; dipakai di panel.
   - `SHEET_NAME` = nama tab bila bukan `Sheet1` (opsional).
   - `LOCK_HWID` = `1` bila kode terikat ke satu perangkat dan tak boleh ditimpa pelanggan (opsional).
3. **Deploy → New deployment → Web app** → *Execute as*: **Me**, *Who has access*: **Anyone** → Deploy → izinkan akses → salin URL `/exec`.
   - Versi lama script tanpa `TOKEN` membiarkan siapa pun yang tahu URL menambah/menghapus kode. Versi ini **menolak** semuanya bila TOKEN kosong.
4. Ulangi untuk setiap tool (spreadsheet berbeda → deployment berbeda → TOKEN berbeda).
5. Opsional (HWID realtime) — setelah langkah 6 & 7 di bawah selesai: tambah `PANEL_URL` = `https://NAMA-APP.vercel.app`
   dan `TOOL_ID` (tampil di dialog **Setting → Hubungkan**). Lalu jalankan fungsi apa saja sekali dari editor (mis. `ping_`) dan
   setujui izin “connect to an external service”, kemudian **Deploy → Manage deployments → Edit → New version**.

## 4. Vercel

1. Push proyek ke GitHub (private). `.env*` sudah di `.gitignore`.
2. vercel.com → **Add New → Project** → import repo. Framework: Next.js (otomatis). `vercel.json` sudah mengatur
   `npm ci --ignore-scripts` (tidak menjalankan skrip install paket pihak ketiga).
3. **Environment Variables** (Production, tandai *Sensitive* untuk kunci):

   | Nama | Isi |
   |---|---|
   | `SUPABASE_URL` | Project URL |
   | `SUPABASE_ANON_KEY` | anon key |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role key |
   | `SESSION_SECRET` | `openssl rand -hex 32` |

   `SUPABASE_URL` dipakai saat build untuk aturan CSP — isi **sebelum** deploy pertama (ubah nilai = redeploy).
4. **Deploy** → buka `https://NAMA-APP.vercel.app` → otomatis ke `/signin`.
5. Region fungsi: Settings → Functions → pilih Singapore (`sin1`) agar dekat Supabase.

## 5. Hubungkan spreadsheet di panel

1. Login → **Tools** → tambah tool + harga.
2. **Setting → Koneksi Spreadsheet Tools → Hubungkan** pada tool: tempel URL `/exec` + TOKEN (+ nama tab bila bukan Sheet1) → simpan → **Tes** harus “Tersambung”.
3. Data lama? Halaman **User → Sinkron spreadsheet** mengimpor semua kode yang sudah ada di spreadsheet ke Supabase (tidak menghapus apa pun).
4. Coba **Sales → Tambah Sales → Setuju**: kode muncul di spreadsheet **dan** di halaman User/Sales; buka panel di dua tab untuk melihat realtime.

## 6. Hardening Vercel (disarankan, dashboard)

- **Settings → Security → Vercel Firewall → Rate limiting**: aturan per-IP untuk path `/api/*` (mis. 120 req/menit) dan `/signin` (30/menit).
  App sudah membatasi login (10/10 menit per IP, 5/10 menit per akun) dan aksi sensitif lewat database, tapi firewall menahan banjir request sebelum menyentuh fungsi.
- Aktifkan **Attack Challenge Mode** bila sedang diserang.
- **Deployment Protection** untuk preview deployment (jangan biarkan preview publik memakai env production — pakai Supabase project terpisah untuk preview).
- Domain sendiri (opsional): lebih tidak mudah ditebak dibanding `*.vercel.app`.

## 7. Model keamanan (apa yang dijaga, dan batasannya)

**Sudah ada**
- Semua URL **deny-by-default** (`proxy.ts`): tanpa sesi → `/api/*` 401, halaman → `/signin`; path ada/tidak ada dijawab sama, jadi URL tidak bisa di-scan.
- Login lewat server; cookie `httpOnly`+`Secure`+`SameSite=Lax`, umur absolut 8 jam (ditandatangani HMAC), token disegarkan otomatis. Pesan gagal login seragam;
  rate limit per IP dan per akun di Postgres; akun Supabase yang bukan admin ditolak dan sesinya dicabut.
- **Bundle panel tidak publik**: JS panel disajikan hanya ke admin login (`private-ui/`). Pengunjung luar hanya menerima halaman login ±1,6 KB tanpa framework.
- Bundle JavaScript **tidak berisi** URL/kunci apa pun. Kredensial baca (URL, anon key, token admin ±1 jam) hanya dikirim ke admin yang sudah login — disematkan di HTML halaman (blok JSON, bukan skrip) — dan hanya hidup di memori.
- **RLS**: browser hanya boleh `SELECT`, hanya untuk admin; tak ada policy tulis. `tool_secrets` (URL Apps Script + token) tidak punya akses browser sama sekali.
  Semua penulisan lewat server (service_role). Teruji di `supabase/tests/01_security.sql` (36 cek).
- Header: CSP ketat (`script-src 'self'`, tanpa inline/eval/CDN), HSTS, `X-Frame-Options: DENY`, COOP/CORP, Referrer `no-referrer`, tanpa `X-Powered-By`, tanpa sourcemap.
- Anti-CSRF: mutasi wajib same-origin + JSON. Anti-SSRF: URL Apps Script hanya `https://script.google.com`.
- Error internal tidak dikirim ke browser. Aktivitas admin dicatat di tabel `audit_log`.
- Dependensi dipin versi persis, install tanpa skrip, `npm audit` 0 kerentanan saat ini.

**Batasan yang jujur**
- Tab *Network* browser **selalu** menampilkan request milik pemakainya sendiri — itu tidak bisa dicegah. Yang dijaga: tanpa login tidak ada yang bisa
  dilihat/ditembak, dan dengan login pun hanya admin yang bisa baca (RLS) / menulis (server).
- JavaScript yang sampai ke browser admin pada akhirnya bisa dibaca (hanya diminify). Karena itu **tidak ada rahasia dan tidak ada logika bisnis penentu keamanan di sisi browser**.
  Mencegah “reverse engineering” 100% mustahil; yang dilakukan adalah memastikan hasilnya tidak berguna bagi penyerang.
- Pembacaan data dan Realtime berjalan langsung browser → Supabase dengan token admin ±1 jam (dibatasi RLS: hanya SELECT, hanya admin; semua penulisan tetap lewat server). Bila laptop admin terkena malware, token itu bisa dicuri — pakai MFA, perangkat bersih.
- TOKEN Apps Script dikirim sebagai parameter URL (batasan Apps Script GET). Jangan bagikan URL log Google; ganti TOKEN berkala.
  `register_hwid` tetap terbuka (dibutuhkan aplikasi pelanggan); pakai `LOCK_HWID=1` agar tidak bisa menimpa HWID.
- Pengujian di sini memakai Postgres lokal + mock Supabase. Realtime dan koneksi nyata ke Supabase/Apps Script/Vercel
  **belum bisa saya uji** — lakukan checklist langkah 8.

## 8. Checklist uji setelah deploy

1. Buka `https://APP/api/users` tanpa login → harus `401`. Buka `https://APP/app` → harus pindah ke `/signin`.
2. Login dengan akun admin → masuk. Login dengan akun Supabase yang **tidak** ada di `admins` → harus gagal dengan pesan sama.
3. Tab Network saat belum login: hanya `signin` (HTML, ±2 KB JS/CSS). Tidak ada URL/kunci Supabase di sana.
4. Setuju satu penjualan → cek spreadsheet (kode baru), halaman User & Sales (muncul sendiri di tab kedua tanpa refresh).
5. Matikan sementara URL Apps Script (ubah TOKEN) → Setuju harus gagal **dan** tidak ada Sales/User baru.
6. Daftarkan HWID dari tool pelanggan → muncul di panel (bila `PANEL_URL`/`TOOL_ID` diisi) atau setelah **Sinkron**.
7. Di Supabase SQL Editor: `select * from audit_log order by id desc limit 20;` → aktivitas tercatat.
8. Bila Realtime tak jalan: Database → Replication harus memuat 4 tabel; Network → WS ke `…supabase.co/realtime` harus status 101.

## 9. Operasional

- Tambah admin: buat user di Supabase Auth → `insert into admins …` (langkah 2.5). Cabut: `delete from admins where user_id = '…'` + hapus user.
- Ganti password/ganti TOKEN: ubah di Supabase / Script properties + **Setting → Hubungkan** (isi token baru).
- Backup: Supabase → Database → Backups (plan berbayar harian) atau `pg_dump` berkala. Spreadsheet = salinan kode akses.
- Rotasi `SESSION_SECRET` = semua admin harus login ulang.
- Tes lokal: `npm ci && npm test && npm run build && npm run test:flow`.

## 10. Performa (sudah dioptimasi) & pemecahan masalah

**Wajib dilakukan setelah update ini**
1. Supabase → SQL Editor → jalankan `supabase/migrations/002_perf.sql` (indeks; aman diulang).
2. **Region Vercel = region Supabase.** `vercel.json` sudah memuat `"regions": ["sin1"]` (Singapore). Cek region Supabase-mu di
   Project Settings → General. Bila bukan Singapore, ubah `sin1` ke region Vercel terdekat dengan Supabase-mu (mis. `bom1`, `hnd1`, `iad1`, `fra1`).
   Beda benua = tiap query tambah ±200–300 ms — ini penyebab lemot nomor satu.
3. Tempel ulang `apps-script/Code.gs` (atau `Code-AWB-gabungan.gs` untuk tool AWB), simpan, lalu **Deploy → Manage deployments → pensil → Versi baru → Deploy**
   (URL tidak berubah). Versi baru menulis banyak kode dalam satu panggilan dan mencari baris lebih cepat. Bila script belum diperbarui, panel tetap jalan (otomatis jalur lama, lebih lambat).

**Yang berubah**
- Halaman tidak lagi memuat ulang dari nol: data di-cache, pindah halaman instan; data diperbarui diam-diam di belakang.
- Aksi (perpanjang, nonaktif, reset HWID, edit, hapus) tampil **seketika**; bila server menolak, otomatis dikembalikan + pesan error.
  Penyimpanan tetap spreadsheet → Supabase. Setuju penjualan masih menunggu Apps Script (±1–3 detik, tidak bisa dihilangkan) tapi kini satu panggilan untuk semua PC.
- Realtime menerapkan perubahan per-baris (tanpa muat ulang tabel). Titik **Live** di header: hijau = tersambung, kuning = menyambung, merah = putus
  (otomatis menyambung ulang + memuat ulang tiap 20 dtk selama putus).
- Kode grafik (±600 KB) dan klien Realtime (±220 KB) dimuat belakangan; halaman lain di-prefetch saat idle.
- Server: verifikasi login lokal untuk request baca, query dijalankan paralel, catatan audit setelah respons, aset statis tanpa verifikasi penuh.

**HWID tidak muncul otomatis di panel?** Ada dua jalur; keduanya sekarang aktif:
1. *Webhook* (instan): Script properties `PANEL_URL` (mis. `https://nama-app.vercel.app`, tanpa garis miring di akhir), `TOOL_ID` (dialog Setting → Hubungkan), `TOKEN`.
   Lalu di editor Apps Script pilih fungsi **`testPanelHook`** → **Run** → setujui izin “connect to an external service” → lihat Execution log:
   `✅ Panel terjangkau` = siap. **Lalu deploy Versi baru** (izin baru tidak aktif sebelum redeploy). Kegagalan webhook tercatat di Apps Script → Executions.
2. *Sinkron otomatis* (≤ 60 detik): saat panel terbuka, tiap ±60 detik server menyalin perubahan spreadsheet (HWID, status, expire, dst.) ke Supabase. Tidak perlu pengaturan apa pun.
   Tombol **Sinkron spreadsheet** di halaman User = jalankan sekarang.

**Masih terasa lambat?** Buka DevTools → Network, klik satu request `/api/...`, lihat *Waiting for server response*:
> 800 ms hampir pasti beda region (langkah 2); 200–500 ms normal untuk Apps Script; Supabase *Free* yang lama tidak dipakai bisa lambat di query pertama.

### Optimasi lanjutan (pembacaan langsung)
- **Data dibaca langsung browser → Supabase** (tanpa fungsi Vercel). Tidak ada cold start / verifikasi server untuk muat data; jarak Indonesia → Singapore biasanya 30–80 ms.
  Bila jalur ini gagal, panel otomatis memakai endpoint `/api/*` lama. Penulisan data (Setuju, edit, hapus, dll.) tetap lewat server karena harus ke spreadsheet.
- Jalankan lagi `supabase/migrations/002_perf.sql` (sudah diperbarui): kebijakan RLS kini dievaluasi sekali per query, bukan per baris. Aman diulang.
- **Setting → Diagnostik kecepatan → Tes kecepatan**: menampilkan waktu browser→Supabase, browser→Vercel, Vercel→Supabase, dan region fungsi.
  Contoh baca hasil: bila "Vercel → Supabase" > 150 ms, region Vercel ≠ region Supabase (ubah `regions` di `vercel.json`).
- Tiap API admin menyertakan header `Server-Timing` (DevTools → Network → klik request → tab Timing): `auth` = verifikasi, `work` = kerja data.
- Fungsi aksi tulis dihangatkan di belakang layar saat panel dibuka, jadi tombol pertama tidak kena cold start.
