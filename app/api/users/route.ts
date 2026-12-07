import { getTools, listLicenseRows, mapLicenses } from "@/lib/store";
import { handle, ok } from "@/lib/http";

// Data user = tabel `licenses` di Supabase. Tools & licenses diambil BERSAMAAN (satu putaran jaringan).
export const GET = handle(async () => {
  const [tools, rows] = await Promise.all([getTools(), listLicenseRows()]);
  return ok({ tools, users: mapLicenses(rows, tools), errors: [], notConnected: tools.filter((t) => !t.connected).map((t) => ({ tool_id: t.id, nama: t.nama })) });
});
