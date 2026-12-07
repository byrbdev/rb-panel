# RB Panel — panel admin all-in-one

Next.js (Vercel) + Supabase (database, auth, realtime) + Apps Script (hanya kode akses). UI: TailwindAdmin (MIT).

**Mulai dari [docs/PANDUAN.md](docs/PANDUAN.md)** — setup Supabase, spreadsheet, Vercel, keamanan, checklist uji.

## Struktur
- `supabase/migrations/001_schema.sql` (skema + RLS + realtime), `002_perf.sql` (indeks). `supabase/tests/` — uji keamanan SQL (Postgres lokal).
- `proxy.ts` — gerbang semua URL (deny-by-default, CSRF, sesi).
- `app/api/*`, `lib/*` — API server (service_role hanya di sini).
- `app/app/[[...path]]/route.ts` — menyajikan UI panel privat (`private-ui/`) hanya untuk admin.
- `ui/` — frontend panel (Vite → `private-ui/`). `login/` — halaman login vanilla (Vite → `public/signin/`).
- `apps-script/Code.gs` — script spreadsheet tool.

## Perintah
`npm ci` · `npm test` (UI) · `npm run build` · `npm run test:flow` (tes alur keamanan, mock Supabase) · `npm run lint`

Dev lokal: salin `.env.example` → `.env.local`, isi, lalu `npm run dev`.
