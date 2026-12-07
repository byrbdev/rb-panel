// Batas umur sesi ABSOLUT 8 jam sejak login, di luar refresh token Supabase.
// Cookie `rb_t0` = "<epoch>.<hmac>" — ditandatangani supaya tidak bisa dipalsukan untuk memperpanjang sesi.
// Memakai Web Crypto agar jalan di middleware (Edge) maupun route handler (Node).
export const T0_COOKIE = "rb_t0";
export const MAX_SESSION_SECONDS = 60 * 60 * 8;

async function hmac(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function signT0(secret: string, now = Math.floor(Date.now() / 1000)): Promise<string> {
  return `${now}.${await hmac(secret, String(now))}`;
}

export async function t0Valid(secret: string, value: string | undefined, now = Math.floor(Date.now() / 1000)): Promise<boolean> {
  if (!value) return false;
  const [t, sig] = value.split(".");
  if (!/^\d{9,11}$/.test(t ?? "") || !sig) return false;
  const expect = await hmac(secret, t);
  if (expect.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < expect.length; i++) diff |= expect.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff !== 0) return false;
  const age = now - Number(t);
  return age >= -30 && age <= MAX_SESSION_SECONDS;
}
