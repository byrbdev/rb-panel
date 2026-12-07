import { NextRequest, NextResponse } from "next/server";
import { GasError } from "./gas";
import { HttpError, requireAdmin, type Me } from "./auth";

export const ok = (data: Record<string, unknown> = {}, status = 200) =>
  NextResponse.json({ success: true, ...data }, { status, headers: { "Cache-Control": "no-store" } });

export const fail = (message: string, status = 400) =>
  NextResponse.json({ success: false, message }, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Bungkus handler admin: wajib login sebagai admin, error apa pun jadi JSON {success:false,message}.
 * Pesan error internal (SQL, stack) TIDAK dikirim ke browser — hanya dicatat di log server.
 */
export function handle<C = unknown>(fn: (req: NextRequest, ctx: C, me: Me) => Promise<NextResponse>) {
  return async (req: NextRequest, ctx: C): Promise<NextResponse> => {
    const t0 = Date.now();
    try {
      const me = await requireAdmin(req.method !== "GET" && req.method !== "HEAD");
      const tAuth = Date.now() - t0;
      const res = await fn(req, ctx, me);
      // Terlihat di DevTools → Network → Timing: berapa ms untuk auth vs pekerjaan data.
      res.headers.set("Server-Timing", `auth;dur=${tAuth}, work;dur=${Date.now() - t0 - tAuth}`);
      return res;
    } catch (err) {
      return toResponse(err);
    }
  };
}

/** Untuk endpoint publik (tanpa login) yang tetap butuh penanganan error seragam. */
export function handlePublic(fn: (req: NextRequest) => Promise<NextResponse>) {
  return async (req: NextRequest): Promise<NextResponse> => {
    try {
      return await fn(req);
    } catch (err) {
      return toResponse(err);
    }
  };
}

export function toResponse(err: unknown): NextResponse {
  if (err instanceof HttpError) return fail(err.message, err.status);
  if (err instanceof GasError) return fail(err.message, 502);
  console.error("[api]", err instanceof Error ? err.message : err);
  return fail("Terjadi kesalahan di server", 500);
}

export async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return null;
  try {
    const raw = await req.text();
    if (raw.length > 20_000) return null;
    const b = JSON.parse(raw);
    return b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
