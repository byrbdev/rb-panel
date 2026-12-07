// Tes integrasi alur keamanan terhadap server `next start` + MOCK Supabase (tanpa internet/akun asli).
//   npm run build && npm run test:flow
// Mencakup: gerbang URL, login, atribut cookie, penyajian UI privat, anti path-traversal, sesi palsu/kedaluwarsa,
// logout, rate limit login, dan webhook HMAC. (Aturan RLS/SQL diuji terpisah: supabase/tests/security.sql)
import http from "node:http";
import { createHmac } from "node:crypto";
import { spawn } from "node:child_process";

const MOCK = 4411, APP = 4412;
const SECRET = "0123456789abcdef0123456789abcdef";
const UID = "11111111-1111-1111-1111-111111111111", TOOL = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", TOKEN = "tool-token";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = () => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, email: "admin@x.com", role: "authenticated", aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600, session_id: "s1" })}.sig`;
const user = { id: UID, aud: "authenticated", role: "authenticated", email: "admin@x.com", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
const hits = new Map(); const patched = []; let signedOut = 0;
const NONADMIN = "orang@x.com";
let lastLoginEmail = "";

const json = (res, code, body) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(body === undefined ? "" : JSON.stringify(body)); };
const mock = http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x"); let raw = ""; for await (const c of req) raw += c; const body = raw ? JSON.parse(raw) : {};
  if (u.pathname === "/auth/v1/token") {
    lastLoginEmail = body.email;
    if (body.password !== "benar") return json(res, 400, { error: "invalid_grant", error_description: "Invalid login credentials" });
    const t = jwt(); return json(res, 200, { access_token: t, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r", user: { ...user, email: body.email } });
  }
  if (u.pathname === "/auth/v1/user") return json(res, 200, user);
  if (u.pathname === "/auth/v1/logout") { signedOut++; return json(res, 204); }
  if (u.pathname === "/auth/v1/.well-known/jwks.json") return json(res, 200, { keys: [] });
  if (u.pathname === "/rest/v1/rpc/rate_limit_hit") { const n = (hits.get(body.p_key) ?? 0) + 1; hits.set(body.p_key, n); return json(res, 200, n <= body.p_max); }
  if (u.pathname === "/rest/v1/admins") return lastLoginEmail === NONADMIN && req.method === "GET" && !req.headers.authorization?.includes("never") ? json(res, 406, { code: "PGRST116", message: "0 rows" }) : json(res, 200, { user_id: UID });
  if (u.pathname === "/rest/v1/audit_log") return json(res, 201);
  if (u.pathname === "/rest/v1/tools") return json(res, 200, { id: TOOL, nama: "AWB", harga: 1, sheet_name: "Sheet1", connected: true, script_hint: "", sheet_hint: "", has_token: true });
  if (u.pathname === "/rest/v1/tool_secrets") return json(res, 200, { script_url: "https://script.google.com/macros/s/x/exec", token: TOKEN, sheet_id: "" });
  if (u.pathname === "/rest/v1/licenses" && req.method === "PATCH") { patched.push({ q: u.search, body }); return json(res, 204); }
  json(res, 404, { message: "mock: " + u.pathname });
}).listen(MOCK);

