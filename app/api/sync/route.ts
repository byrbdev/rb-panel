import { NextRequest } from "next/server";
import { admin } from "@/lib/supabase";
import { getToolFull, getTools, sheetList } from "@/lib/store";
import { allow, enforce } from "@/lib/ratelimit";
import { audit } from "@/lib/audit";
import { handle, ok } from "@/lib/http";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIPE = new Set(["REGULAR", "FREE", "TRIAL"]);

type Report = { tool: string; imported: number; updated: number; hwid_updated: number; skipped: number; error?: string };

/**
 * Cerminkan spreadsheet → Supabase untuk tiap tool:
 *  - perubahan yang terjadi LANGSUNG di spreadsheet (HWID dari tool pelanggan, edit manual expire/status/dll) ikut masuk database,
 *  - kode yang ada di spreadsheet tapi belum ada di database di-import.
 * Tidak pernah menghapus apa pun. Urutan baca: database dulu, baru spreadsheet — jadi perubahan dari panel
 * (yang menulis spreadsheet lebih dulu) tidak pernah tertimpa data lama.
 *
 * `?auto=1` = dipanggil otomatis oleh UI tiap ±60 detik; dibatasi global agar tidak membebani Apps Script.
 */
export const POST = handle(async (req: NextRequest, _c, me) => {
  const auto = req.nextUrl.searchParams.get("auto") === "1";
  if (auto) {
    if (!(await allow("autosync", 1, 40))) return ok({ report: [], skipped: true });
  } else {
    await enforce(`sync:${me.id}`, 6, 60);
  }

  const tools = (await getTools()).filter((t) => t.connected);
  const report: Report[] = await Promise.all(
    tools.map(async (pt): Promise<Report> => {
      const r: Report = { tool: pt.nama, imported: 0, updated: 0, hwid_updated: 0, skipped: 0 };
      try {
        const tool = await getToolFull(pt.id);
        if (!tool) return r;
        // 1) database  2) spreadsheet  (urutan penting, lihat komentar di atas)
        const have = await admin().from("licenses").select("kode,username,mulai,expire,hwid,status,tipe").eq("tool_id", tool.id).limit(100000);
        if (have.error) throw new Error(have.error.message);
        const rows = await sheetList(tool);
        const existing = new Map((have.data ?? []).map((l) => [String(l.kode), l as Record<string, string>]));

        const toInsert: Array<Record<string, unknown>> = [];
        const toUpdate: Array<{ kode: string; patch: Record<string, string> }> = [];
        for (const s of rows) {
          const kode = String(s.kode ?? "").toUpperCase();
          if (!/^[A-Z0-9-]{3,40}$/.test(kode)) { r.skipped++; continue; }
          const hwid = String(s.hwid || "-").toUpperCase();
          const status = s.status === "NONAKTIF" ? "NONAKTIF" : "AKTIF";
          const tipe = TIPE.has(String(s.tipe)) ? String(s.tipe) : "REGULAR";
          const cur = existing.get(kode);
          if (cur) {
            const patch: Record<string, string> = {};
            if (cur.hwid !== hwid) patch.hwid = hwid;
            if (cur.status !== status) patch.status = status;
            if (cur.tipe !== tipe) patch.tipe = tipe;
            if (s.username && cur.username !== s.username) patch.username = s.username;
            if (DATE_RE.test(s.mulai) && cur.mulai !== s.mulai) patch.mulai = s.mulai;
            if (DATE_RE.test(s.expire) && cur.expire !== s.expire) patch.expire = s.expire;
            if (Object.keys(patch).length) toUpdate.push({ kode, patch });
            continue;
          }
          if (!DATE_RE.test(s.mulai) || !DATE_RE.test(s.expire)) { r.skipped++; continue; }
          toInsert.push({ tool_id: tool.id, kode, username: s.username || "-", mulai: s.mulai, expire: s.expire, hwid, status, tipe, daftar: DATE_RE.test(s.daftar) ? s.daftar : null });
        }

        for (let i = 0; i < toUpdate.length; i += 10) {
          const res = await Promise.all(toUpdate.slice(i, i + 10).map((u) => admin().from("licenses").update(u.patch).eq("tool_id", tool.id).eq("kode", u.kode)));
          for (const x of res) if (x.error) throw new Error(x.error.message);
        }
        r.updated = toUpdate.length;
        r.hwid_updated = toUpdate.filter((u) => "hwid" in u.patch).length;
        for (let i = 0; i < toInsert.length; i += 500) {
          const ins = await admin().from("licenses").insert(toInsert.slice(i, i + 500));
          if (ins.error) throw new Error(ins.error.message);
        }
        r.imported = toInsert.length;
      } catch (e) {
        r.error = e instanceof Error ? e.message : "Gagal";
      }
      return r;
    })
  );

  if (!auto || report.some((r) => r.imported || r.updated || r.error)) audit(me.id, auto ? "sheet_autosync" : "sheet_sync", { report });
  return ok({ report });
});
