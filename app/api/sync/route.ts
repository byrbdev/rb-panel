import { admin } from "@/lib/supabase";
import { getToolFull, getTools, sheetList } from "@/lib/store";
import { enforce } from "@/lib/ratelimit";
import { audit } from "@/lib/audit";
import { handle, ok } from "@/lib/http";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Tarik dari spreadsheet tiap tool → Supabase:
 *  - HWID yang didaftarkan pelanggan langsung ke spreadsheet ikut masuk database,
 *  - kode yang ada di spreadsheet tapi belum ada di database (mis. data lama) di-import.
 * Tidak pernah menghapus apa pun.
 */
export const POST = handle(async (_req, _c, me) => {
  await enforce(`sync:${me.id}`, 6, 60);
  const tools = (await getTools()).filter((t) => t.connected);
  const report: Array<{ tool: string; imported: number; hwid_updated: number; skipped: number; error?: string }> = [];

  for (const pt of tools) {
    const r = { tool: pt.nama, imported: 0, hwid_updated: 0, skipped: 0 } as (typeof report)[number];
    try {
      const tool = await getToolFull(pt.id);
      if (!tool) continue;
      const rows = await sheetList(tool);
      const { data: have, error } = await admin().from("licenses").select("kode,hwid").eq("tool_id", tool.id).limit(100000);
      if (error) throw new Error(error.message);
      const existing = new Map((have ?? []).map((l) => [String(l.kode), String(l.hwid)]));

      const toInsert: Array<Record<string, unknown>> = [];
      for (const s of rows) {
        const kode = String(s.kode ?? "").toUpperCase();
        if (!/^[A-Z0-9-]{3,40}$/.test(kode)) { r.skipped++; continue; }
        const hwid = String(s.hwid || "-").toUpperCase();
        if (existing.has(kode)) {
          if (existing.get(kode) !== hwid) {
            const u = await admin().from("licenses").update({ hwid }).eq("tool_id", tool.id).eq("kode", kode);
            if (u.error) throw new Error(u.error.message);
            r.hwid_updated++;
          }
          continue;
        }
        if (!DATE_RE.test(s.mulai) || !DATE_RE.test(s.expire)) { r.skipped++; continue; }
        const tipe = ["REGULAR", "FREE", "TRIAL"].includes(String(s.tipe)) ? s.tipe : "REGULAR";
        const status = s.status === "NONAKTIF" ? "NONAKTIF" : "AKTIF";
        toInsert.push({ tool_id: tool.id, kode, username: s.username || "-", mulai: s.mulai, expire: s.expire, hwid, status, tipe, daftar: DATE_RE.test(s.daftar) ? s.daftar : null });
      }
      for (let i = 0; i < toInsert.length; i += 500) {
        const ins = await admin().from("licenses").insert(toInsert.slice(i, i + 500));
        if (ins.error) throw new Error(ins.error.message);
      }
      r.imported = toInsert.length;
    } catch (e) {
      r.error = e instanceof Error ? e.message : "Gagal";
    }
    report.push(r);
  }

  await audit(me.id, "sheet_sync", { report });
  return ok({ report });
});
