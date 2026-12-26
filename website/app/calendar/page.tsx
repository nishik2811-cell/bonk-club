import Link from "next/link";
import { redirect } from "next/navigation";
import { Hero } from "../hero";
import { shortDay } from "../planner/parts";
import { ExamForm, ExamList, Todos } from "./calendar-ui";
import { entriesOf, examsOf, inDays, isDate, monthOf, todosOf, type Entry } from "@/lib/calendar";
import { addDays, dayFor, WEEKDAYS } from "@/lib/days";
import { query } from "@/lib/db";
import { me } from "@/lib/session";

const say = (day: string, how: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en", { ...how, timeZone: "UTC" }).format(new Date(day + "T12:00:00Z"));
const KINDS: Record<Entry["kind"], string> = { exam: "Exam", homework: "Classroom", todo: "To do", aim: "Goal", plan: "Plan" };
const Row = ({ e, when }: { e: Entry; when?: string }) => (
  <li><div>{e.link ? (e.link.startsWith("/") ? <Link href={e.link}>{e.title}</Link> : <a href={e.link} target="_blank" rel="noopener noreferrer">{e.title}<span className="sr"> (opens Classroom)</span></a>) : <b>{e.title}</b>}<small>{e.kind === "exam" ? `Exam · ${e.note}` : e.note || KINDS[e.kind]}</small></div>{when && <span>{when}</span>}</li>
);

export default async function Calendar({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const person = await me();
  if (!person) redirect("/sign-in");
  const today = dayFor(person.time_zone), asked = (await searchParams).day, day = typeof asked === "string" && isDate(asked) && asked > "2000" && asked < "2100" ? asked : today;
  const month = monthOf(day), first = month.days[0], last = month.days.at(-1)!, soon = addDays(today, 30);
  const [entries, ahead, exams, open] = await Promise.all([entriesOf(query, person.id, person.time_zone, today, first, last), entriesOf(query, person.id, person.time_zone, today, today, soon), examsOf(query, person.id, first < today ? first : today), todosOf(query, person.id, today, day)]);
  const next = exams.find((e) => e.day >= today), here = entries.filter((e) => e.day === day), coming = ahead.filter((e) => e.kind !== "plan" && !e.done).filter((e, i, all) => !e.repeats || all.findIndex((x) => x.kind === "todo" && x.id === e.id) === i), rest = here.filter((e) => e.kind !== "exam" && e.kind !== "todo");
  const todos = open.filter((t) => t.day === day);
  return (
    <>
      <Hero on="calendar"><p className="tag">{next ? `${inDays(next.day, today)}${next.at ? `, ${next.at}` : ""}` : say(today, { weekday: "long", day: "numeric", month: "long" })}</p><h1>{next ? `${next.subject} exam` : "Your calendar"}</h1></Hero>
      <section className="page">
        <div className="month-top"><h2>{say(month.first, { month: "long", year: "numeric" })}</h2><nav aria-label="Months"><Link href={`/calendar?day=${month.before}`} scroll={false} prefetch={false} aria-label="The month before">←</Link><Link href="/calendar" scroll={false} prefetch={false}>Today</Link><Link href={`/calendar?day=${month.after}`} scroll={false} prefetch={false} aria-label="The month after">→</Link></nav></div>
        <div className="month">
          {WEEKDAYS.map((d) => <span key={d} className="tag soft" aria-hidden="true">{d.slice(0, 3)}</span>)}
          {month.days.map((d) => {
            const on = entries.filter((e) => e.day === d);
            return <Link key={d} href={`/calendar?day=${d}`} scroll={false} prefetch={false} className={d.slice(0, 7) !== day.slice(0, 7) ? "other" : undefined} aria-current={d === day ? "date" : undefined} aria-label={`${say(d, { weekday: "long", day: "numeric", month: "long" })}${on.length ? `: ${on.map((e) => `${KINDS[e.kind]}, ${e.title}`).join("; ")}` : ""}`}>
              <b className={d === today ? "today" : undefined}>{Number(d.slice(8))}</b>{on.slice(0, on.length > 3 ? 2 : 3).map((e) => <i key={e.kind + e.id} className={`${e.kind}${e.color ? ` c-${e.color}` : ""}${e.done ? " ticked" : ""}`}>{e.title}</i>)}{on.length > 3 && <small>+{on.length - 2}</small>}</Link>;
          })}
        </div>
        <h2>{say(day, { weekday: "long", day: "numeric", month: "long" })}</h2>
        <ExamList exams={exams.filter((e) => e.day === day).map((e) => ({ ...e, when: "Exam" }))} />
        {rest.length > 0 && <ul className="homework">{rest.map((e) => <Row key={e.kind + e.id} e={e} />)}</ul>}
        <Todos key={day} todos={todos} today={today} day={day} />
        <details className="add" key={`exam ${day}`}><summary>Add an exam on this day</summary><ExamForm day={day} /></details>
        <h2 className="tag soft">Coming up</h2>
        {coming.length ? <ul className="homework">{coming.slice(0, 12).map((e) => <Row key={e.kind + e.id} e={e} when={e.day === today || e.day === addDays(today, 1) ? inDays(e.day, today) : shortDay(e.day)} />)}</ul> : <p>Nothing in the next 30 days.</p>}
        <p className="quiet">Only what you add shows here. Want your study plan on it too? <Link href="/planner">Open the plan</Link> and tell it in the chat.</p>
      </section>
    </>
  );
}
