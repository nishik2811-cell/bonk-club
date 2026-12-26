export const APP = "Bonk Club";
export const MAIL = "bongcat97@gmail.com";
export function siteUrl() {
  const url = process.env.SITE_URL ?? (process.env.NODE_ENV === "production" ? "" : "http://localhost:3000");
  if (!url) throw new Error("SITE_URL is not set");
  return url.replace(/\/$/, "");
}
