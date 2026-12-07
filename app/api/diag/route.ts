import { admin } from "@/lib/supabase";
import { handle, ok } from "@/lib/http";

// Diagnostik kecepatan: di region mana fungsi berjalan dan berapa lama Vercel → Supabase.
export const GET = handle(async () => {
  const t = Date.now();
  await admin().from("settings").select("key").limit(1);
  const first = Date.now() - t;
  const t2 = Date.now();
  await admin().from("settings").select("key").limit(1);
  return ok({ region: process.env.VERCEL_REGION ?? "lokal", dbFirstMs: first, dbWarmMs: Date.now() - t2 });
});
