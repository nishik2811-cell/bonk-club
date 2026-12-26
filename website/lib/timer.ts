// The study timer. One row per round; where someone is in it (studying, paused, on a break, ready for the
// next round) is always worked out from the times, so nothing has to run while they're away.
import type { Query } from "./db.ts";
import { may } from "./sees.ts";

export type Lengths = { focus: number; rest: number; long: number };
export type Timer = { state: "studying" | "paused" | "break" | "ready"; goal_id: string | null; subject: string; study: boolean; round: number; next: number; // study: whether its goal has a set time, so it counts as focus time
  endsAt: number; // when the round or break ends, in ms; while paused, how long is left
  length: number; // of the round or break, in ms
};
export const SUBJECT = 80; // letters
export const ROUNDS = 4, FORGET_HOURS = 3; // after this long away, counting starts again at round 1

type Row = { goal_id: string | null; subject: string | null; study: boolean; round: number; planned: number; started: number; paused: number | null; idle: number; ended: number | null };
export function timerState(r: Row | undefined, l: Lengths, now: number): Timer | null {
  if (!r || r.ended !== null) return null;
  const length = r.planned * 60e3, endsAt = r.started + r.idle * 1000 + length, base = { goal_id: r.goal_id, subject: r.subject ?? "", study: r.study, round: r.round, next: (r.round % ROUNDS) + 1 };
  if (r.paused !== null) return { ...base, state: "paused", endsAt: Math.max(0, endsAt - r.paused), length };
  if (now < endsAt) return { ...base, state: "studying", endsAt, length };
  const rest = (r.round % ROUNDS === 0 ? l.long : l.rest) * 60e3;
  if (now < endsAt + rest) return { ...base, state: "break", endsAt: endsAt + rest, length: rest };
  return now < endsAt + FORGET_HOURS * 3600e3 ? { ...base, state: "ready", endsAt: 0, length: 0 } : null;
}

const FINISHED = "paused_at is null and now() >= started_at + make_interval(secs => paused_seconds + planned_minutes * 60)";
const ms = (c: string) => `(extract(epoch from ${c}) * 1000)::float8`;
export async function setLengths(q: Query, userId: string, l: Lengths) {
  const fits = (n: number, most: number) => Number.isInteger(n) && n >= 1 && n <= most;
  if (!fits(l.focus, 120) || !fits(l.rest, 60) || !fits(l.long, 90)) return false;
  await q("update users set focus_minutes = $2, break_minutes = $3, long_break_minutes = $4 where id = $1", [userId, l.focus, l.rest, l.long]);
  return true;
}

// The database's clock decides, and is sent along, so a phone with the wrong time still counts right.
export type TimerNow = { id: string; timer: Timer | null; now: number; lengths: Lengths };
export async function timersNow(q: Query, viewer: string, ids: string[]): Promise<TimerNow[]> {
  const rows = await q<Row & Lengths & { id: string; now: number }>(
    `select u.id::text, u.focus_minutes as focus, u.break_minutes as rest, u.long_break_minutes as "long", ${ms("now()")} as now, s.goal_id::text, case when ${may("u.id", "g.sees", "$2::bigint")} then s.subject end as subject, g.target_minutes is not null as study, s.round,
       s.planned_minutes as planned, ${ms("s.started_at")} as started, ${ms("s.paused_at")} as paused, s.paused_seconds as idle, ${ms("s.ended_at")} as ended
     from users u left join lateral (select * from sessions where user_id = u.id and started_at is not null order by started_at desc, id desc limit 1) s on true
     left join goals g on g.id = s.goal_id
     where u.id = any($1::bigint[])`, [ids, viewer]);
  return rows.map((r) => {
    const lengths = { focus: r.focus, rest: r.rest, long: r.long };
    return { id: r.id, timer: r.started !== null ? timerState(r, lengths, r.now) : null, now: r.now, lengths };
  });
}
export const timerKey = (t: Timer | null) => (t ? [t.state, t.round, Math.round(t.endsAt)].join() : ""); // changes whenever the clock should
export const timerNow = async (q: Query, userId: string) => (await timersNow(q, userId, [userId]))[0];

const cleanName = (s: string) => s.normalize("NFC").replace(/[\p{Cc}\p{Cf}]/gu, "").trim().slice(0, SUBJECT);
export async function startRound(q: Query, userId: string, today: string, goalId: string, subject: string) {
  const { timer, lengths } = await timerNow(q, userId);
  await q(`update sessions set open = false where user_id = $1 and open and ${FINISHED}`, [userId]);
  // By the goal's line, not the version: the page may still be showing yesterday's.
  // Only one can be open per person: the database refuses a second, even from two taps at once.
  const name = cleanName(subject), round = timer ? timer.next : 1;
  if (!goalId) return (await q("insert into sessions (user_id, day, subject, round, planned_minutes, started_at, open) values ($1, $2::date, nullif($3, ''), $4, $5, now(), true) on conflict (user_id) where open do nothing returning id", [userId, today, name, round, lengths.focus])).length > 0;
  const made = await q(
    `insert into sessions (goal_id, user_id, day, subject, round, planned_minutes, started_at, open)
     select g.id, g.user_id, $3::date, coalesce(nullif($4, ''), case when g.target_minutes is null then left(g.title, 40) end), $5, $6, now(), true from goals g
     where g.user_id = $1 and coalesce(g.line, g.id) = (select coalesce(line, id) from goals where id = $2) and g.starts_on <= $3::date and (g.ends_on is null or g.ends_on >= $3::date)
     on conflict (user_id) where open do nothing returning id`,
    [userId, goalId, today, name, round, lengths.focus]);
  return made.length > 0;
}
// What the notch offers to start: the last one timed first, with its subject if that was today, then study goals before the rest.
export const studyGoals = (q: Query, userId: string, today: string) => q<{ id: string; title: string; subject: string; studied: boolean; study: boolean }>(
  `select g.id::text, g.title, coalesce(case when l.day = $2::date then l.subject end, '') as subject, l.day is not null as studied, g.target_minutes is not null as study from goals g
   left join lateral (select s.day, s.subject, s.started_at from sessions s join goals o on o.id = s.goal_id where s.user_id = $1 and s.started_at is not null and coalesce(o.line, o.id) = coalesce(g.line, g.id) order by s.started_at desc limit 1) l on true
   where g.user_id = $1 and g.starts_on <= $2::date and (g.ends_on is null or g.ends_on >= $2::date) order by l.started_at desc nulls last, g.target_minutes is null, g.id limit 3`, [userId, today]);
