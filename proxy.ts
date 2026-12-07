import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { env } from "@/lib/env";
import { hardenCookie } from "@/lib/cookies";
import { T0_COOKIE, t0Valid } from "@/lib/t0";

// Penjaga SEMUA URL (deny-by-default). Tidak ada halaman/aset/API yang terbuka kecuali daftar putih di bawah:
//   /signin (+aset login yang kecil), /api/auth/login, /api/hooks/hwid (bertanda tangan), /favicon.svg, /favicon.ico, /apple-touch-icon.png, /robots.txt
// Selain itu wajib sesi login valid. Penanya tanpa sesi mendapat jawaban yang SAMA untuk path yang ada maupun
// tidak ada, jadi URL tidak bisa ditebak/di-scan dari luar.
const PUBLIC_EXACT = new Set(["/signin", "/favicon.svg", "/favicon.ico", "/apple-touch-icon.png", "/robots.txt", "/api/auth/login", "/api/hooks/hwid"]);
const PUBLIC_PREFIX = ["/signin/"];

function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).host === req.nextUrl.host;
    } catch {
      return false;
    }
  }
  // Tanpa Origin: hanya terima bila browser menegaskan same-origin.
  return req.headers.get("sec-fetch-site") === "same-origin";
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isApi = pathname.startsWith("/api/");
  const isPublic = PUBLIC_EXACT.has(pathname) || PUBLIC_PREFIX.some((p) => pathname.startsWith(p));

  // Anti-CSRF: request mutasi harus dari origin yang sama (webhook Apps Script dikecualikan: pakai HMAC).
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && pathname !== "/api/hooks/hwid" && !sameOrigin(req)) {
    return NextResponse.json({ success: false, message: "Origin tidak diizinkan" }, { status: 403 });
  }

  // Webhook & login tidak butuh sesi; aset halaman login juga tidak.
  if (isPublic && pathname !== "/signin" && !pathname.startsWith("/signin/")) return NextResponse.next();

  // Aset statis panel (JS/CSS/font ber-hash): cukup penanda login bertanda tangan (cookie rb_t0, murni hitungan lokal).
  // Menghindari verifikasi token penuh untuk puluhan berkas per halaman. Data sensitif tetap lewat /api (verifikasi penuh).
  if (pathname.startsWith("/app/assets/")) {
    return (await t0Valid(env.sessionSecret, req.cookies.get(T0_COOKIE)?.value)) ? NextResponse.next() : NextResponse.redirect(new URL("/signin", req.url));
  }

  // Verifikasi sesi (menyegarkan token bila perlu — pola resmi @supabase/ssr).
  let res = NextResponse.next({ request: req });
  let authed = false;
  try {
    const sb = createServerClient(env.supabaseUrl, env.anonKey, {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (list) => {
          for (const { name, value } of list) req.cookies.set(name, value);
          res = NextResponse.next({ request: req });
          for (const { name, value, options } of list) res.cookies.set(name, value, hardenCookie(options));
        },
      },
    });
    const { data } = await sb.auth.getClaims();
    authed = !!data?.claims?.sub && (await t0Valid(env.sessionSecret, req.cookies.get(T0_COOKIE)?.value));
  } catch {
    authed = false;
  }

  if (isPublic) {
    // Halaman login: kalau sudah masuk, lempar ke panel.
    return authed ? NextResponse.redirect(new URL("/app", req.url)) : res;
  }
  if (authed) {
    if (pathname === "/" || pathname === "/login" || pathname === "/admin") return NextResponse.redirect(new URL("/app", req.url));
    return res;
  }
  if (isApi) return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  return NextResponse.redirect(new URL("/signin", req.url));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
