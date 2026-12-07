import { NextRequest } from "next/server";
import { getToolFull, pingTool } from "@/lib/store";
import { assertAllowedUrl } from "@/lib/gas";
import { enforce } from "@/lib/ratelimit";
import { fail, handle, ok, readJson } from "@/lib/http";
import { cleanText } from "@/lib/util";

type Ctx = { params: Promise<{ id: string }> };

// Tes koneksi. Boleh membawa nilai baru (belum disimpan); yang kosong memakai nilai tersimpan.
export const POST = handle<Ctx>(async (req: NextRequest, { params }, me) => {
  await enforce(`test:${me.id}`, 20, 60);
  const { id } = await params;
  const b = (await readJson(req)) ?? {};
  const tool = await getToolFull(id);
  if (!tool) return fail("Tool tidak ditemukan", 404);

  const url = (typeof b.script_url === "string" && b.script_url.trim()) || tool.script_url;
  const token = (typeof b.token === "string" && b.token.trim()) || tool.token;
  const sheet = cleanText(b.sheet_name, 80) || tool.sheet_name;
  if (!url) return fail("URL Apps Script belum diisi");
  assertAllowedUrl(url);

  const r = await pingTool(url, token, sheet);
  if (!r.sheet_found) return fail(`Terhubung ke "${r.spreadsheet}", tapi tab "${r.sheet}" tidak ada`);
  return ok({ spreadsheet: r.spreadsheet, sheet: r.sheet, rows: r.rows });
});
