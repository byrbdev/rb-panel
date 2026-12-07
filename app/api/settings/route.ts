import { NextRequest } from "next/server";
import { getSettings, getTools, saveSettings } from "@/lib/store";
import { supabaseConfigured } from "@/lib/env";
import { audit } from "@/lib/audit";
import { fail, handle, ok, readJson } from "@/lib/http";
import { toInt } from "@/lib/util";

export const GET = handle(async () => {
  const [settings, tools] = await Promise.all([getSettings(), getTools()]);
  return ok({ settings, tools, master: { configured: supabaseConfigured() } });
});

export const PUT = handle(async (req: NextRequest, _c, me) => {
  const b = await readJson(req);
  if (!b) return fail("Body tidak valid");
  const prefix = String(b.prefix ?? "").trim().toUpperCase();
  const durasi = toInt(b.durasi);
  if (!/^[A-Z0-9]{1,8}-$/.test(prefix)) return fail("Prefix harus 1–8 huruf/angka diakhiri tanda “-”, mis. RB-");
  if (durasi === null || durasi < 1 || durasi > 3650) return fail("Durasi harus 1–3650 hari");
  await saveSettings({ prefix, durasi });
  await audit(me.id, "settings_update", { prefix, durasi });
  return ok({ settings: { prefix, durasi } });
});
