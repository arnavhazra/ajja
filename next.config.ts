import type { NextConfig } from "next";

const scriptSrc =
  process.env.NODE_ENV === "production"
    ? "script-src 'self' 'unsafe-inline' https://va.vercel-scripts.com"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://va.vercel-scripts.com";

const csp = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "img-src 'self' data: blob: https://*.public.blob.vercel-storage.com https://*.storage.c-13.us-east-1.aws.neon.tech",
  "font-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  scriptSrc,
  "connect-src 'self' https://vercel.com https://*.public.blob.vercel-storage.com https://*.blob.vercel-storage.com https://*.storage.c-13.us-east-1.aws.neon.tech https://va.vercel-scripts.com https://vitals.vercel-insights.com",
  "upgrade-insecure-requests",
].join("; ");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  devIndicators: false,
  experimental: { agentUpgrade: "security" },
  images: {
    // Local/test Blob endpoints resolve to loopback, which next/image refuses
    // in production. E2E_BLOB_API_URL only exists in the browser fixture, so
    // this stays off everywhere else.
    dangerouslyAllowLocalIP:
      process.env.NODE_ENV !== "production" || Boolean(process.env.E2E_BLOB_API_URL),
    qualities: [72, 74, 75],
    remotePatterns: [
      { protocol: "https", hostname: "*.public.blob.vercel-storage.com" },
      { protocol: "https", hostname: "*.storage.c-13.us-east-1.aws.neon.tech" },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    return [
      { source: "/shop", destination: "/", permanent: true },
      { source: "/studio", destination: "/", permanent: true },
      { source: "/studio/:slug", destination: "/p/:slug", permanent: true },
      { source: "/about", destination: "/", permanent: true },
      { source: "/visit", destination: "/", permanent: true },
      { source: "/c/:slug", destination: "/", permanent: true },
      { source: "/search", destination: "/", permanent: true },
      { source: "/sold", destination: "/", permanent: true },
      { source: "/saved", destination: "/", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};

export default nextConfig;
