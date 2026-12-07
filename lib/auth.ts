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

// Cache keanggotaan admin per instance (TTL singkat): menghemat satu query DB per request baca.
const adminCache = new Map<string, number>();
const ADMIN_TTL_MS = 30_000;

/**
 * Lapis kedua setelah proxy.
 *  - Baca (GET): tanda tangan token diverifikasi LOKAL (getClaims, tanpa round-trip) + cache admin 30 dtk.
 *  - Ubah data (strict): token dicek ke server Auth Supabase (menolak token yang sudah dicabut) dan
 *    keanggotaan admin dicek langsung ke database, tanpa cache.
 * Akun Supabase biasa TIDAK otomatis jadi admin (harus ada di tabel `admins`).
 */
export async function requireAdmin(strict = false): Promise<Me> {
  const sb = await sessionClient();
  let id = "";
  let email = "";
  if (strict) {
    const { data, error } = await sb.auth.getUser();
    if (error || !data.user) throw new HttpError("Unauthorized", 401);
    id = data.user.id;
    email = data.user.email ?? "";
  } else {
    const { data, error } = await sb.auth.getClaims();
    const c = data?.claims;
    if (error || !c?.sub) throw new HttpError("Unauthorized", 401);
    id = c.sub;
    email = typeof c.email === "string" ? c.email : "";
  }
  if (strict || (adminCache.get(id) ?? 0) < Date.now()) {
    const { data: row } = await admin().from("admins").select("user_id").eq("user_id", id).maybeSingle();
    if (!row) {
      adminCache.delete(id);
      throw new HttpError("Forbidden", 403);
    }
    adminCache.set(id, Date.now() + ADMIN_TTL_MS);
  }
  return { id, email };
}

/** IP klien. Di Vercel header ini diisi platform, bukan dari klien. */
export function clientIp(req: NextRequest | Request): string {
  const h = req.headers;
  return (h.get("x-vercel-forwarded-for") || h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0] || "unknown").trim();
}
