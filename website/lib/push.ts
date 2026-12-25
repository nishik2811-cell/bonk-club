// Notifications on phones and computers, also while the site is closed. The site hands each one to the browser maker's
// push service, encrypted for that one device.
import { createECDH, hkdfSync } from "node:crypto";
import { sendNotification } from "web-push";
import { sha256 } from "./auth.ts";
import type { Query } from "./db.ts";
import { siteUrl } from "./site.ts";
import { timerNow } from "./timer.ts";

export type Device = { endpoint: string; p256dh: string; auth: string };
export type News = { title: string; body: string; url: string; tag: string }; // a new one with the same tag takes the old one's place
const MOST = 10, KEEP = 86400; // seconds a phone that's off can still get it

// The site's own key pair, made from AUTH_SECRET so there's nothing more to set up.
export function pushKey() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET must be set to at least 32 characters");
  const pair = createECDH("prime256v1"), secret = Buffer.from(hkdfSync("sha256", s, "", "push", 32));
  pair.setPrivateKey(secret);
  return { publicKey: pair.getPublicKey("base64url"), privateKey: secret.toString("base64url") };
}

// The site sends requests to this address, so only the real push services will do.
const SERVICES = /^(fcm\.googleapis\.com|jmt17\.google\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)*notify\.windows\.com)$/;
export function cleanDevice(d: any): Device | null {
  const { endpoint, keys } = d ?? {};
  if (typeof endpoint !== "string" || endpoint.length > 1000 || !URL.canParse(endpoint)) return null;
  const u = new URL(endpoint);
  if (u.protocol !== "https:" || u.port || u.username || u.password || !SERVICES.test(u.hostname)) return null;
  if (!/^B[\w-]{86}$/.test(keys?.p256dh) || !/^[\w-]{22}$/.test(keys?.auth)) return null;
  return { endpoint: u.href, p256dh: keys.p256dh, auth: keys.auth };
}

export async function addDevice(q: Query, token: string, d: Device) {
  await q("insert into pushes (endpoint, login, p256dh, auth) values ($1, $2, $3, $4) on conflict (endpoint) do update set login = excluded.login, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now()", [d.endpoint, sha256(token), d.p256dh, d.auth]);
  await q(`delete from pushes where endpoint in (select p.endpoint from pushes p join logins l on l.token_hash = p.login
    where l.user_id = (select user_id from logins where token_hash = $1) order by p.created_at desc offset ${MOST})`, [sha256(token)]);
}
export const dropDevice = (q: Query, token: string, endpoint: string) => q("delete from pushes where endpoint = $1 and login = $2", [endpoint, sha256(token)]);
export const hasDevice = async (q: Query, token: string, endpoint: string) => (await q("select 1 from pushes where endpoint = $1 and login = $2", [endpoint, sha256(token)])).length > 0;

type Send = (d: Device, news: News) => Promise<unknown>;
const send: Send = (d, news) => sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, JSON.stringify(news),
  { TTL: KEEP, timeout: 8000, vapidDetails: { subject: siteUrl().startsWith("https:") ? siteUrl() : "https://bonk-club.vercel.app", ...pushKey() } });

// Never in the middle of a round. It's on the site when they come back.
export async function tell(q: Query, userId: string, news: News, by = send) {
  const devices = await q<Device>("select p.endpoint, p.p256dh, p.auth from pushes p join logins l on l.token_hash = p.login where l.user_id = $1 and l.expires_at > now()", [userId]);
  if (!devices.length || (await timerNow(q, userId)).timer?.state === "studying") return 0;
  const went = await Promise.all(devices.map((d) => by(d, news).then(() => 1, async (e) => {
    if ([403, 404, 410].includes(e?.statusCode)) await q("delete from pushes where endpoint = $1", [d.endpoint]); // turned off on the device, or made with an old key
    else console.error("[push]", e?.statusCode ?? "", e?.message);
    return 0;
  })));
  return went.reduce((a: number, b) => a + b, 0);
}
