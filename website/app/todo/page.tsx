import Link from "next/link";
import { redirect } from "next/navigation";
import { Todos } from "../calendar/calendar-ui";
import { DayList } from "../day-list";
import { AimForm, AimTodo } from "../goals/aims";
import { Hero } from "../hero";
import { PlanDay, shortDay } from "../planner/parts";
import { aimsOf } from "@/lib/aims";
import { entriesOf, repeatsOf, todosOf } from "@/lib/calendar";
import { addDays, dayFor } from "@/lib/days";
import { query } from "@/lib/db";
import { dayItems } from "@/lib/goals";
import { activePlans, place, topicsOf } from "@/lib/plan";
import { me } from "@/lib/session";

const OPEN = 7, AHEAD = 14; // days that always show, and how far it looks for ones with something on them
// Everything there is to tick off, day by day, with what their plans have that day. Goals are on the side.
export default async function Page() {
  const person = await me();
  if (!person) redirect("/sign-in");
  const today = dayFor(person.time_zone), days = Array.from({ length: AHEAD }, (_, i) => addDays(today, i)), last = days[AHEAD - 1];
  const [list, again, plans, all, items, entries] = await Promise.all([todosOf(query, person.id, today), repeatsOf(query, person.id, days[1], last), activePlans(query, person.id, today), aimsOf(query, person.id, person.id), dayItems(query, person.id, today), entriesOf(query, person.id, person.time_zone, today, today, last)]);
  const topics = await Promise.all(plans.map((p) => topicsOf(query, p.id))), aims = all.filter((a) => !a.done || a.fresh);
  const todos = [...list, ...again], ticks = items.filter((i) => !i.target_minutes), planned = new Set(plans.flatMap((p) => place(p, today).map((x) => x.day)));
  const shown = days.map((day, i) => ({ day, i, mine: todos.filter((t) => t.day && (i ? t.day === day : t.day <= day)), due: entries.filter((e) => e.day === day && (e.kind === "exam" || e.kind === "homework")) })).filter((d) => d.i < OPEN || d.mine.length || d.due.length || planned.has(d.day));
  return (
    <>
      <Hero on="todo"><h1>To do</h1></Hero>
      <section className="page">
        <div className="todo-days">
          {shown.map(({ day, i, mine, due }) => (
            <section key={day} aria-label={i ? shortDay(day) : "Today"}>
              <h2 className="big">{i > 1 ? shortDay(day) : <>{i ? "Tomorrow" : "Today"}<small>{shortDay(day)}</small></>}</h2>
              {due.map((e) => <p className="due" key={e.kind + e.id}><b>{e.link ? <a href={e.link} target="_blank" rel="noopener noreferrer">{e.title}</a> : e.title}</b><small>{e.kind === "exam" ? "Exam" : "Due"}{e.note && ` · ${e.note}`}</small></p>)}
              {!i && ticks.length > 0 && <DayList items={ticks} day={today} />}
              {plans.map((p, n) => <PlanDay key={p.id} plan={p} topics={topics[n]} today={today} day={day} />)}
              <Todos todos={mine} today={today} day={day} quick={i ? "Add something" : "Add something for today"} />
            </section>))}
          <section aria-label="Later"><h2 className="big">Later</h2><Todos todos={todos.filter((t) => t.day && t.day > last)} today={today} /></section>
        </div>
        <aside className="todo-side">
          <h2 className="big">Long-term</h2>
          {aims.length > 0 && <ul className="day">{aims.map((a) => <AimTodo key={a.id} aim={a} today={today} />)}</ul>}
          <details><summary>Add a long-term goal</summary><AimForm today={today} /></details>
          <h2 className="big">Short-term</h2>
          <Todos todos={todos.filter((t) => !t.day)} today={today} day="" quick="Add something for any day" />
          <p className="quiet"><Link href="/planner">{plans.length ? "Your plans" : "Make a plan with AI"}</Link></p>
        </aside>
      </section>
    </>
  );
}
