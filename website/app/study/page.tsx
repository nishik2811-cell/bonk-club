import Link from "next/link";
import { redirect } from "next/navigation";
import { Hero } from "../hero";
import { FirstForm, LengthsForm, StartForm } from "./study-forms";
import { dayFor, minutesText } from "@/lib/days";
import { query } from "@/lib/db";
import { dayItems, myGoals } from "@/lib/goals";
import { activePlans, nowOn, topicsOf } from "@/lib/plan";
import { me } from "@/lib/session";
import { timerNow, todaysRounds } from "@/lib/timer";

export default async function Study() {
  const person = await me();
  if (!person) redirect("/sign-in");
  const today = dayFor(person.time_zone);
  const [goals, items, { timer, lengths }, rounds, plans] = await Promise.all([myGoals(query, person.id, today), dayItems(query, person.id, today), timerNow(query, person.id), todaysRounds(query, person.id, today), activePlans(query, person.id, today)]);
  const topics = Object.fromEntries(await Promise.all(plans.map(async (p) => [p.goal_id!, (await topicsOf(query, p.id))[nowOn(p)]?.topic.slice(0, 40)]))) as Record<string, string | undefined>; // by goal
  const timed = goals.filter((g) => g.target_minutes).sort((a, b) => Number(b.planned) - Number(a.planned)), due = items.filter((i) => i.target_minutes);
  const minutes = due.reduce((n, i) => n + i.minutes, 0), target = due.reduce((n, i) => n + i.target_minutes!, 0);
  return (
    <>
      <Hero on="study">
        <p className="tag">Studied today</p>
        <h1>{minutesText(target ? minutes : rounds.reduce((n, r) => n + (r.study ? r.minutes : 0), 0))}{target > 0 && <small> of {minutesText(target)}</small>}</h1>
      </Hero>
      <section className="page">
        {!timed.length && !timer ? <FirstForm minutes={lengths.focus} />
          : timer ? <p>{{ studying: `Round ${timer.round} is going. It stops by itself after ${lengths.focus} ${lengths.focus === 1 ? "minute" : "minutes"}, even if you close this page.`, paused: "Paused. Paused time doesn't count.", break: "Take your break. The next round waits until you start it.", ready: "Break's over. Start the next round when you're ready." }[timer.state]}</p>
          : <StartForm goals={timed.map((g) => ({ id: g.id, title: g.title, topic: topics[g.line] }))} minutes={lengths.focus} subjects={[...new Set(rounds.map((r) => r.subject).filter(Boolean))]} />}
        {rounds.length > 0 && <><h2 className="tag soft">Today's rounds</h2><ul className="rounds">{rounds.map((r) => <li key={r.id}><span>{r.subject || r.title}</span><small>{r.at}</small><b>{minutesText(r.minutes)}</b></li>)}</ul></>}
        {timed.length > 0 && <details className="add"><summary>Change the lengths: {lengths.focus} min study, {lengths.rest} min break, {lengths.long} min after 4 rounds</summary><LengthsForm lengths={lengths} /></details>}
      </section>
    </>
  );
}
