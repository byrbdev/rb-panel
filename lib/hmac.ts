import { createHmac, timingSafeEqual } from "node:crypto";

/** Tanda tangan webhook Apps Script → panel. Token tool TIDAK ikut dikirim, hanya hasil HMAC-nya. */
export function signHook(token: string, toolId: string, kode: string, hwid: string, ts: number): string {
  return createHmac("sha256", token).update(`${toolId}|${kode}|${hwid}|${ts}`).digest("hex");
}

export function verifyHook(token: string, toolId: string, kode: string, hwid: string, ts: number, sig: string, now = Date.now() / 1000): boolean {
  if (!token || !/^[0-9a-f]{64}$/.test(sig) || !Number.isFinite(ts) || Math.abs(now - ts) > 300) return false;
  const expect = Buffer.from(signHook(token, toolId, kode, hwid, ts), "hex");
  const got = Buffer.from(sig, "hex");
  return expect.length === got.length && timingSafeEqual(expect, got);
}
