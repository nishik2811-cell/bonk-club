// Exams, one-off things to do, and one view of everything that has a date. Only the person themself ever sees any of this.
import type { Query } from "./db.ts";
import { aimsOf } from "./aims.ts";
import { homeworkOf } from "./classroom.ts";
import { addDays, dayFor, daysText, weekday } from "./days.ts";
import { cleanColor, named, type Color } from "./named.ts";
import { activePlans, onCalendar, place, plain, rearrange, topicsOf } from "./plan.ts";

export type Feel = 1 | 2 | 3; // easy, okay, hard
export type ExamInput = { subject: string; day: string; at: string | null; feel: Feel; parts: string; color: Color };
export type Exam = ExamInput & { id: string; planned: boolean };
export type Todo = { id: string; title: string; day: string | null; done: boolean; color: Color; days: number }; // days: the weekdays it comes back on, 0 for once
export type Entry = { day: string; kind: "exam" | "todo" | "homework" | "aim" | "plan"; id: string; title: string; note: string; color?: Color; link?: string | null; done?: boolean; repeats?: boolean };
export const MOST_EXAMS = 30, MOST_TODOS = 100;

export const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
const near = (d: string, today: string) => isDate(d) && d >= addDays(today, -366) && d <= addDays(today, 5 * 366);

export function cleanExam(d: { subject: string; day: string; at: string; feel: number; parts: string; color?: string }, today: string): ExamInput | string {
  const subject = plain(d.subject, 60);
  if (!subject) return "Which subject is the exam in?";
  if (!near(d.day, today)) return `Pick the date of the ${subject} exam.`;
  if (d.at && !/^([01]\d|2[0-3]):[0-5]\d$/.test(d.at)) return `Check the time of the ${subject} exam.`;
  return { subject, day: d.day, at: d.at || null, feel: ([1, 2, 3].includes(d.feel) ? d.feel : 2) as Feel, parts: plain(d.parts, 160), color: cleanColor(d.color, "orange") };
}
export const examsOf = (q: Query, me: string, from: string) => q<Exam>(`select e.id::text, e.subject, e.day::text, to_char(e.at, 'HH24:MI') as at, e.feel, e.parts, e.color,
    exists (select 1 from plan_days d join plans p on p.id = d.plan_id where d.exam_id = e.id and p.state in ('active', 'draft')) as planned
  from exams e where e.user_id = $1 and e.day >= $2::date order by e.day, e.at nulls last, e.id`, [me, from]);
export async function saveExam(q: Query, me: string, today: string, id: string | null, e: ExamInput) {
  const v = [me, e.subject, e.day, e.at, e.feel, e.parts, e.color];
  const done = id ? await q("update exams set subject = $2, day = $3::date, at = $4::time, feel = $5, parts = $6, color = $7 where id = $8 and user_id = $1 returning id", [...v, id])
    : await q("insert into exams (user_id, subject, day, at, feel, parts, color) select $1, $2, $3::date, $4::time, $5, $6, $7 where (select count(*) from exams where user_id = $1 and day >= $8::date) < $9 returning id", [...v, today, MOST_EXAMS]);
  if (id && done.length) await rearrange(q, me, today); // a new date moves the plan along with it
  return done.length > 0;
}
export async function removeExam(q: Query, me: string, today: string, id: string) {
  await q("delete from exams where id = $2 and user_id = $1", [me, id]);
  await rearrange(q, me, today);
}

// Every time a repeating one comes up from $2 to $3.
const TIMES = `select t.id::text, t.title, d::date::text as day, exists (select 1 from todo_ticks k where k.todo_id = t.id and k.day = d::date) as done, t.color, t.days
  from todos t cross join generate_series(greatest(t.day, $2::date)::timestamp, least(t.until, $3::date)::timestamp, '1 day') d where t.user_id = $1 and not exists (select 1 from todo_ticks k where k.todo_id = t.id and k.day = d::date and k.skipped) and t.days & (1 << (extract(isodow from d)::int - 1)) > 0`;
