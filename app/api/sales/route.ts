import { NextRequest } from "next/server";
import { approveSale, getSaleByRequest, getSales, getSettings, getToolFull, getTools, licenseCall, assertConnected, type Sale } from "@/lib/store";
import { fail, handle, ok, readJson } from "@/lib/http";
import { GasError } from "@/lib/gas";
import { enforce } from "@/lib/ratelimit";
import { audit } from "@/lib/audit";
import { clientIp } from "@/lib/auth";
import { addDays, cleanText, generateCode, toInt, todayWib } from "@/lib/util";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const GET = handle(async () => {
  const [sales, tools] = await Promise.all([getSales(), getTools()]);
  return ok({ sales, tools });
});

/**
 * "Setuju". Urutan SENGAJA: spreadsheet dulu, baru Supabase.
 *   1. buat kode → tulis ke spreadsheet tool (gagal di tengah = kode yang sudah masuk dihapus lagi)
 *   2. simpan sale + licenses ke Supabase dalam satu transaksi (gagal = kode di spreadsheet dibatalkan)
 * `request_id` (UUID dari browser) membuat klik ganda / retry tidak menghasilkan penjualan dobel.
 */
export const POST = handle(async (req: NextRequest, _c, me) => {
  await enforce(`approve:${me.id}`, 30, 60);
  const b = await readJson(req);
  if (!b) return fail("Body tidak valid");

  const requestId = String(b.request_id ?? "");
  if (!UUID.test(requestId)) return fail("request_id tidak valid");
  const username = cleanText(b.username, 60);
  const jumlah = toInt(b.jumlah_pc);
  const tipe = String(b.tipe).toUpperCase() === "FREE" ? "FREE" : "REGULAR";
  if (!username) return fail("Nama user wajib diisi");
  if (jumlah === null || jumlah < 1 || jumlah > 50) return fail("Jumlah PC harus 1–50");

  const settings = await getSettings();

  // Permintaan yang sama sudah pernah sukses → kembalikan hasil lama.
  const prior = await getSaleByRequest(requestId);
  if (prior) return ok({ sale: prior, durasi: settings.durasi });

  const tool = await getToolFull(String(b.tool_id ?? ""));
  if (!tool) return fail("Tool tidak ditemukan");
  if (!tool.script_url) return fail(`Tool "${tool.nama}" belum dihubungkan ke spreadsheet (Setting → Koneksi)`);
  assertConnected(tool);

  let total = 0;
  if (tipe === "REGULAR") {
    const hasOverride = b.total !== undefined && b.total !== "";
    const override = hasOverride ? toInt(b.total) : null;
    if (hasOverride && (override === null || override < 0 || override > 10_000_000_000)) return fail("Total pembayaran tidak valid");
    total = override ?? tool.harga * jumlah;
  }

  const mulai = todayWib();
  const expire = addDays(mulai, settings.durasi);

  // 1) SPREADSHEET — satu kode per PC (kode terkunci ke satu HWID).
  const created: string[] = [];
  const rollback = async () => {
    for (const kode of created) await licenseCall(tool, { action: "delete_row", kode }).catch(() => {});
  };
  try {
    for (let i = 0; i < jumlah; i++) {
      let added = false;
      for (let attempt = 0; attempt < 5 && !added; attempt++) {
        const kode = generateCode(settings.prefix);
        try {
          await licenseCall(tool, { action: "add_row", kode, username, mulai, expire, hwid: "-", status: "AKTIF", tipe });
          created.push(kode);
          added = true;
        } catch (e) {
          if (!(e instanceof GasError) || !/sudah ada/i.test(e.message)) throw e;
        }
      }
      if (!added) throw new Error("Gagal membuat kode unik, coba lagi");
    }
  } catch (e) {
    await rollback();
    throw e;
  }

  // 2) SUPABASE — transaksi tunggal.
  let sale: Sale;
  try {
    sale = await approveSale({ request_id: requestId, tanggal: mulai, username, tool_id: tool.id, tool_nama: tool.nama, jumlah_pc: jumlah, tipe, total, kode: created, expire });
  } catch (e) {
    // Hasil bisa ambigu (timeout setelah commit). Cek dulu: bila penjualan ini ternyata tersimpan, jangan dibatalkan.
    const saved = await getSaleByRequest(requestId).catch(() => null);
    if (saved && saved.kode.join() === created.join()) {
      sale = saved;
    } else {
      await rollback();
      console.error("[sales] simpan ke Supabase gagal, kode di spreadsheet dibatalkan:", e instanceof Error ? e.message : e);
      return fail("Gagal menyimpan ke database. Kode di spreadsheet sudah dibatalkan — silakan coba lagi.", 500);
    }
  }

  await audit(me.id, "sale_approve", { sale: sale.id, tool: tool.nama, pc: jumlah, tipe, total }, clientIp(req));
  return ok({ sale, durasi: settings.durasi }, 201);
});
