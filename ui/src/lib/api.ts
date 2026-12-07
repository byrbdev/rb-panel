// Klien fetch ke API panel (/api/*). Sesi ada di cookie httpOnly.
import { DIRECT } from 'src/lib/direct';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function api<T = Record<string, unknown>>(method: string, url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Tidak bisa menghubungi server. Cek koneksi internet.', 0);
  }

  if (res.status === 401) {
    window.location.href = '/signin';
    throw new ApiError('Sesi berakhir, silakan masuk lagi.', 401);
  }

  let data: (T & { success?: boolean; message?: string }) | null = null;
  try {
    data = await res.json();
  } catch {
    // respons non-JSON
  }
  if (!res.ok || !data || data.success === false) {
    throw new ApiError((data && data.message) || `Permintaan gagal (HTTP ${res.status})`, res.status);
  }
  return data;
}

// Pembacaan data: langsung ke Supabase (cepat), jatuh ke endpoint server bila gagal / tidak tersedia.
const directOn = () => import.meta.env.MODE !== 'test';
export const get = async <T,>(url: string): Promise<T> => {
  if (directOn() && url in DIRECT) {
    try {
      return (await DIRECT[url]()) as T;
    } catch {
      /* lanjut ke server */
    }
  }
  return api<T>('GET', url);
};
export const post = <T,>(url: string, body: unknown = {}) => api<T>('POST', url, body);
export const put = <T,>(url: string, body: unknown = {}) => api<T>('PUT', url, body);
export const del = <T,>(url: string) => api<T>('DELETE', url);
