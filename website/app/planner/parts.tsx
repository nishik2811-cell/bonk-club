import Link from "next/link";
import { named } from "@/lib/named";
import { minutesText } from "@/lib/days";
import { pace, paceText, place, timed as byTimer, type Placed, type Plan, type Source, type Topic } from "@/lib/plan";
import { Mark } from "../day-list";
import { DropTopic, Tick } from "./planner-ui";

export const shortDay = (day: string) => new Intl.DateTimeFormat("en", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(day + "T12:00:00Z"));
// Titles in another script often come out of a PDF broken, so those show the site instead.
export const Links = ({ sources }: { sources: Source[] }) => sources.length > 0 && <p className="links">{sources.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer nofollow">{/\p{Script=Latin}/u.test(s.title) ? s.title : new URL(s.url).host.replace(/^www\./, "")}<span className="sr"> (opens in a new tab)</span></a>)}</p>;
const SAYS: Record<Placed["state"], string> = { done: "Done", today: "Today", later: "", nofit: "Doesn't fit yet" };

// Finished by the timer alone, without a tick.
const timed = (plan: Plan, t: Topic, i: number) => plan.state === "active" && !t.done && byTimer(plan, i);
export const doneCount = (plan: Plan, topics: Topic[]) => topics.filter((t, i) => t.done || timed(plan, t, i)).length;

export function Topics({ plan, topics, today }: { plan: Plan; topics: Topic[]; today: string }) {
  const at = plan.state === "active" ? place(plan, today) : [];
  return <ol className="topics">{topics.map((t, i) => (
    <li key={`${i} ${t.topic}`} className={[at[i]?.state !== "done" && at[i]?.state, at.length > 0 && "ticking", (t.done || timed(plan, t, i)) && "done"].filter(Boolean).join(" ")}>
      {at.length > 0 && <Tick plan={plan.id} n={i + 1} name={named(t)} done={Boolean(t.done)} timed={timed(plan, t, i)} />}
      <span className="tag soft">{t.done ? "Done" : at[i] ? SAYS[at[i].state] || shortDay(at[i].day!) : `Day ${Math.floor(i / Math.max(1, Math.round(plan.daily / plan.base))) + 1}`}</span>
      <details><summary>{named(t)}</summary><p>{t.task}</p><Links sources={t.sources} /></details>
      {at.length > 0 && !timed(plan, t, i) && plan.count > 1 && <DropTopic plan={plan.id} n={i + 1} name={named(t)} />}
    </li>))}</ol>;
}
// Today if the plan has something today, or else the next day it does.
const nearest = (plan: Plan, today: string) => { const at = place(plan, today); return at.some((x) => x.day === today) ? today : at.find((x) => x.day)?.day; };
// The tick beside a plan's name: everything it has that day at once.
export function DayTick({ plan, topics, today, day = nearest(plan, today) }: { plan: Plan; topics: Topic[]; today: string; day?: string | null }) {
  const on = place(plan, today).filter((x) => x.day && x.day === day), left = on.filter(({ i }) => !timed(plan, topics[i], i));
  if (!on.length) return <Mark done={false} />;
  return <Tick plan={plan.id} n={left.map(({ i }) => i + 1)} name={`All of ${plan.goal}, ${day === today ? "today" : shortDay(day!)}`} done={left.length > 0 && left.every(({ i }) => topics[i].done)} timed={!left.length} />;
}
// What a plan has for one day, with its name over it. Today also says when what's left doesn't fit.
export function PlanDay({ plan, topics, today, day }: { plan: Plan; topics: Topic[]; today: string; day: string }) {
  const on = place(plan, today).filter((x) => x.day === day), stuck = day === today && !pace(plan, today).fits;
  if (!on.length && !stuck) return null;
  return (
    <section className="plan-day">
      <h3>{on.length > 0 && <DayTick plan={plan} topics={topics} today={today} day={day} />}<Link href={`/planner?plan=${plan.id}`}>{plan.goal}</Link></h3>
      <ul>{on.map(({ i }) => { const t = topics[i], name = named(t), full = timed(plan, t, i); return <li key={`${i} ${name}`} className={t.done || full ? "done" : undefined}><Tick plan={plan.id} n={i + 1} name={name} done={Boolean(t.done)} timed={full} /><details><summary>{name}</summary><p>{t.task}</p><Links sources={t.sources} /></details>{!full && plan.count > 1 && <DropTopic plan={plan.id} n={i + 1} name={name} />}</li>; })}</ul>
      {stuck && <p className="rescue">What&apos;s left doesn&apos;t fit in {minutesText(plan.minutes)} a day any more. <Link href={`/planner?plan=${plan.id}`}>Choose what to do</Link></p>}
    </section>
  );
}
// What the plan has for today, or next when there's nothing today, and why today's time is what it is.
// "under" is for below its goal in the day's list, which says the name already. "title" is for when that goal isn't in the list.
export function PlanToday({ plan, topics, today, title, under }: { plan: Plan; topics: Topic[]; today: string; title?: boolean; under?: boolean }) {
  const day = nearest(plan, today), on = day === today, next = on ? null : day, now = place(plan, today).filter((x) => x.day && x.day === day && (on || title || under)), all = now.length > 0 && <DayTick plan={plan} topics={topics} today={today} />;
  const { fits, days } = pace(plan, today), why = paceText(plan, today), away = title || under;
  return (
    <section className="plan-today">
      {title ? <h3>{all}<Link href={`/planner?plan=${plan.id}`}>{plan.goal}</Link><small>{doneCount(plan, topics)} of {plan.count} done</small></h3> : !under && <h3>{all}Today</h3>}
      {!on && fits && <p className="quiet">{next ? `Nothing from this plan today. ${away ? `Next, on ${shortDay(next)}:` : `It goes on ${shortDay(next)}.`}` : days.length ? "" : "That's the whole plan done."}</p>}
      {now.map(({ i }) => { const t = topics[i], name = named(t), full = timed(plan, t, i); return <div key={`${i} ${name}`} className={t.done || full ? "done" : undefined}><Tick plan={plan.id} n={i + 1} name={name} done={Boolean(t.done)} timed={full} /><div><strong>{name}</strong><p>{t.task}</p><Links sources={t.sources} /></div>{!full && plan.count > 1 && <DropTopic plan={plan.id} n={i + 1} name={name} />}</div>; })}
      {fits ? why && <p className="quiet">{why}</p> : away && <p className="rescue">What&apos;s left doesn&apos;t fit in {minutesText(plan.minutes)} a day any more. <Link href={`/planner?plan=${plan.id}`}>Choose what to do</Link></p>}
    </section>
  );
}
