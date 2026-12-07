import type { NextConfig } from "next";

// Kebijakan konten: hanya JavaScript dari domain sendiri (tidak ada inline/eval/CDN) + koneksi Realtime ke Supabase.
// Bila ada yang menyuntik <script> asing (XSS / ekstensi / paket nakal), browser menolak menjalankannya.
const supabase = (process.env.SUPABASE_URL ?? "").replace(/\/+$/, "");
const wss = supabase.replace(/^https:/, "wss:");
const connect = ["'self'", supabase, wss].filter(Boolean).join(" ");

const csp = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src ${connect}`,
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const baseHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  // UI panel (private-ui/) dibaca dari disk oleh route handler /app — pastikan ikut terbawa ke fungsi serverless Vercel.
  outputFileTracingIncludes: {
    "/app/[[...path]]": ["./private-ui/**/*"],
    "/*": ["./private-ui/**/*"],
  },
  async rewrites() {
    return { beforeFiles: [{ source: "/signin", destination: "/signin/index.html" }], afterFiles: [], fallback: [] };
  },
  async headers() {
    const withCsp = [...baseHeaders, { key: "Content-Security-Policy", value: csp }];
    return [
      { source: "/(.*)", headers: baseHeaders },
      { source: "/app/:path*", headers: withCsp },
      { source: "/app", headers: withCsp },
      { source: "/signin/:path*", headers: withCsp },
      { source: "/signin", headers: withCsp },
    ];
  },
};

export default nextConfig;
