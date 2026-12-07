import { NextRequest } from "next/server";
import { deleteTool, getTool, updateTool } from "@/lib/store";
import { assertAllowedUrl } from "@/lib/gas";
import { audit } from "@/lib/audit";
import { fail, handle, ok, readJson } from "@/lib/http";
import { cleanText, toInt } from "@/lib/util";

type Ctx = { params: Promise<{ id: string }> };

export const PUT = handle<Ctx>(async (req: NextRequest, { params }, me) => {
  const { id } = await params;
  const b = await readJson(req);
  if (!b) return fail("Body tidak valid");
  if (!(await getTool(id))) return fail("Tool tidak ditemukan", 404);

  const patch: Parameters<typeof updateTool>[1] = {};
  if (b.nama !== undefined) {
    const nama = cleanText(b.nama, 60);
    if (!nama) return fail("Nama tool wajib diisi");
    patch.nama = nama;
  }
  if (b.harga !== undefined) {
    const harga = toInt(b.harga);
    if (harga === null || harga < 0 || harga > 1_000_000_000) return fail("Harga tidak valid");
    patch.harga = harga;
  }
  // Koneksi spreadsheet. Field kosong = pertahankan nilai tersimpan (rahasia tidak pernah dikirim balik ke browser).
  if (typeof b.script_url === "string" && b.script_url.trim()) {
    const url = b.script_url.trim();
    assertAllowedUrl(url);
    patch.script_url = url;
  }
  if (typeof b.token === "string" && b.token.trim()) patch.token = b.token.trim().slice(0, 200);
  if (typeof b.sheet_id === "string" && b.sheet_id.trim()) patch.sheet_id = cleanText(b.sheet_id, 120);
  if (typeof b.sheet_name === "string" && b.sheet_name.trim()) patch.sheet_name = cleanText(b.sheet_name, 80);
  if (b.disconnect === true) patch.disconnect = true;

  if (!Object.keys(patch).length) return fail("Tidak ada perubahan");
  const tool = await updateTool(id, patch);
  await audit(me.id, "tool_update", { id, fields: Object.keys(patch) });
  return ok({ tool });
});

export const DELETE = handle<Ctx>(async (_req, { params }, me) => {
  const { id } = await params;
  if (!(await getTool(id))) return fail("Tool tidak ditemukan", 404);
  await deleteTool(id);
  await audit(me.id, "tool_delete", { id });
  return ok();
});
