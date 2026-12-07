import { deleteSale } from "@/lib/store";
import { audit } from "@/lib/audit";
import { handle, ok } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

// Hanya menghapus catatan penjualan (laporan). Kode akses (licenses & spreadsheet) tidak disentuh.
export const DELETE = handle<Ctx>(async (_req, { params }, me) => {
  const { id } = await params;
  await deleteSale(id);
  await audit(me.id, "sale_delete", { id });
  return ok();
});
