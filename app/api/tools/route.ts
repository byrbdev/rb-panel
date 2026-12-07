import { NextRequest } from "next/server";
import { createTool, getTools } from "@/lib/store";
import { audit } from "@/lib/audit";
import { fail, handle, ok, readJson } from "@/lib/http";
import { cleanText, toInt } from "@/lib/util";

export const GET = handle(async () => ok({ tools: await getTools() }));

export const POST = handle(async (req: NextRequest, _c, me) => {
  const b = await readJson(req);
  if (!b) return fail("Body tidak valid");
  const nama = cleanText(b.nama, 60);
  const harga = toInt(b.harga);
  if (!nama) return fail("Nama tool wajib diisi");
  if (harga === null || harga < 0 || harga > 1_000_000_000) return fail("Harga tidak valid");
  const tool = await createTool(nama, harga);
  await audit(me.id, "tool_create", { id: tool.id, nama });
  return ok({ tool }, 201);
});
