import { after } from "next/server";
import { admin } from "./supabase";

/** Catatan aktivitas admin. Dijalankan SETELAH respons terkirim (tidak menambah waktu tunggu); kegagalan tidak menggagalkan aksi. */
export function audit(actor: string | null, action: string, detail: Record<string, unknown> = {}, ip?: string): void {
  const run = async () => {
    try {
      await admin().from("audit_log").insert({ actor, action, detail, ip: ip ?? null });
    } catch (e) {
      console.error("[audit]", e instanceof Error ? e.message : e);
    }
  };
  try {
    after(run);
  } catch {
    void run(); // di luar konteks request
  }
}