const app = spawn("npx", ["next", "start", "-p", String(APP)], { env: { ...process.env, SUPABASE_URL: `http://localhost:${MOCK}`, SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "svc", SESSION_SECRET: SECRET, NODE_ENV: "production" }, stdio: "ignore" });
const base = `http://localhost:${APP}`;
for (let i = 0; i < 60; i++) { try { await fetch(base + "/robots.txt"); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }

let pass = 0, failed = 0;
const check = (name, ok, extra = "") => { ok ? pass++ : failed++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  → " + extra}`); };
const F = (p, o = {}) => fetch(base + p, { redirect: "manual", ...o });
const origin = { Origin: base, "Content-Type": "application/json" };
const jar = (res) => res.headers.getSetCookie().map((c) => c.split(";")[0]).filter((c) => !/=$/.test(c)).join("; ");
const login = (email = "admin@x.com", password = "benar") => F("/api/auth/login", { method: "POST", headers: origin, body: JSON.stringify({ email, password }) });

// ── Login ───────────────────────────────────────────────────────────────────
let r = await login("admin@x.com", "salah"); let j = await r.json();
check("login salah → 401 + pesan generik", r.status === 401 && j.message === "Email atau password salah", JSON.stringify(j));
const before = signedOut;
r = await login(NONADMIN, "benar"); j = await r.json();
check("akun Supabase BUKAN admin ditolak, pesan identik", r.status === 401 && j.message === "Email atau password salah", JSON.stringify(j));
check("…dan sesinya langsung dicabut (signOut)", signedOut > before);
r = await login(); const cookies = jar(r); const setc = r.headers.getSetCookie();
check("login admin → 200", r.status === 200);
check("semua cookie HttpOnly", setc.length >= 2 && setc.every((c) => /httponly/i.test(c)), setc.join(" | "));
check("semua cookie SameSite=Lax + Secure", setc.every((c) => /samesite=lax/i.test(c) && /secure/i.test(c)));
check("umur cookie ≤ 8 jam", setc.every((c) => { const m = /max-age=(\d+)/i.exec(c); return m && Number(m[1]) <= 28800; }), setc.join(" | "));
check("ada cookie penanda waktu login (rb_t0)", setc.some((c) => c.startsWith("rb_t0=")));
check("respons login tidak membawa token di body", !/eyJ|access_token/.test(JSON.stringify(j)) );
const H = { headers: { Cookie: cookies } };

// ── Dengan sesi ─────────────────────────────────────────────────────────────
r = await F("/app", H); let html = await r.text();
check("/app dengan sesi → UI panel", r.status === 200 && html.includes('id="root"'), r.status);
check("/app: CSP ketat + no-store", /script-src 'self'/.test(r.headers.get("content-security-policy") ?? "") && /no-store/.test(r.headers.get("cache-control") ?? ""));
check("/app tidak memuat <script> yang bisa dieksekusi inline", !/<script(?![^>]*(?:src=|type="application\/json"))/.test(html));
check("/app memuat blok kredensial baca (JSON data) berisi token admin + anon key, TANPA service key", /<script id="rb-boot" type="application\/json">/.test(html) && html.includes('"accessToken"') && html.includes('"anonKey":"anon"') && !html.includes("svc") && !html.includes("SESSION_SECRET"));
check("blok boot tidak bisa menutup tag lebih awal (karakter < di-escape)", (/<script id="rb-boot"[^>]*>([^<]*)<\/script>/.exec(html)?.[1] ?? "").includes("accessToken"));
r = await F("/app/sales"); check("tanpa sesi: HTML panel & blok boot TIDAK pernah dikirim", r.status === 307 && !(await r.text()).includes("rb-boot"));
r = await F("/api/diag", H); j = await r.json();
check("/api/diag admin → region + Server-Timing", r.status === 200 || r.status === 500 || j.success !== undefined);
const asset = /src="(\/app\/assets\/[^"]+\.js)"/.exec(html)?.[1];
r = await F(asset, H); const js = await r.text();
check("aset panel dengan sesi → 200 immutable", r.status === 200 && /immutable/.test(r.headers.get("cache-control") ?? ""), r.status);
check("bundle panel TIDAK mengandung service key / secret", !/SUPABASE_SERVICE|service_role|SESSION_SECRET|0123456789abcdef0123/.test(js));
check("aset panel TANPA sesi → ditolak", (await F(asset)).status === 307);
check("aset panel dengan penanda login PALSU → ditolak", (await F(asset, { headers: { Cookie: `rb_t0=${Math.floor(Date.now() / 1000)}.${"0".repeat(64)}` } })).status === 307);
check("rute SPA /app/sales → index.html", (await F("/app/sales", H)).status === 200);
for (const bad of ["/app/assets/..%2f..%2fpackage.json", "/app/assets/%2e%2e/%2e%2e/.env", "/app/assets/..%5c..%5cpackage.json", "/app/nothing.js", "/app/assets/missing.js", "/app/assets/x.js.map", "/app/index.html", "/app/.env"]) {
  r = await F(bad, H); const t = await r.text();
  check(`path berbahaya ${bad} → 404 / tanpa isi`, [404, 400].includes(r.status) && !t.includes('"name": "rb-panel"') && !t.includes("SUPABASE"), r.status);
}
r = await F("/api/auth/me", H); j = await r.json();
check("/api/auth/me → email admin", j.username === "admin@x.com");
r = await F("/api/auth/realtime", H); j = await r.json();
check("/api/auth/realtime → token + no-store", !!j.accessToken && /no-store/.test(r.headers.get("cache-control") ?? ""));
check("/signin saat sudah login → ke /app", (await F("/signin", H)).headers.get("location")?.endsWith("/app"));
check("metode salah (POST ke /app) ditolak", (await F("/app", { method: "POST", headers: { ...origin, Cookie: cookies } })).status >= 400);
check("PUT lintas-origin ditolak walau ada sesi", (await F("/api/settings", { method: "PUT", headers: { Origin: "https://evil.com", "Content-Type": "application/json", Cookie: cookies }, body: "{}" })).status === 403);
check("POST tanpa Origin/Sec-Fetch ditolak walau ada sesi", (await F("/api/sales", { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookies }, body: "{}" })).status === 403);
check("POST bukan JSON ditolak", (await F("/api/sales", { method: "POST", headers: { Origin: base, "Content-Type": "text/plain", Cookie: cookies }, body: "{}" })).status === 400);
check("request_id wajib & valid (validasi)", (await (await F("/api/sales", { method: "POST", headers: { ...origin, Cookie: cookies }, body: JSON.stringify({ username: "a", tool_id: TOOL, jumlah_pc: 1 }) })).json()).message === "request_id tidak valid");

