import { NextRequest, NextResponse } from "next/server";
import { responseClient } from "@/lib/cookies";
import { T0_COOKIE } from "@/lib/t0";
import { handlePublic } from "@/lib/http";

export const POST = handlePublic(async (req: NextRequest) => {
  const res = NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
  try {
    await responseClient(req, res).auth.signOut(); // mencabut sesi di server Supabase + menghapus cookie
  } catch {
    // tetap hapus cookie lokal
  }
  res.cookies.set(T0_COOKIE, "", { path: "/", maxAge: 0 });
  for (const c of req.cookies.getAll()) if (c.name.startsWith("sb-")) res.cookies.set(c.name, "", { path: "/", maxAge: 0 });
  return res;
});
