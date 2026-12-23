import type { NextConfig } from "next";

// Next needs inline scripts and styles; nonces would disable static prerendering.
const dev = process.env.NODE_ENV !== "production";
const csp = (scriptHost = "") =>
  [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""} ${scriptHost}`.trim(),
    `style-src 'self' 'unsafe-inline' ${scriptHost}`.trim(),
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    `font-src 'self' data: ${scriptHost}`.trim(),
    `connect-src 'self'${dev ? " ws:" : ""} ${scriptHost}`.trim(),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

const nextConfig: NextConfig = {
  // Emit a minimal self-contained server bundle for a lean container image.
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  experimental: { useTypeScriptCli: false, serverActions: { bodySizeLimit: "8mb" } },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp() },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
      // The API reference loads its viewer from jsDelivr. Later entries win.
      {
        source: "/docs",
        headers: [{ key: "Content-Security-Policy", value: csp("https://cdn.jsdelivr.net https://fonts.scalar.com") }],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
