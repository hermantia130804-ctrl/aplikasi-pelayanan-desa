import type { NextConfig } from "next";

// Header keamanan dasar — non-breaking (tidak memblokir fitur existing).
// CSP sengaja TIDAK dipasang di sini karena butuh browser-test untuk pastikan
// livechat-AI/maps/youtube tidak terblok; lihat snippet CSP di laporan audit.
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // camera=(self): izinkan kamera di origin sendiri (selfie / foto KK butuh ini).
  // camera=() mematikan kamera site-wide -> getUserMedia ditolak tanpa prompt walau HTTPS.
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  productionBrowserSourceMaps: true,
  poweredByHeader: false,
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  outputFileTracingIncludes: {
    "/**": ["./src/generated/prisma/**/*"],
  },
  images: {
    // Izinkan next/image mengoptimasi gambar dari Vercel Blob + thumbnail YouTube.
    // Tanpa ini, <Image src={blobUrl}> error 400 'hostname not configured'.
    remotePatterns: [
      { protocol: "https", hostname: "**.public.blob.vercel-storage.com" },
      { protocol: "https", hostname: "img.youtube.com" },
      { protocol: "https", hostname: "i.ytimg.com" },
    ],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
  async redirects() {
    return [
      {
        // Redirect domain Vercel lama ke domain custom baru.
        // Source pakai `has: host` supaya hanya redirect kalau user akses via
        // subdomain Vercel lama. Domain custom baru (portal-desasukamaju.my.id)
        // tidak terkena redirect (looping).
        source: "/:path*",
        has: [{ type: "host", value: "aplikasi-pelayanan-desa-main.vercel.app" }],
        destination: "https://portal-desasukamaju.my.id/:path*",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
