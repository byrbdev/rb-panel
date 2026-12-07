import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { responseClient, hardenCookie } from "@/lib/cookies";
import { admin } from "@/lib/supabase";
import { allow } from "@/lib/ratelimit";
import { audit } from "@/lib/audit";
import { clientIp } from "@/lib/auth";
import { env } from "@/lib/env";
import { T0_COOKIE, signT0 } from "@/lib/t0";
import { fail, readJson, handlePublic } from "@/lib/http";

const GENERIC = "Email atau password salah";

export const POST = handlePublic(async (req: NextRequest) => {
  const ip = clientIp(req);
  // Batas per-IP (semua percobaan) dan per-akun (anti tebak password dari banyak IP).
  if (!(await allow(`login:ip:${ip}`, 10, 600))) return fail("Terlalu banyak percobaan login. Coba lagi dalam 10 menit.", 429);

  const b = await readJson(req);
  const email = typeof b?.email === "string" ? b.email.trim().toLowerCase() : "";
  const password = typeof b?.password === "string" ? b.password : "";
  if (!email || !password || email.length > 254 || password.length > 200) return fail("Email dan password wajib diisi");

  const who = createHash("sha256").update(email).digest("hex").slice(0, 32);
  if (!(await allow(`login:acct:${who}`, 5, 600))) return fail("Terlalu banyak percobaan login. Coba lagi dalam 10 menit.", 429);

  const res = NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
  const sb = responseClient(req, res);
  const { data, error } = await sb.auth.signInWithPassword({ email, password });

  if (error || !data.user) {
    await audit(null, "login_failed", { who }, ip);
    return fail(GENERIC, 401);
  }

  // Akun Supabase yang bukan admin ditolak — pesan sama persis supaya tidak bisa dibedakan.
  const { data: row } = await admin().from("admins").select("user_id").eq("user_id", data.user.id).maybeSingle();
  if (!row) {
    await sb.auth.signOut();
    await audit(data.user.id, "login_denied_not_admin", {}, ip);
    return fail(GENERIC, 401);
  }

  res.cookies.set(T0_COOKIE, await signT0(env.sessionSecret), hardenCookie());
  await audit(data.user.id, "login_ok", {}, ip);
  return res;
});