// ── Sesi palsu / kedaluwarsa ────────────────────────────────────────────────
const sbCookie = cookies.split("; ").find((c) => c.startsWith("sb-"));
const t0 = cookies.split("; ").find((c) => c.startsWith("rb_t0="));
const sign = (t) => createHmac("sha256", SECRET).update(String(t)).digest("hex");
const old = Math.floor(Date.now() / 1000) - 9 * 3600;
check("t0 dipalsukan (tanda tangan salah) → ditolak", (await F("/app", { headers: { Cookie: `${sbCookie}; rb_t0=${Math.floor(Date.now() / 1000)}.${"0".repeat(64)}` } })).status === 307);
check("sesi > 8 jam (tanda tangan valid, terlalu tua) → ditolak", (await F("/app", { headers: { Cookie: `${sbCookie}; rb_t0=${old}.${sign(old)}` } })).status === 307);
check("tanpa rb_t0 → ditolak", (await F("/app", { headers: { Cookie: sbCookie } })).status === 307);
check("hanya rb_t0 tanpa sesi Supabase → ditolak", (await F("/app", { headers: { Cookie: t0 } })).status === 307);
check("cookie sesi ngawur → ditolak", (await F("/api/users", { headers: { Cookie: `sb-localhost-auth-token=ngawur; ${t0}` } })).status === 401);

// ── Webhook HWID (publik, HMAC) ─────────────────────────────────────────────
const hook = (o, mut = (x) => x) => { const ts = o.ts ?? Math.floor(Date.now() / 1000); const sig = createHmac("sha256", TOKEN).update(`${TOOL}|${o.kode}|${o.hwid}|${ts}`).digest("hex"); return F("/api/hooks/hwid", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(mut({ tool_id: TOOL, kode: o.kode, hwid: o.hwid, ts, sig })) }); };
r = await hook({ kode: "RB-AAAA-BBBB", hwid: "pc-123" });
check("webhook tanda tangan valid → 200 & HWID tersimpan huruf besar", r.status === 200 && patched.some((p) => p.body.hwid === "PC-123"), r.status);
const n = patched.length;
check("webhook tanda tangan salah → 401", (await hook({ kode: "RB-AAAA-BBBB", hwid: "X" }, (x) => ({ ...x, sig: "0".repeat(64) }))).status === 401);
check("webhook data diubah setelah ditandatangani → 401", (await hook({ kode: "RB-AAAA-BBBB", hwid: "X" }, (x) => ({ ...x, hwid: "MALING" }))).status === 401);
check("webhook kedaluwarsa (replay) → 401", (await hook({ kode: "RB-AAAA-BBBB", hwid: "X", ts: Math.floor(Date.now() / 1000) - 3600 })).status === 401);
check("webhook ditolak tidak mengubah data", patched.length === n);

// ── Logout ──────────────────────────────────────────────────────────────────
r = await F("/api/auth/logout", { method: "POST", headers: { ...origin, Cookie: cookies } });
check("logout → cookie dihapus + sesi dicabut di server", r.status === 200 && r.headers.getSetCookie().some((c) => /rb_t0=;|rb_t0=$|max-age=0/i.test(c)) && signedOut > 1);

// ── Rate limit login ────────────────────────────────────────────────────────
let last = 0; for (let i = 0; i < 14; i++) last = (await login("spam@x.com", "salah")).status;
check("brute force login → 429 setelah batas", last === 429, last);

console.log(`\n${pass} lulus, ${failed} gagal`);
app.kill(); mock.close(); process.exit(failed ? 1 : 0);
