import { createServerClient, type CookieOptions } from "@supabase/ssr";
import type { NextRequest, NextResponse } from "next/server";
import { env } from "./env";

// Modul ini aman dipakai di middleware (Edge) maupun route handler.
export const SESSION_MAX_AGE = 60 * 60 * 8; // 8 jam

/** Cookie sesi: httpOnly (tak terbaca JavaScript), Secure di production, umur dibatasi 8 jam. */
export function hardenCookie(options: CookieOptions = {}): CookieOptions {
  const asked = options.maxAge ?? SESSION_MAX_AGE;
  return { ...options, httpOnly: true, secure: env.isProd, sameSite: "lax", path: "/", maxAge: asked <= 0 ? 0 : Math.min(asked, SESSION_MAX_AGE) };
}

/** Klien Supabase yang menulis cookie sesi ke `res` (dipakai login/logout). */
export function responseClient(req: NextRequest, res: NextResponse) {
  return createServerClient(env.supabaseUrl, env.anonKey, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value, options } of list) res.cookies.set(name, value, hardenCookie(options));
      },
    },
  });
}
