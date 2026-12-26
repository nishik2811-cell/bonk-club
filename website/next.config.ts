import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@electric-sql/pglite"],
  experimental: { staleTimes: { static: 30 }, serverActions: { bodySizeLimit: "2mb" } }, // the words from 40 lectures
  headers: async () => [{ source: "/:path*", headers: [
    { key: "Referrer-Policy", value: "strict-origin" }, // emailed links carry a one-time token, so other sites only ever hear this site's address. Google's file window needs that much
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
    { key: "Content-Security-Policy", value: "base-uri 'self'; object-src 'none'; frame-ancestors 'none'" }, // ponytail: no script-src, since Google's file window and Next's own inline scripts need nonces on every page. Add it if the site ever shows HTML people wrote.
  ] }],
};
export default config;
