import { NextRequest } from "next/server";
import { admin } from "@/lib/supabase";
import { getToolFull } from "@/lib/store";
import { verifyHook } from "@/lib/hmac";
import { allow } from "@/lib/ratelimit";
import { clientIp } from "@/lib/auth";
import { fail, handlePublic, ok, readJson } from "@/lib/http";

// Webhook dari Apps Script saat pelanggan mendaftarkan HWID → panel ikut realtime.
// Endpoint publik, jadi: dibatasi laju per IP, wajib tanda tangan HMAC (token tool tidak ikut dikirim),
// stempel waktu ±5 menit (anti replay), dan semua kegagalan dijawab sama (tidak membocorkan apa pun).
export const POST = handlePublic(async (req: NextRequest) => {
  if (!(await allow(`hook:${clientIp(req)}`, 120, 60))) return fail("Terlalu banyak permintaan", 429);
  const b = await readJson(req);
  const toolId = String(b?.tool_id ?? "");
  const kode = String(b?.kode ?? "").toUpperCase();
  const hwid = String(b?.hwid ?? "").toUpperCase().slice(0, 80);
  const ts = Number(b?.ts);
  const sig = String(b?.sig ?? "");
  const bad = () => fail("Tidak diizinkan", 401);

  if (!/^[0-9a-f-]{36}$/i.test(toolId) || !/^[A-Z0-9-]{3,40}$/.test(kode) || !hwid) return bad();
  const tool = await getToolFull(toolId);
  if (!tool || !verifyHook(tool.token, toolId, String(b?.kode ?? ""), String(b?.hwid ?? ""), ts, sig)) return bad();

  const { error } = await admin().from("licenses").update({ hwid }).eq("tool_id", toolId).eq("kode", kode);
  if (error) console.error("[hook]", error.message);
  return ok();
});
