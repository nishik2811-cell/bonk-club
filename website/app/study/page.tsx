import Link from "next/link";
import { redirect } from "next/navigation";
import { Hero } from "../hero";
import { LengthsForm, Round, StartForm, type Offer } from "./study-forms";
import { dayFor, minutesText } from "@/lib/days";
import { query } from "@/lib/db";
import { dayItems, myGoals } from "@/lib/goals";
import { todosOf } from "@/lib/calendar";
import { activePlans, place, topicsOf } from "@/lib/plan";
import { me } from "@/lib/session";
import { SUBJECT, timerNow, todaysRounds } from "@/lib/timer";

export default async function Study() {
  const person = await me();
  if (!person) redirect("/sign-in");
  const today = dayFor(person.time_zone);
  const [goals, items, { timer, lengths }, rounds, plans, todos] = await Promise.all([myGoals(query, person.id, today), dayItems(query, person.id, today), timerNow(query, person.id), todaysRounds(query, person.id, today), activePlans(query, person.id, today), todosOf(query, person.id, today)]);
  const topics = (await Promise.all(plans.map(async (p) => { const all = await topicsOf(query, p.id), goal = goals.find((g) => g.line === p.goal_id)?.id; return goal ? place(p, today).filter((x) => x.state === "today").map((x) => ({ name: all[x.i].topic.slice(0, SUBJECT), goal })) : []; }))).flat();
  const timed = goals.filter((g) => g.target_minutes).sort((a, b) => Number(b.planned) - Number(a.planned)), due = items.filter((i) => i.target_minutes);
  const goalOf = (line: string | null) => goals.find((g) => g.line === line)?.id ?? "";
  const offers = [...new Map<string, Offer>([ // the first of each name wins
    ...topics, ...goals.map((g) => ({ name: g.title, goal: g.id })), ...todos.filter((t) => !t.done && (!t.day || t.day <= today)).map((t) => ({ name: t.title.slice(0, SUBJECT), goal: "" })), ...rounds.filter((r) => r.subject).map((r) => ({ name: r.subject, goal: goalOf(r.line) }))].reverse().map((o) => [o.name, o])).values()].reverse();
  const minutes = due.reduce((n, i) => n + i.minutes, 0), target = due.reduce((n, i) => n + i.target_minutes!, 0);
  return (
    <>
      <Hero on="study">
        <p className="tag">Focused today</p>
        <h1>{minutesText(target ? minutes : rounds.reduce((n, r) => n + r.minutes, 0))}{target > 0 && <small> of {minutesText(target)}</small>}</h1>
      </Hero>
      <section className="page">
        {timer ? <p>{{ studying: `Round ${timer.round} is going. It stops by itself after ${lengths.focus} ${lengths.focus === 1 ? "minute" : "minutes"}, even if you close this page.`, paused: "Paused. Paused time doesn't count.", break: "Take your break. The next round waits until you start it.", ready: "Break's over. Start the next round when you're ready." }[timer.state]}</p>
          : <StartForm goals={timed.map(({ id, title }) => ({ id, title }))} others={goals.filter((g) => !g.target_minutes).map(({ id, title }) => ({ id, title }))} offers={offers} hint={topics[0]?.name} minutes={lengths.focus} />}
        {rounds.length > 0 && <><h2 className="tag soft">Today's sessions</h2><ul className="rounds">{rounds.map((r) => <Round key={r.id} id={r.id} name={r.subject || r.title} at={r.at} minutes={minutesText(r.minutes)} goal={goalOf(r.line)} goals={goals.map(({ id, title }) => ({ id, title }))} />)}</ul></>}
        <details className="add"><summary>Change the lengths: {lengths.focus} min focus, {lengths.rest} min break, {lengths.long} min after 4 rounds</summary><LengthsForm lengths={lengths} /></details>
      </section>
    </>
  );
}
