import { admin } from "./supabase";
import { HttpError } from "./auth";

/** Pembatas laju terpusat di Postgres (tahan serverless). Gagal-tertutup: bila DB error, request ditolak. */
export async function allow(key: string, max: number, windowSeconds: number): Promise<boolean> {
  const { data, error } = await admin().rpc("rate_limit_hit", { p_key: key, p_max: max, p_window_seconds: windowSeconds });
  if (error) {
    console.error("[ratelimit]", error.message);
    return false;
  }
  return data === true;
}

export async function enforce(key: string, max: number, windowSeconds: number, message = "Terlalu banyak permintaan. Coba lagi sebentar."): Promise<void> {
  if (!(await allow(key, max, windowSeconds))) throw new HttpError(message, 429);
}
