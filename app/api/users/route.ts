import { getTools, listLicenses } from "@/lib/store";
import { handle, ok } from "@/lib/http";

// Data user = tabel `licenses` di Supabase (tidak lagi membaca spreadsheet — jadi cepat & realtime).
export const GET = handle(async () => {
  const tools = await getTools();
  const users = await listLicenses(tools);
  return ok({ tools, users, errors: [], notConnected: tools.filter((t) => !t.connected).map((t) => ({ tool_id: t.id, nama: t.nama })) });
});
