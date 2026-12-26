// Exams, one-off things to do, and one view of everything that has a date. Only the person themself ever sees any of this.
import type { Query } from "./db.ts";
import { aimsOf } from "./aims.ts";
import { homeworkOf } from "./classroom.ts";
import { addDays, dayFor, weekday } from "./days.ts";
import { cleanColor, named, type Color } from "./named.ts";
import { activePlan, place, plain, rearrange, topicsOf } from "./plan.ts";

export type Feel = 1 | 2 | 3; // easy, okay, hard
export type ExamInput = { subject: string; day: string; at: string | null; feel: Feel; parts: string; color: Color };
export type Exam = ExamInput & { id: string; planned: boolean };
export type Todo = { id: string; title: string; day: string | null; done: boolean; color: Color };
export type Entry = { day: string; kind: "exam" | "todo" | "homework" | "aim" | "plan"; id: string; title: string; note: string; color?: Color; link?: string | null; done?: boolean };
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

// What's still to do, and what was ticked off today.
export const todosOf = (q: Query, me: string, today: string) => q<Todo>("select id::text, title, day::text, done_on is not null as done, color from todos where user_id = $1 and (done_on is null or done_on = $2::date) order by day nulls last, id", [me, today]);
export async function addTodo(q: Query, me: string, title: string, day: string, today: string) {
  const words = plain(title, 120);
  if (!words) return "Type what needs doing.";
  if (day && !near(day, today)) return "Check the date.";
  const made = await q("insert into todos (user_id, title, day) select $1, $2, $3::date where (select count(*) from todos where user_id = $1 and done_on is null) < $4 returning id", [me, words, day || null, MOST_TODOS]);
  return made.length ? undefined : `That's ${MOST_TODOS} things to do. Finish or remove some first.`;
}
export const tickTodo = (q: Query, me: string, today: string, id: string, done: boolean) => q("update todos set done_on = case when $3::boolean then $4::date end where id = $2 and user_id = $1", [me, id, done, today]);
export const moveTodo = (q: Query, me: string, id: string, day: string | null) => q("update todos set day = $3::date where id = $2 and user_id = $1", [me, id, day]);
export const paintTodo = (q: Query, me: string, id: string, color: Color) => q("update todos set color = $3 where id = $2 and user_id = $1", [me, id, color]);
export const removeTodo = (q: Query, me: string, id: string) => q("delete from todos where id = $2 and user_id = $1", [me, id]);

const FEELS = { 1: "Easy", 2: "Okay", 3: "Hard" };
// Everything with a date from "from" to "to", in order.
export async function entriesOf(q: Query, me: string, zone: string, today: string, from: string, to: string): Promise<Entry[]> {
  const [exams, todos, homework, aims, plan] = await Promise.all([examsOf(q, me, from),
    q<Todo>("select id::text, title, day::text, done_on is not null as done, color from todos where user_id = $1 and day between $2::date and $3::date order by id", [me, from, to]),
    homeworkOf(q, me), aimsOf(q, me, me), activePlan(q, me, today)]);
  const time = (t: number) => new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit" }).format(t), topics = plan ? await topicsOf(q, plan.id) : [];
  const all: Entry[] = [
    ...exams.map((e) => ({ day: e.day, kind: "exam" as const, id: e.id, title: e.subject, color: e.color, note: [e.at, FEELS[e.feel]].filter(Boolean).join(" · ") })),
    ...homework.map((h) => ({ day: dayFor(zone, new Date(h.due)), kind: "homework" as const, id: h.id, title: h.title, note: `${h.course} · ${time(h.due)}`, link: h.link })),
    ...todos.map((t) => ({ day: t.day!, kind: "todo" as const, id: t.id, title: t.title, note: "", color: t.color, done: t.done })),
    ...aims.filter((a) => !a.done).map((a) => ({ day: a.ends_on, kind: "aim" as const, id: a.id, title: a.title, note: "Long-term goal", link: "/goals" })),
    ...(plan ? place(plan, today).flatMap((p) => (p.day ? [{ day: p.day, kind: "plan" as const, id: String(p.i), title: named(topics[p.i]), note: "From your plan", color: exams.find((e) => e.subject === topics[p.i].exam)?.color, link: "/planner" }] : [])) : []),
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
