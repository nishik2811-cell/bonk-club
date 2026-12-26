// Who knows whom. One person asks, the other accepts or declines, and only accepted friends see anything about each other.
import type { Query } from "./db.ts";
import { PICTURE } from "./picture.ts";
import { progress, type Progress } from "./progress.ts";
import { may } from "./sees.ts";
import { timersNow } from "./timer.ts";

export type Someone = { id: string; name: string; username: string; picture: string | null };
export type Link = "you" | "friend" | "asked" | "asking" | "none"; // asked: you've asked them. asking: they've asked you.
export const HITS = ["bonk", "scratch", "slipper"] as const;
export type Hit = (typeof HITS)[number];
export const DID: Record<Hit, string> = { bonk: "bonked", scratch: "scratched", slipper: "threw a slipper at" };
export type Seen = { id: string; kind: Hit; why: string | null; day: string; from: string; to: string }; // from and to: a name, or "You"
export type CantHit = "studying" | "done" | "already" | "taken" | "yours";
export type Friend = Progress & { doing: "studying" | "active" | "break" | "paused" | null; subject: string; left: number; cant: CantHit | null; by: string | null }; // by: the friend who hit them today, when it wasn't you

// Someone who was turned down still sees "asked": nobody is told they were declined.
export const LINK = `case when u.id = $1 then 'you' when f.accepted_at is not null then 'friend' when f.from_id = $1 and not f.taken_back then 'asked' when f.to_id = $1 and f.declined_at is null and not f.taken_back then 'asking' else 'none' end as link`;
export const PAIR = "left join friendships f on (f.from_id = $1 and f.to_id = u.id) or (f.to_id = $1 and f.from_id = u.id)";
const WHO = `u.id::text, u.name, u.username, ${PICTURE}`;

export async function search(q: Query, me: string, typed: string) {
  const words = typed.trim().replace(/^@/, "").slice(0, 40).replace(/[\\%_]/g, "\\$&");
  if (words.replace(/\\/g, "").length < 2) return [];
  return q<Someone & { link: Link }>(
    `select ${WHO}, ${LINK} from users u ${PAIR} where u.email_verified_at is not null and u.banned_at is null and u.id <> $1 and (u.name ilike '%' || $2 || '%' or u.username ilike $2 || '%')
     order by u.username = lower($3) desc, u.name, u.id limit 10`, [me, words, typed.trim().replace(/^@/, "")]);
}
export async function personByUsername(q: Query, me: string, username: string) {
  const [p] = await q<Someone & { link: Link; time_zone: string; shows: boolean }>(`select ${WHO}, u.time_zone, ${may("u.id", "u.sees", "$1::bigint")} as shows, ${LINK} from users u ${PAIR} where u.username = $2 and u.email_verified_at is not null and u.banned_at is null`, [me, username]);
  return p ?? null;
}

// Asking someone who has already asked you makes you friends. If you had declined them, your request starts again the other way round.
// Says whether it left them something to answer.
export async function ask(q: Query, me: string, them: string) {
  if ((await q("update friendships set taken_back = false where from_id = $1 and to_id = $2 and taken_back returning 1", [me, them])).length) return false; // asked before: it's back on their list, without telling them again
  const [r] = await q<{ waiting: boolean }>(
    `insert into friendships as f (from_id, to_id) select $1, u.id from users u where u.id = $2 and u.id <> $1 and u.email_verified_at is not null and u.banned_at is null
     on conflict (least(from_id, to_id), greatest(from_id, to_id)) do update set
       from_id = case when f.declined_at is null and not f.taken_back then f.from_id else excluded.from_id end, to_id = case when f.declined_at is null and not f.taken_back then f.to_id else excluded.to_id end,
       accepted_at = case when f.declined_at is null and not f.taken_back then coalesce(f.accepted_at, now()) end, declined_at = null, taken_back = false, created_at = now()
     where f.to_id = excluded.from_id returning f.accepted_at is null as waiting`, [me, them])
    .catch((e) => { if (e?.code !== "23505") throw e; return []; }); // two taps at once: the first one counts
  return Boolean(r?.waiting);
}
const WAITING = "from_id = $2 and to_id = $1 and accepted_at is null and declined_at is null and not taken_back";
export const accept = (q: Query, me: string, them: string) => q(`update friendships set accepted_at = now() where ${WAITING}`, [me, them]);
export const decline = (q: Query, me: string, them: string) => q(`update friendships set declined_at = now() where ${WAITING}`, [me, them]);
export const takeBack = (q: Query, me: string, them: string) => q("update friendships set taken_back = true where from_id = $1 and to_id = $2 and accepted_at is null", [me, them]);
export const unfriend = (q: Query, me: string, them: string) =>
  q("delete from friendships where accepted_at is not null and ((from_id = $1 and to_id = $2) or (from_id = $2 and to_id = $1))", [me, them]);

