import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
  headers: async () => [{ source: "/:path*", headers: [
    { key: "Referrer-Policy", value: "no-referrer" }, // emailed links carry a one-time token
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
  ] }],
};
export default config;
