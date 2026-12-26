// Connecting the desktop notch. The notch makes a secret and sends only its hash, the "challenge", through the browser.
// Allow gives back a code that works once, for two minutes, and only together with that secret, so nothing else
// on the computer can use it. What the notch gets is its own key: it works the timer, names your study goals, shows who hit you, and nothing else.
import { newToken, sha256, startLogin } from "./auth.ts";
import type { Query } from "./db.ts";

export const goodAsk = (port: unknown, challenge: unknown): boolean =>
  typeof port === "string" && /^\d{4,5}$/.test(port) && Number(port) >= 1024 && Number(port) <= 65535 && typeof challenge === "string" && /^[0-9a-f]{64}$/.test(challenge);

export async function offerNotch(q: Query, userId: string, challenge: string) {
  const code = newToken();
  await q("delete from email_tokens where purpose = 'notch' and expires_at < now()");
  await q("insert into email_tokens (token_hash, user_id, purpose, expires_at) values ($1, $2, 'notch', now() + interval '2 minutes')", [sha256(`${code}.${challenge}`), userId]);
  return code;
}
export async function redeemNotch(q: Query, code: string, secret: string) {
  const [t] = await q<{ id: string }>(
    "update email_tokens set used_at = now() where token_hash = $1 and purpose = 'notch' and used_at is null and expires_at > now() returning user_id::text as id", [sha256(`${code}.${sha256(secret)}`)]);
  return (t && (await startLogin(q, t.id, "notch"))) || null;
}
export const hasNotch = async (q: Query, userId: string) => (await q("select 1 from logins where user_id = $1 and kind = 'notch' and expires_at > now() limit 1", [userId])).length > 0;
export const dropNotch = (q: Query, userId: string) => q("delete from logins where user_id = $1 and kind = 'notch'", [userId]);
