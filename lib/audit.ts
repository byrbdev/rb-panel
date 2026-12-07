import { admin } from "./supabase";

/** Catatan aktivitas admin (best-effort: kegagalan log tidak boleh menggagalkan aksi). */
export async function audit(actor: string | null, action: string, detail: Record<string, unknown> = {}, ip?: string) {
  try {
    await admin().from("audit_log").insert({ actor, action, detail, ip: ip ?? null });
  } catch (e) {
    console.error("[audit]", e instanceof Error ? e.message : e);
  }
}
