// Long-term goals, such as a semester's: a date to reach it by, and progress from steps ticked off or hours studied.
import type { Query } from "./db.ts";
import { addDays } from "./days.ts";
import { may, type Sees } from "./sees.ts";

export type Step = { id: string; title: string; done: boolean };
export type Aim = { id: string; title: string; starts_on: string; ends_on: string; hours: number | null; minutes: number; sees: Sees; done: boolean; fresh: boolean; steps: Step[] };
export type AimInput = { title: string; endsOn: string; hours: number | null; sees: Sees };
export const MOST_AIMS = 10, MOST_STEPS = 60;
const clean = (s: string, most: number) => s.normalize("NFC").replace(/[\p{Cc}\p{Cf}]/gu, "").replace(/\s+/g, " ").trim().slice(0, most);

export function cleanAim(d: { title: string; endsOn: string; hours: number | null; sees: Sees }, today: string): AimInput | string {
  const title = clean(d.title, 80);
  if (!title) return "Give the goal a name.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.endsOn) || Number.isNaN(Date.parse(d.endsOn)) || new Date(d.endsOn).toISOString().slice(0, 10) !== d.endsOn) return "Pick a date to reach it by.";
  if (d.endsOn <= today || d.endsOn > addDays(today, 5 * 366)) return "Pick a date after today, within 5 years.";
  if (d.hours !== null && !(Number.isInteger(d.hours) && d.hours >= 1 && d.hours <= 5000)) return "Pick between 1 and 5,000 hours.";
  return { title, endsOn: d.endsOn, hours: d.hours, sees: d.sees };
}
// Progress is the way there, 0 to 1. Without steps or hours there's nothing to measure until it's reached.
export const partOf = (a: Pick<Aim, "hours" | "minutes" | "steps" | "done">) =>
  a.done ? 1 : a.hours ? Math.min(1, a.minutes / (a.hours * 60)) : a.steps.length ? a.steps.filter((s) => s.done).length / a.steps.length : 0;

export const aimsOf = (q: Query, owner: string, viewer: string) => q<Aim>(
  `select a.id::text, a.title, a.starts_on::text, a.ends_on::text, a.hours, a.sees, a.done_at is not null as done, coalesce(a.done_at > now() - interval '7 days', false) as fresh,
     case when a.hours is null then 0 else coalesce((select sum(s.seconds) / 60 from studied s join goals g on g.id = s.goal_id where g.user_id = a.user_id and s.day between a.starts_on and least(a.ends_on, a.done_at::date)), 0) end::int as minutes,
     coalesce((select json_agg(json_build_object('id', t.id::text, 'title', t.title, 'done', t.done_at is not null) order by t.id) from aim_steps t where t.aim_id = a.id), '[]') as steps
   from aims a where a.user_id = $1 and ${may("a.user_id", "a.sees", "$2::bigint")} order by a.done_at is not null, a.ends_on, a.id`, [owner, viewer]);

export async function addAim(q: Query, me: string, today: string, a: AimInput) {
  const made = await q("insert into aims (user_id, title, starts_on, ends_on, hours, sees) select $1, $2, $3::date, $4::date, $5::int, $6 where (select count(*) from aims where user_id = $1 and done_at is null) < $7 returning id", [me, a.title, today, a.endsOn, a.hours, a.sees, MOST_AIMS]);
  return made.length > 0;
}
export const changeAim = async (q: Query, me: string, id: string, a: AimInput) =>
  (await q("update aims set title = $3, ends_on = $4::date, hours = $5::int, sees = $6 where id = $2 and user_id = $1 returning id", [me, id, a.title, a.endsOn, a.hours, a.sees])).length > 0;
export const reachAim = (q: Query, me: string, id: string, done: boolean) => q("update aims set done_at = case when $3::boolean then coalesce(done_at, now()) end where id = $2 and user_id = $1", [me, id, done]);
export const removeAim = (q: Query, me: string, id: string) => q("delete from aims where id = $2 and user_id = $1", [me, id]);
export async function addStep(q: Query, me: string, id: string, title: string) {
  const words = clean(title, 80);
  if (!words) return false;
  return (await q("insert into aim_steps (aim_id, title) select a.id, $3 from aims a where a.id = $2 and a.user_id = $1 and (select count(*) from aim_steps where aim_id = a.id) < $4 returning id", [me, id, words, MOST_STEPS])).length > 0;
}
const MY_STEP = "id = $2 and aim_id in (select id from aims where user_id = $1)";
export const tickStep = (q: Query, me: string, step: string, done: boolean) => q(`update aim_steps set done_at = case when $3::boolean then now() end where ${MY_STEP}`, [me, step, done]);
export const removeStep = (q: Query, me: string, step: string) => q(`delete from aim_steps where ${MY_STEP}`, [me, step]);
