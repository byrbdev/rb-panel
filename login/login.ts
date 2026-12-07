import "./login.css";

// Halaman login sengaja dibuat tanpa framework: bundle-nya hanya beberapa KB dan tidak membawa
// kode panel sama sekali. Tidak ada URL/kunci apa pun di sini — autentikasi sepenuhnya di server.
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const form = $<HTMLFormElement>("f");
const email = $<HTMLInputElement>("email");
const password = $<HTMLInputElement>("password");
const err = $<HTMLDivElement>("err");
const go = $<HTMLButtonElement>("go");
const toggle = $<HTMLButtonElement>("toggle");

const show = (m: string) => {
  err.textContent = m; // textContent, bukan innerHTML
  err.hidden = !m;
};

toggle.addEventListener("click", () => {
  const reveal = password.type === "password";
  password.type = reveal ? "text" : "password";
  toggle.textContent = reveal ? "Sembunyi" : "Lihat";
  toggle.setAttribute("aria-label", reveal ? "Sembunyikan password" : "Tampilkan password");
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (go.disabled) return;
  show("");
  if (!email.value.trim() || !password.value) return show("Email dan password wajib diisi.");
  go.disabled = true;
  go.textContent = "Memeriksa…";
  try {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.value.trim(), password: password.value }),
    });
    const data = (await res.json().catch(() => null)) as { success?: boolean; message?: string } | null;
    if (res.ok && data?.success) {
      password.value = "";
      location.replace("/app"); // muat penuh agar cookie sesi terbaca server
      return;
    }
    show(data?.message || `Gagal masuk (HTTP ${res.status})`);
  } catch {
    show("Tidak bisa menghubungi server. Cek koneksi internet.");
  }
  go.disabled = false;
  go.textContent = "Masuk";
});
