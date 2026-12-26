// Who can get in, and how. Follows SkillSwap's sign-in: Google, or email and password with a
// confirmed address. Every function takes the database, so the tests use a private one.
import { MAIL } from "./site.ts";
import { createHash, createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Query } from "./db.ts";
import { isBot } from "./named.ts";

export type Person = { id: string; name: string; email: string; time_zone: string; runs_group: boolean; username: string; seen: string | null; admin: boolean };
export type GoogleProfile = { sub: string; email: string; name: string };

export const MAX_TRIES = 5, LOCK_MINUTES = 15, SESSION_DAYS = 90;

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");
const same = (a: string, b: string) => timingSafeEqual(Buffer.from(sha256(a)), Buffer.from(sha256(b)));

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("base64")}$${(await scryptAsync(pw, salt, 64)).toString("base64")}`;
}
let dummy: Promise<string> | undefined;
async function checkPassword(pw: string, stored: string | null | undefined) {
  // An unknown address takes as long as a wrong password, so timing says nothing.
  const [, salt, hash] = (stored ?? (await (dummy ??= hashPassword("nobody"))))!.split("$");
  return timingSafeEqual(await scryptAsync(pw, Buffer.from(salt, "base64"), 64), Buffer.from(hash, "base64")) && !!stored;
}

// ---- short signed notes kept in a cookie while someone is away at Google
const secret = () => {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET must be set to at least 32 characters");
  return s;
};
const sign = (purpose: string, body: string) => createHmac("sha256", secret()).update(`${purpose}:${body}`).digest("base64url");
export function signNote(purpose: string, data: object, minutes: number) {
  const body = Buffer.from(JSON.stringify({ ...data, exp: Date.now() + minutes * 60e3 })).toString("base64url");
  return `${body}.${sign(purpose, body)}`;
}
export function readNote<T>(purpose: string, note: string | undefined): T | null {
  const [body, sig] = (note ?? "").split(".");
  if (!body || !sig || !same(sig, sign(purpose, body))) return null;
  const data = JSON.parse(Buffer.from(body, "base64url").toString());
  return data.exp > Date.now() ? data : null;
}

// ---- checking what people type
export const cleanName = (s: string) => s.normalize("NFC").replace(/[\p{Cc}\p{Cf}]/gu, "").replace(/\s+/g, " ").trim().slice(0, 30);
export const cleanEmail = (s: string) => { const e = s.trim().toLowerCase(); return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null; };
export const goodPassword = (s: string) => s.length >= 8 && s.length <= 128;
export const cleanZone = (s: string) => { try { new Intl.DateTimeFormat("en", { timeZone: s }); return s || "UTC"; } catch { return "UTC"; } };

// The first confirmed person runs the group. The database allows only one, even if two arrive together.
async function maybeRunGroup(q: Query, id: string) {
  await q("update users set runs_group = true where id = $1 and not exists (select 1 from users where runs_group)", [id]).catch((e) => { if (e?.code !== "23505") throw e; });
}

// Everyone gets a username to be found by. It starts as their name, a dash and a number. Nobody can type a dash, so it can't clash with a chosen one.
const nameThem = (q: Query, id: string) => q("update users set username = coalesce(nullif(left(regexp_replace(lower(name), '[^a-z0-9]+', '', 'g'), 14), ''), 'friend') || '-' || id where id = $1 and username is null", [id]);
const TAKEN = "Someone already has that username.", tidyName = (typed: string) => typed.trim().toLowerCase().replace(/^@/, ""), GOOD = /^[a-z0-9_]{3,20}$/;
// What's wrong with a username, or nothing. Asked before a PIN goes out, and again before it's used up.
export async function usernameProblem(q: Query, userId: string, typed: string): Promise<string | null> {
  const name = tidyName(typed);
  if (!GOOD.test(name)) return "Use 3 to 20 letters, numbers or underscores.";
  const [has] = await q<{ mine: boolean }>("select id = $2 as mine from users where username = $1", [name, userId]);
  return has?.mine ? "That's already your username." : has || isBot(name) ? TAKEN : null;
}
// Three free ones made from their name.
export async function usernameIdeas(q: Query, name: string): Promise<string[]> {
  const [first = "friend", ...rest] = name.toLowerCase().normalize("NFD").replace(/[^a-z0-9\s]/g, "").split(/\s+/).filter(Boolean), last = rest.at(-1) ?? "";
  const all = [...new Set([first + last, `${first}_${last[0] ?? "s"}`, `${first}_studies`, first, ...Array.from({ length: 30 }, (_, i) => `${first.slice(0, 16)}_${i + 2}`)])].filter((n) => GOOD.test(n) && !isBot(n));
  const taken = new Set((await q<{ username: string }>("select username from users where username = any($1::text[])", [all])).map((u) => u.username));
  return all.filter((n) => !taken.has(n)).slice(0, 3);
}
export async function setUsername(q: Query, userId: string, typed: string): Promise<string | null> {
  const name = tidyName(typed);
  if (!GOOD.test(name)) return "Use 3 to 20 letters, numbers or underscores.";
  if (isBot(name)) return TAKEN;
  try { await q("update users set username = $2 where id = $1", [userId, name]); return null; }
  catch (e) { if ((e as { code?: string }).code === "23505") return TAKEN; throw e; }
}

// ---- staying signed in
export async function startLogin(q: Query, userId: string, kind: "site" | "notch" = "site") {
  const token = newToken();
  await q("delete from logins where expires_at < now()");
  const made = await q("insert into logins (token_hash, user_id, expires_at, kind) select $1, id, now() + make_interval(days => $3), $4 from users where id = $2 and banned_at is null returning 1", [sha256(token), userId, SESSION_DAYS, kind]);
  return made.length ? token : ""; // empty: they're banned
}
export async function personFor(q: Query, token: string | undefined, kind: "site" | "notch" = "site"): Promise<Person | null> {
  if (!token) return null;
  const [p] = await q<Person>(`select u.id::text, u.name, u.email, u.time_zone, u.runs_group, u.username, u.seen_on::text as seen, u.email = '${MAIL}' and u.google_sub is not null as admin
    from logins l join users u on u.id = l.user_id where l.token_hash = $1 and l.expires_at > now() and l.kind = $2 and u.banned_at is null`, [sha256(token), kind]);
  return p ?? null;
}
export const endLogin = (q: Query, token: string) => q("delete from logins where token_hash = $1", [sha256(token)]);

// ---- links sent by email. Returns null when one went out in the last minute, so nobody's inbox gets flooded.
export async function emailToken(q: Query, userId: string, purpose: "confirm" | "reset", hours: number) {
  const token = newToken();
  const made = await q(
    `insert into email_tokens (token_hash, user_id, purpose, expires_at)
     select $1, $2, $3, now() + make_interval(hours => $4)
     where not exists (select 1 from email_tokens where user_id = $2 and purpose = $3 and created_at > now() - interval '1 minute')
     returning 1`, [sha256(token), userId, purpose, hours]);
  return made.length ? token : null;
}

// ---- email and password
// Anyone can sign up, so a bot could have us email strangers until Gmail blocks us. Past this many unconfirmed sign-ups in an hour, new ones wait.
export const MOST_UNCONFIRMED = 20;
export const tooManySignUps = async (q: Query) => (await q<{ n: number }>("select count(*)::int as n from users where email_verified_at is null and created_at > now() - interval '1 hour'"))[0].n >= MOST_UNCONFIRMED;
export async function register(q: Query, d: { name: string; email: string; password: string; timeZone: string }) {
  const [u] = await q<{ id: string }>(
    "insert into users (name, email, password_hash, time_zone) values ($1, $2, $3, $4) on conflict (email) do nothing returning id",
    [d.name, d.email, await hashPassword(d.password), cleanZone(d.timeZone)]);
  if (u) await nameThem(q, u.id);
  return u?.id ?? null; // null: that address already has an account
}
export async function confirmEmail(q: Query, token: string) {
  const [u] = await q<{ id: string }>(
    `with t as (update email_tokens set used_at = now() where token_hash = $1 and purpose = 'confirm' and used_at is null and expires_at > now() returning user_id)
     update users set email_verified_at = coalesce(email_verified_at, now()) where id in (select user_id from t) returning id`, [sha256(token)]);
  if (u) await maybeRunGroup(q, u.id);
  return u?.id ?? null;
}

export type SignIn = { ok: true; id: string } | { ok: false; why: "wrong" | "locked" | "unconfirmed"; id?: string };
export async function signIn(q: Query, email: string, password: string): Promise<SignIn> {
  const [u] = await q("select id, password_hash, email_verified_at from users where email = $1", [email]);
  if (!u) { await checkPassword(password, null); return { ok: false, why: "wrong" }; }
  // The try is counted before the password is checked, so many guesses sent at once can't slip past the limit.
  const [counted] = await q(
    `update users set
       failed_tries = case when locked_until is null then failed_tries + 1 else 1 end,
       locked_until = case when locked_until is null and failed_tries + 1 >= $2 then now() + make_interval(mins => $3) end
     where id = $1 and (locked_until is null or locked_until <= now()) returning locked_until`, [u.id, MAX_TRIES, LOCK_MINUTES]);
  if (!counted) return { ok: false, why: "locked" };
  if (!(await checkPassword(password, u.password_hash))) return { ok: false, why: counted.locked_until ? "locked" : "wrong" };
  await q("update users set failed_tries = 0, locked_until = null where id = $1", [u.id]);
  return u.email_verified_at ? { ok: true, id: u.id } : { ok: false, why: "unconfirmed", id: u.id };
}

// A reset link proves the address is theirs, so it also confirms it, lifts a lock and signs out every device.
export async function resetPassword(q: Query, token: string, password: string) {
  const [u] = await q<{ id: string }>(
    `with t as (update email_tokens set used_at = now() where token_hash = $1 and purpose = 'reset' and used_at is null and expires_at > now() returning user_id),
          out as (delete from logins where user_id in (select user_id from t))
     update users set password_hash = $2, email_verified_at = coalesce(email_verified_at, now()), failed_tries = 0, locked_until = null
     where id in (select user_id from t) returning id`, [sha256(token), await hashPassword(password)]);
  if (u) await maybeRunGroup(q, u.id);
  return u?.id ?? null;
}

// ---- deleting your own account or changing your username: a PIN by email first, so a phone left open isn't enough
export type PinFor = "delete" | "username";
export const PIN_MINUTES = 15, PINS_A_DAY = 5;
const pinHash = (userId: string, salt: string, pin: string) => `${salt}.${sign("pin", `${userId}:${salt}:${pin}`)}`;
export async function newPin(q: Query, userId: string, use: PinFor = "delete"): Promise<{ pin: string } | { no: "recent" | "limit" }> {
  const pin = String(randomInt(1e6)).padStart(6, "0");
  const [made] = await q(
    `insert into email_tokens (token_hash, user_id, purpose, expires_at)
     select $1, $2, $5, now() + make_interval(mins => $3)
     where not exists (select 1 from email_tokens where user_id = $2 and purpose = $5 and created_at > now() - interval '1 minute')
       and (select count(*) from email_tokens where user_id = $2 and purpose = $5 and created_at > now() - interval '1 day') < $4
     returning 1`, [pinHash(userId, newToken(), pin), userId, PIN_MINUTES, PINS_A_DAY, use]);
  if (made) return { pin };
  const [recent] = await q("select 1 from email_tokens where user_id = $1 and purpose = $2 and created_at > now() - interval '1 minute'", [userId, use]);
  return { no: recent ? "recent" : "limit" };
}
// Only the newest PIN counts. The try is counted before it's compared, so many guesses sent at once can't slip past the limit.
export async function checkPin(q: Query, userId: string, typed: string, use: PinFor = "delete"): Promise<"right" | "wrong" | "over"> {
  const [t] = await q<{ token_hash: string; tries: number }>(
    `update email_tokens set tries = tries + 1
     where token_hash = (select token_hash from email_tokens where user_id = $1 and purpose = $3 order by created_at desc limit 1)
       and used_at is null and expires_at > now() and tries < $2 returning token_hash, tries`, [userId, MAX_TRIES, use]);
  if (!t) return "over";
  if (!same(t.token_hash, pinHash(userId, t.token_hash.split(".")[0], typed.replace(/\D/g, "")))) return t.tries >= MAX_TRIES ? "over" : "wrong";
  const used = await q("update email_tokens set used_at = now() where token_hash = $1 and used_at is null returning 1", [t.token_hash]);
  return used.length ? "right" : "over";
}
// Everything someone saved goes with them. Groups they leave empty go too, and if they ran the site, whoever has been here longest takes over.
export async function deleteAccount(q: Query, userId: string) {
  await q("delete from users where id = $1", [userId]);
  await q("delete from study_groups g where not exists (select 1 from group_members m join users u on u.id = m.user_id where m.group_id = g.id and m.joined_at is not null and u.bot_at is null)");
  const [next] = await q<{ id: string }>("select id from users where email_verified_at is not null and bot_at is null and banned_at is null order by id limit 1");
  if (next) await maybeRunGroup(q, next.id);
}

// ---- Google
export async function googleSignIn(q: Query, g: GoogleProfile, timeZone: string): Promise<{ id: string } | { error: "other_google" }> {
  const [known] = await q<{ id: string }>("select id from users where google_sub = $1", [g.sub]);
  if (known) return known;
  // Same address, already here: link it. If nobody ever confirmed that account, someone else may have
  // made it with this address, so its password stops working and it's signed out everywhere.
  const [linked] = await q<{ id: string }>(
    `with u as (select id, email_verified_at is null as unproven from users where email = $2 and google_sub is null),
          out as (delete from logins where user_id in (select id from u where unproven))
     update users set google_sub = $1, password_hash = case when u.unproven then null else password_hash end, email_verified_at = coalesce(email_verified_at, now())
     from u where users.id = u.id returning users.id`, [g.sub, g.email]);
  if (linked) { await maybeRunGroup(q, linked.id); return linked; }
  const [taken] = await q("select 1 from users where email = $1", [g.email]);
  if (taken) return { error: "other_google" };
  const [made] = await q<{ id: string }>(
    "insert into users (name, email, google_sub, email_verified_at, time_zone) values ($1, $2, $3, now(), $4) on conflict do nothing returning id",
    [cleanName(g.name) || cleanName(g.email.split("@")[0]) || "Friend", g.email, g.sub, cleanZone(timeZone)]);
  if (!made) return { error: "other_google" };
  await nameThem(q, made.id);
  await maybeRunGroup(q, made.id);
  return made;
}

// Only whoever runs the group can remove someone, and not themselves. Everything that person saved goes too.
export async function removePerson(q: Query, runnerId: string, id: string) {
  const [ok] = await q("select 1 from users where id = $2 and id <> $1 and not runs_group and exists (select 1 from users where id = $1 and runs_group)", [runnerId, id]);
  if (ok) await deleteAccount(q, id);
  return Boolean(ok);
}
