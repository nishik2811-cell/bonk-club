// Following a plan. It's a list of topics in order, each worth the same time, and where someone is in it is simply how long
// they've studied for it. So a missed day, half a day and an extra hour all work the same way: today asks for what's left,
// shared over the study days left, and never more than the most time they said they have.
import type { Query } from "./db.ts";
import { addDays, minutesText, weekday } from "./days.ts";
import { MOST_GOALS, MOST_MINUTES } from "./goals.ts";
import type { Sees } from "./sees.ts";

export type Source = { title: string; url: string };
export type Topic = { topic: string; task: string; sources: Source[] };
export type Plan = {
  id: string; goal: string; level: string; weeks: number; days: number; minutes: number; base: number;
  state: "working" | "draft" | "failed" | "active"; problem: string | null; note: string | null; sources: Source[];
  goal_id: string | null; starts_on: string | null; ends_on: string | null; eased: boolean; trimming: boolean; trims: number;
  count: number; before: number; now: number; // topics; minutes studied for it up to yesterday, and up to now
};
export type PlanInput = { goal: string; level: string; weeks: number; days: number; minutes: number };
export const MOST_WEEKS = 12, MOST_TRIMS = 5, NEW_A_MONTH = 3, TRIES_A_MONTH = 10;
const SLACK = 5; // minutes that don't matter

export const plain = (s: string, most: number) => s.normalize("NFC").replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, most).trim();
export function cleanPlan(d: { goal: string; level: string; weeks: number; days: number[]; minutes: number }): PlanInput | string {
  const goal = plain(d.goal, 200), days = d.days.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6).reduce((m, n) => m | (1 << n), 0);
  if (goal.length < 3) return "Say what you want to get done.";
  if (!(Number.isInteger(d.weeks) && d.weeks >= 1 && d.weeks <= MOST_WEEKS)) return `Pick between 1 and ${MOST_WEEKS} weeks.`;
  if (!days) return "Pick at least one day.";
  if (!(Number.isInteger(d.minutes) && d.minutes >= 10 && d.minutes <= MOST_MINUTES)) return "Pick a time between 10 minutes and 16 hours a day.";
  return { goal, level: plain(d.level, 200), weeks: d.weeks, days, minutes: d.minutes };
}
export const perWeek = (mask: number) => [0, 1, 2, 3, 4, 5, 6].filter((n) => mask & (1 << n)).length;
export const baseFor = (most: number) => Math.max(5, Math.floor((most * 0.8) / 5) * 5); // the rest is room for catching up

const isDay = (mask: number, day: string) => (mask & (1 << weekday(day))) > 0;
function studyDays(mask: number, from: string, to: string) {
  const all: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) if (isDay(mask, d)) all.push(d);
  return all;
}

type Pace = Pick<Plan, "count" | "base" | "before" | "days" | "minutes" | "ends_on">;
// Only looks at the days before today, so nothing done today can make today shorter, and filling in yesterday late still counts.
export function pace(p: Pace, today: string) {
  const left = Math.max(0, p.count * p.base - p.before), days = p.ends_on ? studyDays(p.days, today, p.ends_on) : [];
  const done = left <= SLACK, need = done ? 0 : days.length ? Math.max(5, Math.ceil((left - SLACK) / days.length / 5) * 5) : Infinity;
  return { left, days, need, done, target: Math.min(need, p.minutes), fits: left <= days.length * p.minutes + SLACK, behind: left - days.length * p.base };
}
export function paceText(p: Pace, today: string) {
  const { target, behind, fits, done, days } = pace(p, today);
  if (done || !fits || !days.length || target === p.base) return "";
  return behind > 0 ? `You're ${minutesText(behind)} behind, so each day is now ${minutesText(target)} instead of ${minutesText(p.base)}.`
    : `You're ${minutesText(-behind)} ahead, so each day is now only ${minutesText(target)}.`;
}
// What would make it fit again: more time a day, or the first date that gives enough days.
export function ways(p: Pace, today: string) {
  const { left, days, need } = pace(p, today);
  let ends = p.ends_on! < today ? today : p.ends_on!;
  for (let i = 0; i < 400 && !pace({ ...p, ends_on: ends }, today).fits; i++) ends = addDays(ends, 1);
  const room = days.length * p.minutes, kept = Math.ceil(p.before / p.base);
  return { minutes: need <= MOST_MINUTES ? need : null, ends_on: left && pace({ ...p, ends_on: ends }, today).fits ? ends : null,
    kept, topics: Math.floor((p.before + room - kept * p.base) / p.base) };
}
// Which day each topic falls on, going at today's pace.
export type Placed = { i: number; state: "done" | "today" | "later" | "nofit"; day: string | null };
export function place(p: Pace & Pick<Plan, "now">, today: string): Placed[] {
  const { days, target } = pace(p, today), on = days[0] === today;
  return Array.from({ length: p.count }, (_, i) => {
    const from = i * p.base, to = from + p.base, shared = Math.min(to, p.before + target) - Math.max(from, p.before);
    const day = target ? days[Math.max(0, Math.floor((from - p.before + SLACK) / target))] ?? null : null;
    if (on && shared >= Math.min(p.base, 10)) return { i, state: "today", day: today };
    if (to <= p.now + SLACK) return { i, state: "done", day: null };
    return { i, state: day ? "later" : "nofit", day: day === today && on ? days[1] ?? null : day };
  });
}
export const nowOn = (p: Pick<Plan, "now" | "base" | "count">) => Math.min(p.count - 1, Math.floor((p.now + SLACK) / p.base));

