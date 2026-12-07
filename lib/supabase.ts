import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env } from "./env";
import { hardenCookie } from "./cookies";

/** Klien service_role — melewati RLS. HANYA dipakai di server (route handler), tidak pernah di middleware/browser. */
let adminClient: SupabaseClient | null = null;
export function admin(): SupabaseClient {
  adminClient ??= createClient(env.supabaseUrl, env.serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return adminClient;
}

/** Klien atas nama user yang login (membaca/menulis cookie sesi). Untuk route handler. */
export async function sessionClient() {
  const store = await cookies();
  return createServerClient(env.supabaseUrl, env.anonKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, hardenCookie(options));
        } catch {
          // dipanggil dari konteks read-only — middleware yang menyegarkan cookie
        }
      },
    },
  });
}
