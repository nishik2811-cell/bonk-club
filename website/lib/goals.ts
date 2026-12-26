// Goals and check-ins. The rule behind most of this: nothing you do today can make today easier.
// New goals start today; changing which days or how long, or removing a goal, starts tomorrow.
import type { Query } from "./db.ts";
import { addDays, weekday } from "./days.ts";
import { may, type Sees } from "./sees.ts";

export type GoalInput = { title: string; days: number; targetMinutes: number | null; sees?: Sees };
export type Goal = { sees: Sees; id: string; line: string; title: string; days: number; target_minutes: number | null; ends_on: string | null; is_new: boolean; planned: boolean;
  next: { days: number; target_minutes: number | null } | null };
export type Item = { line: string; id: string; title: string; target_minutes: number | null; minutes: number; by_hand: number; last: number; done: boolean }; // last: the newest bit of time, which can be removed

export const MOST_GOALS = 20, MOST_MINUTES = 16 * 60;

export function cleanGoal(d: { title: string; days: number[]; timed: boolean; minutes: number; sees?: Sees }): GoalInput | string {
  const title = d.title.normalize("NFC").replace(/[\p{Cc}\p{Cf}]/gu, "").replace(/\s+/g, " ").trim().slice(0, 60);
  if (!title) return "Give the goal a name.";
  const days = d.days.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6).reduce((mask, n) => mask | (1 << n), 0);
  if (!days) return "Pick at least one day.";
  if (d.timed && !(Number.isInteger(d.minutes) && d.minutes >= 5 && d.minutes <= MOST_MINUTES)) return "Pick a time between 5 minutes and 16 hours.";
  return { title, days, targetMinutes: d.timed ? d.minutes : null, sees: d.sees };
}

// A goal filled in by a plan stops when the plan does, also after it has been changed.
const PLAN_END = "(select p.ends_on from plans p where p.goal_id = $LINE and p.state = 'active')";
// The planner sets the days and time of its own goal, and stopping the plan is what ends it.
const PLANNED = "exists (select 1 from plans p where p.goal_id = coalesce(g.line, g.id) and p.state = 'active')";
const LIVE = "g.starts_on <= $2::date and (g.ends_on is null or g.ends_on >= $2::date)";

export const myGoals = (q: Query, userId: string, today: string) => q<Goal>(
  `select g.id::text, coalesce(g.line, g.id)::text as line, g.title, g.days, g.target_minutes, g.sees, g.ends_on::text, (g.line is null and g.starts_on = $2::date) as is_new, ${PLANNED} as planned,
     (select json_build_object('days', n.days, 'target_minutes', n.target_minutes) from goals n where n.line = coalesce(g.line, g.id) and n.starts_on > $2::date) as next
   from goals g where g.user_id = $1 and ${LIVE} order by g.target_minutes is null, coalesce(g.line, g.id)`, [userId, today]);

export async function addGoal(q: Query, userId: string, today: string, g: GoalInput) {
  const made = await q(
    `insert into goals (user_id, title, days, target_minutes, starts_on, sees)
     select $1, $3, $4, $5, $2::date, $7 where (select count(*) from goals g where g.user_id = $1 and ${LIVE}) < $6 returning id`,
    [userId, today, g.title, g.days, g.targetMinutes, MOST_GOALS, g.sees ?? "friends"]);
  return made.length > 0;
}

type Current = { id: string; line: string; days: number; target_minutes: number | null; fresh: boolean; planned: boolean };
async function current(q: Query, userId: string, today: string, id: string) {
  const [g] = await q<Current>(`select g.id::text, coalesce(g.line, g.id)::text as line, g.days, g.target_minutes, (g.line is null and g.starts_on = $2::date) as fresh, ${PLANNED} as planned
    from goals g where g.user_id = $1 and g.id = $3 and ${LIVE}`, [userId, today, id]);
  return g;
}

export async function changeGoal(q: Query, userId: string, today: string, id: string, g: GoalInput) {
  const now = await current(q, userId, today, id);
  if (!now) return false;
  if (now.planned) g = { ...g, days: now.days, targetMinutes: now.target_minutes };
  // A new name changes nothing about streaks, so it shows straight away.
  await q("update goals set title = $2 where coalesce(line, id) = $1 and (ends_on is null or ends_on >= $3::date)", [now.line, g.title, today]);
  if (g.sees) await q("update goals set sees = $2 where coalesce(line, id) = $1", [now.line, g.sees]); // the past too: private means private
  if (now.fresh) await q("update goals set days = $2, target_minutes = $3 where id = $1", [now.id, g.days, g.targetMinutes]); // made today: fixing it can't dodge anything
  else if (now.days === g.days && now.target_minutes === g.targetMinutes) await keepGoal(q, userId, today, id);
  else await q(
    `with old as (update goals set ends_on = $2::date where id = $1 returning id, user_id, sees)
     insert into goals (user_id, sees, line, title, days, target_minutes, starts_on, ends_on) select user_id, sees, $3, $4, $5, $6, $2::date + 1, ${PLAN_END.replace("$LINE", "$3")} from old
     on conflict (line, starts_on) where line is not null do update set title = excluded.title, days = excluded.days, target_minutes = excluded.target_minutes`,
    [now.id, today, now.line, g.title, g.days, g.targetMinutes]);
  return true;
}