// Started without a name, on the site or in the notch: "New session 1", then 2, until it's renamed. The gym keeps its own name.
const NEW = "^New session (\\d{1,4})$";
export const newName = async (q: Query, userId: string, day: string, goal: string) => (await q<{ name: string }>(
  `select 'New session ' || coalesce((select max(substring(subject from '${NEW}')::int) from sessions where user_id = $1 and day = $2::date), 0) + 1 as name where $3 = '' or exists (select 1 from goals where id::text = $3 and user_id = $1 and target_minutes is not null)`, [userId, day, goal]))[0]?.name ?? "";
// What it was called, if the last thing today had no goal.
export const lastLoose = async (q: Query, userId: string, today: string) => (await q<{ goal_id: string | null; subject: string | null }>("select goal_id, subject from sessions where user_id = $1 and started_at is not null and day = $2::date order by started_at desc, id desc limit 1", [userId, today])).flatMap((s) => (s.goal_id === null ? [s.subject ?? ""] : []))[0] ?? null;
// The goal picked in the notch, or whatever was timed last. A goal that is only ticked off never starts by itself the first time.
export async function startFrom(q: Query, userId: string, today: string, goal?: string) {
  if (goal) return void (await startRound(q, userId, today, goal, await newName(q, userId, today, goal)));
  const loose = await lastLoose(q, userId, today), g = loose === null ? (await studyGoals(q, userId, today)).find((g) => g.studied || g.study) : { id: "", subject: loose };
  if (g) await startRound(q, userId, today, g.id, g.subject);
}
// The next round carries on with the same goal and subject.
export async function nextRound(q: Query, userId: string, today: string) {
  const { timer: t } = await timerNow(q, userId);
  if (t) await startRound(q, userId, today, t.goal_id ?? "", t.subject);
}
export const pauseRound = (q: Query, userId: string) => q(`update sessions set paused_at = now() where user_id = $1 and open and paused_at is null and not (${FINISHED})`, [userId]);
export const resumeRound = (q: Query, userId: string) =>
  q("update sessions set paused_seconds = paused_seconds + extract(epoch from now() - paused_at)::int, paused_at = null where user_id = $1 and open and paused_at is not null", [userId]);
// Ending early keeps the minutes done so far.
export const endRound = (q: Query, userId: string) => q(`update sessions set ended_at = coalesce(paused_at, now()), paused_at = null, open = false where user_id = $1 and open and not (${FINISHED})`, [userId]);
// Leaving during a break, or not wanting another round: the finished round stays counted in full.
export const stopRounds = (q: Query, userId: string) =>
  q(`update sessions set ended_at = started_at + make_interval(secs => paused_seconds + planned_minutes * 60), open = false
     where id = (select id from sessions where user_id = $1 and started_at is not null order by started_at desc, id desc limit 1) and ended_at is null and ${FINISHED}`, [userId]);

// Its time goes with it. The one that's going now stops.
export const removeRound = async (q: Query, userId: string, day: string, id: string) => (await q("delete from sessions where id = $3 and user_id = $1 and day = $2::date and started_at is not null returning 1", [userId, day, id])).length > 0;
// Rounds that carried on from the same "New session 1" are one session, so they're renamed together.
// "goal" also moves its time to another goal, or to none with "".
export async function renameRound(q: Query, userId: string, day: string, id: string, name: string, goal?: string) {
  const to = cleanName(name);
  return !!to && (await q(`update sessions s set subject = $4, goal_id = case when $5::text is null then s.goal_id when $5 = '' then null else (select g.id from goals g where g.id::text = $5 and g.user_id = $1) end from sessions o where o.id = $3 and o.user_id = $1 and o.day = $2::date and s.user_id = $1 and s.day = o.day and s.started_at is not null
    and (s.id = o.id or (o.subject ~ '${NEW}' and s.subject = o.subject)) and (coalesce($5, '') = '' or exists (select 1 from goals g where g.id::text = $5 and g.user_id = $1)) returning 1`, [userId, day, id, to, goal ?? null])).length > 0;
}
export const todaysRounds = (q: Query, userId: string, day: string) => q<{ id: string; line: string | null; title: string; subject: string; study: boolean; minutes: number; at: string }>(
  `select s.id::text, coalesce(g.line, g.id)::text as line, coalesce(g.title, 'Focus session') as title, coalesce(s.subject, '') as subject, g.target_minutes is not null as study, to_char(s.started_at at time zone u.time_zone, 'HH24:MI') as at,
     (greatest(0, least(s.planned_minutes * 60, extract(epoch from coalesce(s.ended_at, s.paused_at, now()) - s.started_at) - s.paused_seconds)) / 60)::int as minutes
   from sessions s left join goals g on g.id = s.goal_id join users u on u.id = s.user_id where s.user_id = $1 and s.day = $2::date and s.started_at is not null order by s.started_at desc`, [userId, day]);