export const repeatsOf = (q: Query, me: string, from: string, to: string) => q<Todo>(`${TIMES} order by d, t.id`, [me, from, to]);
// What's still to do and what was ticked off today. With a day, also everything on that day, done or not.
export async function todosOf(q: Query, me: string, today: string, day?: string) {
  const [once, again] = await Promise.all([q<Todo>("select id::text, title, day::text, done_on is not null as done, color, days from todos where user_id = $1 and days = 0 and (done_on is null or done_on = $2::date or day = $3::date) order by day nulls last, id", [me, today, day ?? null]), q<Todo>(`${TIMES} order by t.id`, [me, day ?? today, day ?? today])]);
  return [...again, ...once];
}
export async function addTodo(q: Query, me: string, title: string, day: string, today: string, days = 0) {
  const words = plain(title, 120);
  if (!words) return "Type what needs doing.";
  if (day && !near(day, today)) return "Check the date.";
  const made = await q("insert into todos (user_id, title, day, days) select $1, $2, $3::date, $5 where (select count(*) from todos where user_id = $1 and done_on is null and (until is null or until >= current_date)) < $4 returning id", [me, words, day || (days ? today : null), MOST_TODOS, days]);
  return made.length ? undefined : `That's ${MOST_TODOS} things to do. Finish or remove some first.`;
}
// A repeating one is ticked for the day it's on, so it's back next time.
export async function tickTodo(q: Query, me: string, today: string, id: string, done: boolean, day: string | null = null) {
  await q("update todos set done_on = case when $3::boolean then $4::date end where id = $2 and user_id = $1 and days = 0", [me, id, done, today]);
  if (!day) return;
  if (!done) await q("delete from todo_ticks k using todos t where t.id = k.todo_id and t.id = $2 and t.user_id = $1 and k.day = $3::date", [me, id, day]);
  else await q("insert into todo_ticks (todo_id, day) select id, $3::date from todos where id = $2 and user_id = $1 and day <= $3::date and days & (1 << (extract(isodow from $3::date)::int - 1)) > 0 on conflict do nothing", [me, id, day]);
}
export const moveTodo = (q: Query, me: string, id: string, day: string | null) => q("update todos set day = $3::date where id = $2 and user_id = $1 and days = 0", [me, id, day]);
export const paintTodo = (q: Query, me: string, id: string, color: Color) => q("update todos set color = $3 where id = $2 and user_id = $1", [me, id, color]);
// A repeating one can go from one day only, or from that day on. Without a day, or if nothing would be left, it goes for good.
export async function removeTodo(q: Query, me: string, id: string, day: string | null = null, later = false) {
  if (day && !later) return q("insert into todo_ticks (todo_id, day, skipped) select id, $3::date, true from todos where id = $2 and user_id = $1 and days > 0 on conflict (todo_id, day) do update set skipped = true", [me, id, day]);
  if (day) await q("update todos set until = $3::date - 1 where id = $2 and user_id = $1 and days > 0 and day < $3::date", [me, id, day]);
  return q("delete from todos where id = $2 and user_id = $1 and ($3::date is null or day >= $3::date)", [me, id, day]);
}

const FEELS = { 1: "Easy", 2: "Okay", 3: "Hard" };
// Everything with a date from "from" to "to", in order.
export async function entriesOf(q: Query, me: string, zone: string, today: string, from: string, to: string): Promise<Entry[]> {
  const [exams, todos, again, homework, aims, plans] = await Promise.all([examsOf(q, me, from),
    q<Todo>("select id::text, title, day::text, done_on is not null as done, color, days from todos where user_id = $1 and days = 0 and day between $2::date and $3::date order by id", [me, from, to]),
    repeatsOf(q, me, from, to),
    homeworkOf(q, me), aimsOf(q, me, me), activePlans(q, me, today)]);
  const time = (t: number) => new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit" }).format(t), topics = await Promise.all(plans.map((p) => topicsOf(q, p.id)));
  const all: Entry[] = [
    ...exams.map((e) => ({ day: e.day, kind: "exam" as const, id: e.id, title: e.subject, color: e.color, note: [e.at, FEELS[e.feel]].filter(Boolean).join(" · ") })),
    ...homework.map((h) => ({ day: dayFor(zone, new Date(h.due)), kind: "homework" as const, id: h.id, title: h.title, note: `${h.course} · ${time(h.due)}`, link: h.link })),
    ...[...again, ...todos].map((t) => ({ day: t.day!, kind: "todo" as const, id: t.id, title: t.title, note: t.days ? `To do · ${daysText(t.days)}` : "", color: t.color, done: t.done, repeats: t.days > 0 })),
    ...aims.filter((a) => !a.done).map((a) => ({ day: a.ends_on, kind: "aim" as const, id: a.id, title: a.title, note: "Long-term goal", link: "/goals" })),
    ...plans.flatMap((plan, n) => { // only what they asked the planner to put here
      const seen = new Set<string>();
      return place(plan, today).flatMap((p) => {
        const t = topics[n][p.i], title = (plan.calendar !== "all" && plan.calendar?.find((c) => c.topic === t.topic)?.as) || named(t), key = `${p.day} ${title}`;
        if (!p.day || p.state === "done" || !onCalendar(plan, t.topic) || seen.has(key)) return [];
        seen.add(key);
        return [{ day: p.day, kind: "plan" as const, id: `${plan.id}-${p.i}`, title, note: plans.length > 1 ? `Plan: ${plan.goal}` : "From your plan", color: exams.find((e) => e.subject === t.exam)?.color, done: t.done, link: `/planner?plan=${plan.id}` }];
      });
    }),
  ];
  return all.filter((e) => e.day >= from && e.day <= to).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0)); // sorting keeps the order above within a day
}

// Whole weeks, Monday first, that cover the month "day" is in.
export function monthOf(day: string) {
  const first = day.slice(0, 8) + "01", start = addDays(first, -weekday(first)), days: string[] = [];
  for (let d = start; d.slice(0, 7) <= day.slice(0, 7) || days.length % 7; d = addDays(d, 1)) days.push(d);
  const last = addDays(first, 31).slice(0, 8) + "01"; // the first of next month
  return { first, days, before: addDays(first, -1).slice(0, 8) + "01", after: last };
}
export function inDays(day: string, today: string) {
  const n = Math.round((Date.parse(day) - Date.parse(today)) / 864e5);
  return n === 0 ? "Today" : n === 1 ? "Tomorrow" : n < 0 ? `${-n} ${n === -1 ? "day" : "days"} ago` : `In ${n} days`;
}