export async function requests(q: Query, me: string) {
  const all = await q<Someone & { mine: boolean }>(
    `select ${WHO}, f.from_id = $1 as mine from friendships f join users u on u.id = case when f.from_id = $1 then f.to_id else f.from_id end
     where f.accepted_at is null and not f.taken_back and (f.from_id = $1 or (f.to_id = $1 and f.declined_at is null)) order by f.created_at desc`, [me]);
  return { theirs: all.filter((r) => !r.mine), yours: all.filter((r) => r.mine) };
}
export const friendIds = async (q: Query, me: string) => (await q<{ id: string }>("select friend_id::text as id from friends where user_id = $1", [me])).map((r) => r.id);

// The same few words on every page.
export const howToday = ({ done, total }: Friend["today"]) => (!total ? "Nothing set today" : done === total ? "All done today" : done ? `${done} of ${total} done` : "Nothing done yet");
export const doingNow = (f: Pick<Friend, "doing" | "subject" | "left">) => ({ studying: `Focusing${f.subject ? ` on ${f.subject}` : ""}, ${f.left} min left`, active: `${f.subject || "Focusing"}, ${f.left} min left`, break: `On a break, ${f.left} min left`, paused: "Paused" })[f.doing!];

const finished = (p: Progress) => p.today.done === p.today.total;
// Everything the friends page shows: how their day is going, whether they're studying, and whether you may hit them.
export const friendsNow = async (q: Query, me: string, zone: string, now = new Date()) => peopleNow(q, me, await friendIds(q, me), zone, now);
// The same for a study group. Hits are still only for friends: hit() looks among those.
export async function peopleNow(q: Query, me: string, ids: string[], zone: string, now = new Date()): Promise<Friend[]> {
  if (!ids.length) return [];
  const [people, timers, hits] = await Promise.all([progress(q, me, [...ids, me], zone, now), timersNow(q, me, ids),
    q<{ from: string; to: string; day: string; name: string | null }>(`select from_id::text as "from", to_id::text as "to", day::text, (select u.name from friends f join users u on u.id = f.friend_id where f.user_id = $1 and f.friend_id = p.from_id) as name from pokes p where to_id = any($2::bigint[])`, [me, [...ids, me]])]);
  const mine = people.find((p) => p.id === me)!, hitsOn = (to: Progress) => hits.filter((h) => h.to === to.id && h.day === to.day);
  return people.filter((p) => p.id !== me).map((p): Friend => {
    const t = timers.find((x) => x.id === p.id)!, doing = t.timer && t.timer.state !== "ready" ? (t.timer.state === "studying" && !t.timer.study ? "active" : t.timer.state) : null;
    const taken = hitsOn(p), own = taken.some((h) => h.from === me);
    return { ...p, doing, by: own ? null : taken.find((h) => h.name)?.name ?? null, subject: t.timer?.subject ?? "", left: !doing ? 0 : Math.ceil((doing === "paused" ? t.timer!.endsAt : t.timer!.endsAt - t.now) / 60e3),
      cant: finished(p) ? "done" : doing && doing !== "paused" ? "studying" : own ? "already" : taken.length ? "taken" : hitsOn(mine).some((h) => h.from === p.id) && !finished(mine) ? "yours" : null };
  }).sort((a, b) => Number(b.doing === "studying") - Number(a.doing === "studying") || Number(b.today.total > 0) - Number(a.today.total > 0) || a.name.localeCompare(b.name));
}

