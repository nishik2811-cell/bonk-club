// Google Classroom: what's due and not handed in yet. It asks Google for read-only access to someone's classes and their
// own work, and what teachers posted if they allow it. It keeps only the work that's still open.
import type { Trouble } from "./named.ts";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import type { Query } from "./db.ts";
import { place } from "./google.ts";
import { siteUrl } from "./site.ts";

export type Homework = { id: string; course: string; title: string; link: string | null; due: number };
export type LinkState = { checked: number | null; expired: boolean; problem: Trouble | null };
const SCOPES = ["https://www.googleapis.com/auth/classroom.courses.readonly", "https://www.googleapis.com/auth/classroom.coursework.me.readonly"];
// What teachers post, for picking lectures. Everything else works without these two.
const POSTED = { courseWorkMaterials: ["courseWorkMaterial", "https://www.googleapis.com/auth/classroom.courseworkmaterials.readonly"], announcements: ["announcements", "https://www.googleapis.com/auth/classroom.announcements.readonly"] } as const;
const KEEP_LATE_DAYS = 14, CHECK_EVERY = "30 minutes", MOST_PAGES = 5;
const redirectUri = () => `${siteUrl()}/auth/classroom/callback`;

// ---- the key Google gives us is kept encrypted, so a copy of the database alone can't open anyone's Classroom
const key = () => {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET must be set to at least 32 characters");
  return Buffer.from(hkdfSync("sha256", s, "", "classroom", 32));
};
export function seal(text: string) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key(), iv), body = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}
export function unseal(sealed: string) {
  const b = Buffer.from(sealed, "base64url"), d = createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12), { authTagLength: 16 });
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}

// ---- talking to Google
export const classroomUrl = (state: string) => `${place("https://accounts.google.com/o/oauth2/v2/auth", process.env.TEST_GOOGLE_AUTH_URL)}?` +
  new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: redirectUri(), response_type: "code", scope: [...SCOPES, ...Object.values(POSTED).map(([, s]) => s)].join(" "), state, access_type: "offline", prompt: "consent select_account" });
// Only the files someone picks from their Drive. No key to keep: this one stops working after an hour, and goes to their browser.
const DRIVE = "https://www.googleapis.com/auth/drive.file";
export const driveUrl = (state: string) => `${place("https://accounts.google.com/o/oauth2/v2/auth", process.env.TEST_GOOGLE_AUTH_URL)}?` +
  new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: redirectUri(), response_type: "code", scope: DRIVE, state, prompt: "select_account" });
export async function driveKey(code: string) {
  const t = await token({ grant_type: "authorization_code", code, redirect_uri: redirectUri() });
  return (t.scope ?? "").split(" ").includes(DRIVE) ? { value: t.access_token, until: Date.now() + ((t.expires_in ?? 3600) - 120) * 1000 } : null;
}
class Expired extends Error {}
class Refused extends Error { why: Trouble; constructor(message: string, why: Trouble) { super(message); this.why = why; } }
// Google says why in one of two places: a reason of its own, or a word with an @ in front of the message.
async function refused(r: Response) {
  const e = (await r.json().catch(() => null))?.error, said = String(e?.message ?? ""), reason = String(e?.details?.find((d: any) => d?.reason)?.reason ?? /^@(\w+)/.exec(said)?.[1] ?? e?.status ?? "no reason");
  return new Refused(`Classroom answered ${r.status}: ${words(reason, 60)}`, reason === "SERVICE_DISABLED" || /has not been used in project/.test(said) ? "off" : /^Classroom(Api)?Disabled$/.test(reason) ? "blocked" : "failed");
}
const whyOf = (e: unknown): Trouble => (e instanceof Refused ? e.why : "failed");
async function token(ask: Record<string, string>) {
  const r = await fetch(place("https://oauth2.googleapis.com/token", process.env.TEST_GOOGLE_TOKEN_URL), { method: "POST", signal: AbortSignal.timeout(10e3), body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, ...ask }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw j?.error === "invalid_grant" ? new Expired() : new Error(`Google answered ${r.status}`);
  return j as { access_token: string; refresh_token?: string; scope?: string; expires_in?: number };
}
async function pages(path: string, ask: Record<string, string>, list: string, access: string) {
  const all: any[] = [];
  let next = "";
  for (let i = 0; i < MOST_PAGES; i++) {
    const r = await fetch(`${place("https://classroom.googleapis.com", process.env.TEST_CLASSROOM_URL)}/v1/${path}?${new URLSearchParams({ ...ask, pageSize: "100", ...(next && { pageToken: next }) })}`, { headers: { authorization: `Bearer ${access}` }, signal: AbortSignal.timeout(15e3) });
    if (!r.ok) throw await refused(r);
    const j = await r.json();
    all.push(...(j[list] ?? []));
    if (!(next = j.nextPageToken ?? "")) break;
  }
  return all;
}
// Google gives the date and time in UTC, and leaves out an hour or minute that's zero. No time at all means 23:59.
export function dueAt(w: any): number | null {
  const d = w?.dueDate;
  if (!d?.year || !d.month || !d.day) return null;
  return w.dueTime ? Date.UTC(d.year, d.month - 1, d.day, w.dueTime.hours ?? 0, w.dueTime.minutes ?? 0) : Date.UTC(d.year, d.month - 1, d.day, 23, 59);
}
const HANDED_IN = ["TURNED_IN", "RETURNED"];
const words = (s: unknown, most: number) => String(s ?? "").replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, most);