const SELECT = `select p.id::text, p.goal, p.level, p.weeks, p.days, p.minutes, p.base_minutes as base, p.note, p.sources, p.goal_id::text, p.starts_on::text, p.ends_on::text, p.trims,
    case when p.state = 'working' and p.created_at < now() - interval '6 minutes' then 'failed' else p.state end as state,
    case when p.state = 'working' and p.created_at < now() - interval '6 minutes' then 'It took too long. Try again.' else p.problem end as problem,
    coalesce(p.eased_on = $2::date, false) as eased, coalesce(p.trimming_at > now() - interval '6 minutes', false) as trimming,
    (select count(*) from plan_days d where d.plan_id = p.id)::int as count, t.before::int, t.now::int
  from plans p, lateral (select coalesce(sum(s.seconds) filter (where s.day < $2::date), 0) / 60 as before, coalesce(sum(s.seconds), 0) / 60 as now
    from goals g join studied s on s.goal_id = g.id where coalesce(g.line, g.id) = p.goal_id and s.day >= p.starts_on) t`;
export const activePlan = async (q: Query, me: string, today: string): Promise<Plan | undefined> => (await q<Plan>(`${SELECT} where p.user_id = $1 and p.state = 'active'`, [me, today]))[0];
export const newPlan = async (q: Query, me: string, today: string): Promise<Plan | undefined> => (await q<Plan>(`${SELECT} where p.user_id = $1 and p.state in ('working', 'draft', 'failed')`, [me, today]))[0];
export const topicsOf = (q: Query, plan: string) => q<Topic>("select topic, task, sources from plan_days where plan_id = $1 order by n", [plan]);

// Brings the plan's goal in line with where they are. It works from totals, so running it again changes nothing.
export async function settle(q: Query, me: string, today: string) {
  const p = await activePlan(q, me, today);
  if (!p) return;
  const { target, done } = pace(p, today);
  if (done) {
    await q("with e as (update plans set state = 'ended', note = 'finished' where id = $1) update goals set ends_on = $3::date - 1 where coalesce(line, id) = $2 and ends_on >= $3::date", [p.id, p.goal_id, today]);
    return;
  }
  if (p.ends_on! < today) return; // out of days: it waits for them to choose
  const [g] = await q<{ id: string; target: number; ends_on: string; starts_on: string }>("select id::text, target_minutes as target, ends_on::text, starts_on::text from goals where coalesce(line, id) = $1 order by starts_on desc limit 1", [p.goal_id]);
  if (!g) return;
  const minutes = p.eased && g.ends_on >= today ? Math.max(g.target, target) : target;
  if (g.target === minutes && g.ends_on === p.ends_on) return;
  if (g.starts_on === today || (g.target === minutes && g.ends_on >= today)) await q("update goals set target_minutes = $2, ends_on = $3::date where id = $1", [g.id, minutes, p.ends_on]);
  else {
    // Past days keep the time they had. Anything already studied today moves along with the goal.
    const [next] = await q<{ id: string }>(
      `with old as (update goals set ends_on = least(ends_on, $2::date - 1) where id = $1 returning *)
       insert into goals (user_id, line, title, days, target_minutes, sees, starts_on, ends_on) select user_id, $3, title, days, $4, sees, $2::date, $5::date from old
       on conflict (line, starts_on) where line is not null do update set target_minutes = excluded.target_minutes, ends_on = excluded.ends_on returning id::text`, [g.id, today, p.goal_id, minutes, p.ends_on]);
    await q("update sessions set goal_id = $2 where goal_id = $1 and day >= $3::date", [g.id, next.id, today]);
  }
}

// One tap turns the draft into a goal with a study time, starting today.
export async function usePlan(q: Query, me: string, today: string, sees: Sees) {
  const made = await q(
    `with p as (select * from plans where user_id = $1 and state = 'draft' and not exists (select 1 from plans a where a.user_id = $1 and a.state = 'active')
         and (select count(*) from goals g where g.user_id = $1 and g.starts_on <= $2::date and (g.ends_on is null or g.ends_on >= $2::date)) < $4),
       g as (insert into goals (user_id, title, days, target_minutes, starts_on, ends_on, sees) select user_id, left(goal, 60), days, base_minutes, $2::date, $2::date + weeks * 7 - 1, $3 from p returning id, starts_on, ends_on)
     update plans set state = 'active', goal_id = g.id, starts_on = g.starts_on, ends_on = g.ends_on from g where plans.id = (select id from p) and plans.state = 'draft' returning plans.id`, [me, today, sees, MOST_GOALS]);
  return made.length > 0;
}
export const dropDraft = (q: Query, me: string) => q("update plans set state = 'ended' where user_id = $1 and state in ('draft', 'failed')", [me]);
// Today still counts, like removing any other goal.
export const stopPlan = (q: Query, me: string, today: string) =>
  q("with p as (update plans set state = 'ended' where user_id = $1 and state = 'active' returning goal_id) update goals set ends_on = $2::date from p where coalesce(goals.line, goals.id) = p.goal_id and goals.ends_on > $2::date", [me, today]);

export async function giveRoom(q: Query, me: string, today: string, how: "time" | "date") {
  const p = await activePlan(q, me, today);
  if (!p || pace(p, today).fits) return false;
  const w = ways(p, today), to = how === "time" ? w.minutes : w.ends_on;
  if (!to) return false;
  if (how === "time") await q("update plans set minutes = $2, eased_on = $3::date where id = $1", [p.id, to, today]);
  else await q("update plans set ends_on = $2::date, eased_on = $3::date where id = $1", [p.id, to, today]);
  await settle(q, me, today);
  return true;
}