// What a hit is for, as true as it can be. No goal is named: the friends who read it may not be allowed to see that goal.
export const reason = (p: Pick<Progress, "rescue">) => (p.rescue > 2 ? `breaking a ${p.rescue - 1}-day streak` : p.rescue ? "missing a day" : "unfinished goals");
// One hit a day for each person, from whoever gets there first, so nobody's page is hit over and over for the same thing.
// Null when it landed, otherwise why it didn't. The same rules as the button, checked again here.
export async function hit(q: Query, me: string, zone: string, them: string, kind: Hit, now = new Date()): Promise<CantHit | "gone" | null> {
  const f = (await friendsNow(q, me, zone, now)).find((p) => p.id === them);
  if (!f) return "gone";
  if (f.cant) return f.cant;
  const made = await q("insert into pokes (from_id, to_id, day, kind, why) values ($1, $2, $3::date, $4, $5) on conflict do nothing returning id", [me, them, f.day, kind, reason(f)]);
  return made.length ? null : "taken";
}
export const lastWhy = async (q: Query, me: string, them: string) => (await q<{ why: string | null }>("select why from pokes where from_id = $1 and to_id = $2 order by id desc limit 1", [me, them]))[0]?.why ?? "unfinished goals";
// Who hit whom since yesterday, and what for. Only between people you're friends with, and not for someone who keeps how they're doing to themselves.
export const lately = (q: Query, me: string, today: string) => q<Seen>(
  `select p.id::text, p.kind, p.why, p.day::text, case when a.id = $1 then 'You' else a.name end as "from", case when b.id = $1 then 'you' else b.name end as "to"
   from pokes p join users a on a.id = p.from_id join users b on b.id = p.to_id
   where p.day >= $2::date - 1 and (a.id = $1 or exists (select 1 from friends f where f.user_id = $1 and f.friend_id = a.id)) and (b.id = $1 or exists (select 1 from friends f where f.user_id = $1 and f.friend_id = b.id))
     and ${may("b.id", "b.sees", "$1::bigint")} order by p.id desc limit 20`, [me, today]);
export type Landed = { id: string; kind: Hit; name: string; why?: string | null };
// Each hit plays once, wherever it's opened first. Ones older than two days are let go.
export async function takeHits(q: Query, me: string) {
  const rows = await q<Landed & { fresh: boolean }>(
    `update pokes p set seen_at = now() from users u where u.id = p.from_id and p.to_id = $1 and p.seen_at is null
     returning p.id::text, p.kind, p.why, u.name, (p.created_at > now() - interval '2 days' and exists (select 1 from friends f where f.user_id = $1 and f.friend_id = p.from_id)) as fresh`, [me]);
  return rows.filter((r) => r.fresh).sort((a, b) => Number(a.id) - Number(b.id)).map(({ id, kind, name, why }) => ({ id, kind, name, why }));
}
// The notch gives a small heads-up once, and only for hits that haven't played on the site. The site still plays them in full.
export const NOTCH_HITS = 3; // the newest few, so coming back to a pile of them doesn't take over
export async function tellHits(q: Query, me: string) {
  const rows = await q<Landed>(
    `update pokes p set told_at = now() from users u where u.id = p.from_id and p.to_id = $1 and p.seen_at is null and p.told_at is null
       and p.created_at > now() - interval '2 days' and exists (select 1 from friends f where f.user_id = $1 and f.friend_id = p.from_id)
     returning p.id::text, p.kind, u.name`, [me]);
  return rows.sort((a, b) => Number(a.id) - Number(b.id)).slice(-NOTCH_HITS);
}
export async function waiting(q: Query, me: string) {
  const [n] = await q<{ hits: number; asks: number }>(`select (select count(*) from pokes where to_id = $1 and seen_at is null)::int as hits,
    ((select count(*) from friendships where to_id = $1 and accepted_at is null and declined_at is null) + (select count(*) from group_members m where m.user_id = $1 and m.joined_at is null and exists (select 1 from group_members o where o.group_id = m.group_id and o.joined_at is not null)))::int as asks`, [me]);
  return n;
}
