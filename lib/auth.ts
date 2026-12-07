import { NextRequest } from "next/server";
import { admin, sessionClient } from "./supabase";

export class HttpError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export interface Me {
  id: string;
  email: string;
}

/**
 * Lapis kedua setelah middleware: verifikasi ke server Auth Supabase (menolak token yang sudah dicabut)
 * dan pastikan user terdaftar di tabel `admins`. Akun Supabase biasa TIDAK otomatis jadi admin.
 */
export async function requireAdmin(): Promise<Me> {
  const sb = await sessionClient();
  const { data, error } = await sb.auth.getUser();
  const user = data?.user;
  if (error || !user) throw new HttpError("Unauthorized", 401);
  const { data: row } = await admin().from("admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (!row) throw new HttpError("Forbidden", 403);
  return { id: user.id, email: user.email ?? "" };
}

/** IP klien. Di Vercel header ini diisi platform, bukan dari klien. */
export function clientIp(req: NextRequest | Request): string {
  const h = req.headers;
  return (h.get("x-vercel-forwarded-for") || h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0] || "unknown").trim();
}
