import { handle, ok } from "@/lib/http";
import { sessionClient } from "@/lib/supabase";
import { env } from "@/lib/env";
import { HttpError } from "@/lib/auth";

// Kredensial Realtime diberikan SETELAH login (bukan di-bundle ke JS), berupa token sesi admin yang berumur ±1 jam.
// Keamanan datanya ada di RLS: token ini hanya bisa SELECT/Realtime dan hanya bila user ada di tabel `admins`.
// URL/anon key tidak berguna tanpa token admin yang valid.
export const GET = handle(async () => {
  const sb = await sessionClient();
  const { data } = await sb.auth.getSession(); // user sudah diverifikasi oleh requireAdmin()
  const s = data.session;
  if (!s) throw new HttpError("Unauthorized", 401);
  return ok({ url: env.supabaseUrl, anonKey: env.anonKey, accessToken: s.access_token, expiresAt: s.expires_at ?? 0 });
});
