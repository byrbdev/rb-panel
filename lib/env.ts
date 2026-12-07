// Semua env dibaca lewat sini supaya salah-set langsung ketahuan, dan TIDAK ADA yang berawalan NEXT_PUBLIC_
// (artinya tidak ada nilai rahasia/URL yang ikut ter-bundle ke JavaScript browser).
function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Environment variable ${name} belum diset`);
  return v;
}

export const env = {
  get supabaseUrl() {
    return need("SUPABASE_URL").replace(/\/+$/, "");
  },
  get anonKey() {
    return need("SUPABASE_ANON_KEY");
  },
  get serviceKey() {
    return need("SUPABASE_SERVICE_ROLE_KEY");
  },
  get sessionSecret() {
    const s = need("SESSION_SECRET");
    if (s.length < 32) throw new Error("SESSION_SECRET minimal 32 karakter");
    return s;
  },
  get isProd() {
    return process.env.NODE_ENV === "production";
  },
};

export function supabaseConfigured() {
  return !!(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY);
}
