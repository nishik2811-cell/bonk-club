import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
  experimental: { staleTimes: { static: 30 }, serverActions: { bodySizeLimit: "2mb" } }, // the words from 40 lectures
  headers: async () => [{ source: "/:path*", headers: [
    { key: "Referrer-Policy", value: "strict-origin" }, // emailed links carry a one-time token, so other sites only ever hear this site's address. Google's file window needs that much
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
  ] }],
};
export default config;
