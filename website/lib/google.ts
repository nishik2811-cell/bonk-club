// Sign in with Google, the same authorization-code flow as SkillSwap.
import type { GoogleProfile } from "./auth.ts";
import { siteUrl } from "./site.ts";

export const googleReady = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
const redirectUri = () => `${siteUrl()}/auth/google/callback`;
// Tests stand in for Google with a local server. Never honoured on the live site.
export const place = (real: string, stand: string | undefined) => (process.env.VERCEL || !stand ? real : stand);

export const googleUrl = (state: string) =>
  `${place("https://accounts.google.com/o/oauth2/v2/auth", process.env.TEST_GOOGLE_AUTH_URL)}?` +
  new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: redirectUri(), response_type: "code", scope: "openid email profile", state, prompt: "select_account" });

export async function googleProfile(code: string): Promise<GoogleProfile | null> {
  const res = await fetch(place("https://oauth2.googleapis.com/token", process.env.TEST_GOOGLE_TOKEN_URL), {
    method: "POST", signal: AbortSignal.timeout(10_000),
    body: new URLSearchParams({ code, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, redirect_uri: redirectUri(), grant_type: "authorization_code" }),
  });
  if (!res.ok) throw new Error(`Google answered ${res.status}`);
  // The token comes straight from Google over an encrypted connection, so its contents can be trusted as they are.
  const c = JSON.parse(Buffer.from((await res.json()).id_token.split(".")[1], "base64url").toString());
  if (c.aud !== process.env.GOOGLE_CLIENT_ID || !["accounts.google.com", "https://accounts.google.com"].includes(c.iss) || c.exp * 1000 < Date.now()) throw new Error("unexpected token from Google");
  return c.email_verified && c.email && c.sub ? { sub: String(c.sub), email: String(c.email).toLowerCase(), name: String(c.name ?? "") } : null;
}