export async function removeGoal(q: Query, userId: string, today: string, id: string) {
  const now = await current(q, userId, today, id);
  if (!now || now.planned) return false;
  if (now.fresh) await q("delete from goals where id = $1", [now.id]);
  else await q("with next as (delete from goals where line = $3 and starts_on > $2::date) update goals set ends_on = $2::date where id = $1", [now.id, today, now.line]);
  return true;
}
// Takes back a change or a removal that hasn't started yet.
export async function keepGoal(q: Query, userId: string, today: string, id: string) {
  const now = await current(q, userId, today, id);
  if (now) await q("with next as (delete from goals where line = $2 and starts_on > $3::date) update goals set ends_on = " + PLAN_END.replace("$LINE", "$2") + " where id = $1", [now.id, now.line, today]);
  return Boolean(now);
}

// What was set for one day, and how it went, as far as the viewer may see it.
export async function dayItems(q: Query, userId: string, day: string, viewer = userId): Promise<Item[]> {
  const rows = await q<Omit<Item, "done"> & { ticked: boolean }>(
    `select g.id::text, coalesce(g.line, g.id)::text as line, g.title, g.target_minutes, exists (select 1 from checkins c where c.goal_id = g.id and c.day = $2::date) as ticked,
       coalesce((select sum(seconds) / 60 from timed s where s.goal_id = g.id and s.day = $2::date), 0)::int as minutes,
       coalesce((select sum(added_minutes) from sessions s where s.goal_id = g.id and s.day = $2::date and s.added_minutes is not null), 0)::int as by_hand,
       coalesce((select minutes from (${LAST}) x), 0)::int as last
     from goals g where g.user_id = $1 and ${LIVE} and g.days & $3::int > 0 and ${may("g.user_id", "g.sees", "$4::bigint")} order by g.target_minutes is null, coalesce(g.line, g.id)`,
    [userId, day, 1 << weekday(day), viewer]);
  return rows.map(({ ticked, ...r }) => ({ ...r, done: ticked || (r.target_minutes !== null && r.minutes >= r.target_minutes) }));
}

// The newest bit of time on a goal's day, typed in or timed. Not the round the clock is still on.
const LAST = `select s.id, coalesce(s.added_minutes, ceil(least(s.planned_minutes * 60, greatest(1, extract(epoch from coalesce(s.ended_at, s.paused_at, now()) - s.started_at) - s.paused_seconds)) / 60))::int as minutes from sessions s where s.goal_id = g.id and s.day = $2::date
  and (s.added_minutes is not null or s.ended_at is not null or s.started_at < now() - interval '6 hours' or exists (select 1 from sessions n where n.user_id = s.user_id and n.started_at > s.started_at)) order by s.id desc limit 1`;

// Only today and yesterday can still be filled in, and only for a goal that was set for that day.
const open = (today: string, day: string) => day === today || day === addDays(today, -1);
const mine = `from goals g where g.user_id = $1 and g.id = $3 and ${LIVE} and g.days & $4::int > 0`;

export async function tick(q: Query, userId: string, today: string, day: string, id: string, done: boolean) {
  if (!open(today, day)) return false;
  const args = [userId, day, id, 1 << weekday(day)];
  const [ok] = await q(`select 1 ${mine} and g.target_minutes is null`, args);
  if (!ok) return false;
  if (done) await q("insert into checkins (goal_id, day) values ($1, $2::date) on conflict do nothing", [id, day]);
  else await q("delete from checkins where goal_id = $1 and day = $2::date", [id, day]);
  return true;
}
export async function addMinutes(q: Query, userId: string, today: string, day: string, id: string, minutes: number) {
  if (!open(today, day) || !Number.isInteger(minutes) || minutes < 1) return false;
  const made = await q(
    `insert into sessions (goal_id, day, added_minutes) select g.id, $2::date, $5::int ${mine} and g.target_minutes is not null
     and coalesce((select sum(s.seconds) / 60 from studied s join goals o on o.id = s.goal_id where o.user_id = $1 and s.day = $2::date), 0) + $5::int <= $6::int returning id`,
    [userId, day, id, 1 << weekday(day), minutes, MOST_MINUTES]);
  return made.length > 0;
}
export async function undoMinutes(q: Query, userId: string, today: string, day: string, id: string) {
  if (!open(today, day)) return false;
  const gone = await q(`delete from sessions where id = (select x.id from goals g cross join lateral (${LAST}) x where g.user_id = $1 and g.id = $3) returning id`, [userId, day, id]);
  return gone.length > 0;
}
