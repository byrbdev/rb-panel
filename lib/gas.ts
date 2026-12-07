// Klien server-ke-server untuk Google Apps Script.
// Semua URL & token hanya hidup di server — tidak pernah dikirim ke browser.

type Params = Record<string, string | number | undefined | null>;

export class GasError extends Error {}

// Cegah SSRF: URL Apps Script yang bisa diisi dari panel hanya boleh mengarah ke Google.
// Untuk pengujian lokal dengan mock server, set ALLOW_INSECURE_GAS=1 (JANGAN di production).
export function assertAllowedUrl(raw: string) {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new GasError("URL Apps Script tidak valid");
  }
  // Hanya untuk uji lokal; DIABAIKAN di production.
  if (process.env.ALLOW_INSECURE_GAS === "1" && process.env.NODE_ENV !== "production") return u;
  if (u.protocol !== "https:" || u.hostname !== "script.google.com" || u.username || u.password) {
    throw new GasError("URL Apps Script harus berupa https://script.google.com/macros/s/.../exec");
  }
  return u;
}

export async function gas<T = Record<string, unknown>>(
  url: string,
  token: string | undefined,
  params: Params
): Promise<T & { success: boolean; message?: string }> {
  const u = assertAllowedUrl(url);
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) qs.set(k, String(v));
  }
  if (token) qs.set("token", token);

  let resp: Response;
  try {
    resp = await fetch(`${u.toString()}${u.search ? "&" : "?"}${qs.toString()}`, {
      method: "GET",
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
  } catch (err) {
    const name = err instanceof Error ? err.name : "";
    throw new GasError(
      name === "TimeoutError" ? "Apps Script tidak merespons (timeout 30 detik)" : "Tidak bisa menghubungi Apps Script"
    );
  }

  const text = await resp.text();
  let json: (T & { success: boolean; message?: string }) | null = null;
  try {
    json = JSON.parse(text);
  } catch {
    // Apps Script membalas HTML bila deployment/izin salah.
  }
  if (!json) {
    throw new GasError(
      "Respons bukan JSON. Cek deployment Apps Script (Execute as: Me, Who has access: Anyone) dan pakai URL /exec."
    );
  }
  if (!json.success) throw new GasError(json.message || "Apps Script menolak permintaan");
  return json;
}