export async function sync(q: Query, me: string, now = Date.now()) {
  const [row] = await q<{ token: string }>("update classroom set checked_at = now() where user_id = $1 and not expired returning token", [me]);
  if (!row) return;
  try {
    const { access_token } = await token({ grant_type: "refresh_token", refresh_token: unseal(row.token) });
    const courses = await pages("courses", { studentId: "me", courseStates: "ACTIVE" }, "courses", access_token);
    const got = await Promise.allSettled(courses.map(async (c) => {
      const at = `courses/${encodeURIComponent(c.id)}/courseWork`;
      const [work, mine] = await Promise.all([pages(at, { orderBy: "dueDate desc" }, "courseWork", access_token), pages(`${at}/-/studentSubmissions`, { userId: "me" }, "studentSubmissions", access_token)]);
      const done = new Set(mine.filter((s) => HANDED_IN.includes(s.state)).map((s) => s.courseWorkId));
      return work.flatMap((w) => {
        const due = dueAt(w);
        return !due || done.has(w.id) || due < now - KEEP_LATE_DAYS * 864e5 ? [] : [{ course_id: String(c.id), id: String(w.id), course: words(c.name, 80), title: words(w.title, 160) || "Untitled",
          link: /^https:\/\/classroom\.google\.com\//.test(w.alternateLink) ? w.alternateLink : null, due_at: new Date(due).toISOString() }];
      });
    }));
    const failed = courses.filter((_, i) => got[i].status === "rejected").map((c) => String(c.id)); // these keep what was there
    if (failed.length) console.error(`[classroom] ${failed.length} of ${courses.length} classes couldn't be read`);
    const rows = got.flatMap((g) => (g.status === "fulfilled" ? g.value : []));
    await q("delete from homework where user_id = $1 and course_id <> all($2::text[]) and (course_id, id) not in (select r.course_id, r.id from json_to_recordset($3::text::json) as r(course_id text, id text))", [me, failed, JSON.stringify(rows)]);
    await q(`insert into homework (user_id, course_id, id, course, title, link, due_at) select c.user_id, r.* from classroom c, json_to_recordset($2::text::json) as r(course_id text, id text, course text, title text, link text, due_at timestamptz) where c.user_id = $1
      on conflict (user_id, course_id, id) do update set course = excluded.course, title = excluded.title, link = excluded.link, due_at = excluded.due_at`, [me, JSON.stringify(rows)]);
    await q("update classroom set problem = null where user_id = $1 and problem is not null", [me]);
  } catch (e) {
    if (e instanceof Expired) await q("update classroom set expired = true where user_id = $1", [me]);
    else { console.error("[classroom]", (e as Error).message); await q("update classroom set problem = $2 where user_id = $1", [me, whyOf(e)]); }
  }
}

// ---- the files teachers posted, class by class, newest first. Read when someone asks to see them, and not kept.
export type PostedFile = { id: string; title: string; post: string; at: number };
export type PostedClass = { id: string; name: string; files: PostedFile[]; other: number; failed: boolean };
const KINDS = /\.(\w{2,5})$/, READABLE = /^https:\/\/docs\.google\.com\/(a\/[^/]+\/)?(presentation|document)\//;
export async function posted(q: Query, me: string): Promise<PostedClass[] | "connect" | "again" | Trouble> {
  const [row] = await q<{ token: string; expired: boolean }>("select token, expired from classroom where user_id = $1", [me]);
  if (!row) return "connect";
  if (row.expired) return "again";
  try {
    const { access_token, scope = "" } = await token({ grant_type: "refresh_token", refresh_token: unseal(row.token) });
    const kinds = Object.entries(POSTED).filter(([, [, s]]) => scope.split(" ").includes(s));
    if (!kinds.length) return "again"; // connected before this existed, or the boxes weren't ticked
    const courses = await pages("courses", { studentId: "me", courseStates: "ACTIVE" }, "courses", access_token);
    const classes = await Promise.all(courses.map(async (c): Promise<PostedClass> => {
      const got = await Promise.allSettled(kinds.map(([path, [list]]) => pages(`courses/${encodeURIComponent(c.id)}/${path}`, {}, list, access_token))), files = new Map<string, PostedFile>(), other = new Set<string>();
      for (const p of got.flatMap((g) => (g.status === "fulfilled" ? g.value : []))) for (const m of p.materials ?? []) {
        const f = m.driveFile?.driveFile, title = words(f?.title, 160), end = KINDS.exec(title)?.[1].toLowerCase(), at = Date.parse(p.creationTime ?? p.updateTime) || 0;
        if (!f?.id || !title) continue;
        if (!READABLE.test(f.alternateLink) && end && !["pdf", "ppt", "pptx"].includes(end)) other.add(f.id); // pictures, videos and so on
        else if (!(files.get(f.id)?.at! >= at)) files.set(f.id, { id: String(f.id), title, post: words(p.title ?? p.text, 90), at });
      }
      return { id: String(c.id), name: words(c.name, 80), files: [...files.values()].sort((a, b) => b.at - a.at), other: other.size, failed: got.some((g) => g.status === "rejected") };
    }));
    return classes.sort((a, b) => (b.files[0]?.at ?? 0) - (a.files[0]?.at ?? 0));
  } catch (e) {
    if (e instanceof Expired) { await q("update classroom set expired = true where user_id = $1", [me]); return "again"; }
    console.error("[classroom]", (e as Error).message); return whyOf(e);
  }
}

// ---- connecting
export async function connect(q: Query, me: string, code: string): Promise<"connected" | "unticked"> {
  const t = await token({ grant_type: "authorization_code", code, redirect_uri: redirectUri() }), given = (t.scope ?? "").split(" ");
  // Google often gives back the coursework permission under its other name. It's the same one.
  const missing = SCOPES.filter((s) => !given.includes(s) && !given.includes(s.replace("coursework.me", "student-submissions.me")));
  if (!t.refresh_token || missing.length) { // Google lets people untick parts of it
    console.error("[classroom] not connected. Missing:", missing.join(" ") || "the key to keep checking", "| given:", t.scope);
    return "unticked";
  }
  await q("with old as (delete from homework where user_id = $1) insert into classroom (user_id, token) values ($1, $2) on conflict (user_id) do update set token = excluded.token, expired = false, checked_at = null, problem = null", [me, seal(t.refresh_token)]);
  await sync(q, me);
  return "connected";
}
export async function disconnect(q: Query, me: string) {
  const [gone] = await q<{ token: string }>("delete from classroom where user_id = $1 returning token", [me]);
  if (!gone) return;
  try { // our copy is gone either way; this also takes the permission back at Google
    const r = await fetch(place("https://oauth2.googleapis.com/revoke", process.env.TEST_GOOGLE_REVOKE_URL), { method: "POST", signal: AbortSignal.timeout(8e3), body: new URLSearchParams({ token: unseal(gone.token) }) });
    if (!r.ok) console.error(`[classroom] taking the permission back: Google answered ${r.status}`);
  } catch (e) { console.error("[classroom]", (e as Error).message); }
}
export const linkOf = async (q: Query, me: string): Promise<LinkState | undefined> => (await q<LinkState>("select (extract(epoch from checked_at) * 1000)::float8 as checked, expired, problem from classroom where user_id = $1", [me]))[0];
export const isStale = async (q: Query, me: string) => (await q(`select 1 from classroom where user_id = $1 and not expired and (checked_at is null or checked_at < now() - interval '${CHECK_EVERY}')`, [me])).length > 0;
export const homeworkOf = (q: Query, me: string) => q<Homework>("select course_id || '/' || id as id, course, title, link, (extract(epoch from due_at) * 1000)::float8 as due from homework where user_id = $1 and not hidden order by due_at, title", [me]);
export const hideWork = (q: Query, me: string, id: string) => q("update homework set hidden = true where user_id = $1 and course_id || '/' || id = $2", [me, id]);
export const showWork = (q: Query, me: string) => q("update homework set hidden = false where user_id = $1", [me]);
export const hiddenWork = async (q: Query, me: string) => (await q<{ n: number }>("select count(*)::int as n from homework where user_id = $1 and hidden", [me]))[0].n;

const dateIn = (zone: string, t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(t);
export function dueText(due: number, now: number, zone: string) {
  const days = Math.round((Date.parse(dateIn(zone, due)) - Date.parse(dateIn(zone, now))) / 864e5), time = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit" }).format(due);
  if (due < now) return days === 0 ? `Was due at ${time}` : `${-days} ${days === -1 ? "day" : "days"} late`;
  return days === 0 ? `Today, ${time}` : days === 1 ? `Tomorrow, ${time}` : days < 7 ? `${new Intl.DateTimeFormat("en", { timeZone: zone, weekday: "long" }).format(due)}, ${time}` : `${new Intl.DateTimeFormat("en", { timeZone: zone, day: "numeric", month: "short" }).format(due)}, ${time}`;
}
