import { NextRequest } from "next/server";
import { getLicense, getToolFull, licenseCall, patchLicense, removeLicense, toLicense, type Tool } from "@/lib/store";
import { GasError } from "@/lib/gas";
import { HttpError } from "@/lib/auth";
import { enforce } from "@/lib/ratelimit";
import { audit } from "@/lib/audit";
import { fail, handle, ok, readJson } from "@/lib/http";
import { addDays, cleanText, toInt, todayWib } from "@/lib/util";

const KODE_RE = /^[A-Z0-9-]{3,40}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const STATUS = new Set(["AKTIF", "NONAKTIF"]);
const TIPE = new Set(["REGULAR", "FREE", "TRIAL"]);

/**
 * Urutan WAJIB: spreadsheet dulu, lalu Supabase — sama seperti alur Setuju.
 * Spreadsheet gagal = aksi dibatalkan (data tetap konsisten). Baris yang sudah tidak ada di spreadsheet
 * tidak menghalangi (database tetap diperbarui) dan hanya diberi peringatan.
 */
async function pushToSheet(tool: Tool, params: Record<string, string | number | undefined>): Promise<string | undefined> {
  if (!tool.script_url) throw new HttpError(`Tool "${tool.nama}" belum dihubungkan ke spreadsheet (Setting → Koneksi), perubahan dibatalkan`);
  try {
    await licenseCall(tool, params);
  } catch (e) {
    if (e instanceof GasError && /tidak ditemukan/i.test(e.message)) return "Kode tidak ada di spreadsheet (hanya database yang diperbarui)";
    throw e;
  }
  return undefined;
}

export const POST = handle(async (req: NextRequest, _c, me) => {
  const limited = enforce(`useract:${me.id}`, 60, 60);
  limited.catch(() => undefined); // cegah unhandled rejection bila validasi gagal lebih dulu
  const b = await readJson(req);
  if (!b) return fail("Body tidak valid");
  const kode = String(b.kode ?? "").trim().toUpperCase();
  if (!KODE_RE.test(kode)) return fail("Kode akses tidak valid");
  const toolId = String(b.tool_id ?? "");
  // Rate limit, data tool, dan baris kode diambil BERSAMAAN.
  const [, tool, lic] = await Promise.all([limited, getToolFull(toolId), getLicense(toolId, kode)]);
  if (!tool) return fail("Tool tidak ditemukan", 404);
  if (!lic) return fail("Kode tidak ditemukan", 404);

  let warning: string | undefined;
  let extra: Record<string, unknown> = {};
  let message: string;
  let updated: Record<string, unknown> | null = null;

  switch (b.action) {
    case "reset_hwid":
      warning = await pushToSheet(tool, { action: "reset_hwid", kode });
      updated = await patchLicense(tool.id, kode, { hwid: "-" });
      message = "HWID direset";
      break;

    case "set_status": {
      const status = String(b.status).toUpperCase();
      if (!STATUS.has(status)) return fail("Status tidak valid");
      warning = await pushToSheet(tool, { action: "set_status", kode, status });
      updated = await patchLicense(tool.id, kode, { status });
      message = "Status diperbarui";
      break;
    }

    case "extend": {
      const days = toInt(b.days);
      if (days === null || days < 1 || days > 3650) return fail("Jumlah hari tidak valid");
      // Dari expire saat ini bila masih berlaku, kalau sudah lewat dari hari ini (sama dengan Apps Script).
      const t = todayWib();
      const cur = String(lic.expire ?? "");
      const next = addDays(DATE_RE.test(cur) && cur >= t ? cur : t, days);
      warning = await pushToSheet(tool, { action: "update_row", kode, expire: next });
      updated = await patchLicense(tool.id, kode, { expire: next });
      extra = { expire: next };
      message = "Expire diperpanjang";
      break;
    }

    case "update": {
      const p: Record<string, string> = {};
      if (b.username !== undefined) {
        const u = cleanText(b.username, 60);
        if (!u) return fail("Nama user wajib diisi");
        p.username = u;
      }
      for (const f of ["mulai", "expire"] as const) {
        if (b[f] !== undefined && b[f] !== "") {
          if (!DATE_RE.test(String(b[f]))) return fail(`Tanggal ${f} tidak valid`);
          p[f] = String(b[f]);
        }
      }
      if (b.hwid !== undefined) p.hwid = cleanText(b.hwid, 80).toUpperCase() || "-";
      if (b.status !== undefined) {
        const s = String(b.status).toUpperCase();
        if (!STATUS.has(s)) return fail("Status tidak valid");
        p.status = s;
      }
      if (b.tipe !== undefined) {
        const t = String(b.tipe).toUpperCase();
        if (!TIPE.has(t)) return fail("Tipe tidak valid");
        p.tipe = t;
      }
      if (!Object.keys(p).length) return fail("Tidak ada perubahan");
      warning = await pushToSheet(tool, { action: "update_row", kode, ...p });
      updated = await patchLicense(tool.id, kode, p);
      message = "User diperbarui";
      break;
    }

    case "delete":
      warning = await pushToSheet(tool, { action: "delete_row", kode });
      await removeLicense(tool.id, kode);
      message = "Kode dihapus";
      break;

    default:
      return fail("Aksi tidak dikenal");
  }

  await audit(me.id, `user_${String(b.action)}`, { tool: tool.nama, kode });
  return ok({ message, warning, license: updated ? toLicense(updated, tool.nama) : undefined, ...extra });
});
