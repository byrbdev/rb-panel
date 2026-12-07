import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";

// Menyajikan UI panel dari folder PRIVAT `private-ui/` (bukan /public). Karena itu seluruh JavaScript panel
// hanya bisa diunduh oleh admin yang sedang login — pengunjung luar hanya mendapat halaman login kecil.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ROOT = path.join(process.cwd(), "private-ui");
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
};

const notFound = () => new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

// Berkas ber-hash tidak berubah selama deployment ini hidup → simpan di memori (hindari baca disk tiap request).
const memo = new Map<string, Buffer>();

async function read(rel: string): Promise<Buffer | null> {
  const hit = memo.get(rel);
  if (hit) return hit;
  const full = path.join(ROOT, rel);
  if (!full.startsWith(ROOT + path.sep)) return null; // anti path-traversal
  try {
    const buf = await readFile(full);
    if (memo.size < 200) memo.set(rel, buf);
    return buf;
  } catch {
    return null;
  }
}

export async function GET(_req: NextRequest, ctx: { params: Promise<{ path?: string[] }> }) {
  const segs = (await ctx.params).path ?? [];
  if (segs.some((s) => !s || s.startsWith(".") || /[\\\0:]/.test(s))) return notFound(); // titik-awal (.env, .., .git) tidak pernah dilayani
  const rel = segs.join("/");
  const ext = path.extname(rel).toLowerCase();

  // Berkas statis (aset ber-hash): sesi sudah dicek middleware.
  if (segs[0] === "assets") {
    const type = TYPES[ext];
    const buf = type ? await read(rel) : null;
    if (!buf) return notFound();
    return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": type, "Cache-Control": "private, max-age=31536000, immutable" } });
  }
  if (ext) return notFound(); // /app/apa-saja.ext selain aset → 404

  // Rute SPA (/app, /app/sales, ...) → index.html. Di sini cek admin sungguhan (bukan sekadar sesi valid).
  try {
    await requireAdmin(false);
  } catch {
    return NextResponse.redirect(new URL("/signin", _req.url));
  }
  const html = await read("index.html");
  if (!html) return new NextResponse("UI belum di-build (jalankan npm run build)", { status: 500 });
  return new NextResponse(new Uint8Array(html), { headers: { "Content-Type": TYPES[".html"], "Cache-Control": "no-store" } });
}
