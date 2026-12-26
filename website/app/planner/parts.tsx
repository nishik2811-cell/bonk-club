import Link from "next/link";
import { named } from "@/lib/named";
import { minutesText } from "@/lib/days";
import { nowOn, pace, paceText, place, type Placed, type Plan, type Source, type Topic } from "@/lib/plan";

export const shortDay = (day: string) => new Intl.DateTimeFormat("en", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(day + "T12:00:00Z"));
export const Links = ({ sources }: { sources: Source[] }) => sources.length > 0 && <p className="links">{sources.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer nofollow">{s.title}<span className="sr"> (opens in a new tab)</span></a>)}</p>;
const SAYS: Record<Placed["state"], string> = { done: "Done", today: "Today", later: "", nofit: "Doesn't fit yet" };

export function Topics({ plan, topics, today }: { plan: Plan; topics: Topic[]; today: string }) {
  const at = plan.state === "active" ? place(plan, today) : [];
  return <ol className="topics">{topics.map((t, i) => (
    <li key={i} className={at[i]?.state}>
      <span className="tag soft">{at[i] ? SAYS[at[i].state] || shortDay(at[i].day!) : `Day ${Math.floor(i / Math.max(1, Math.round(plan.daily / plan.base))) + 1}`}</span>
      <details><summary>{named(t)}</summary><p>{t.task}</p><Links sources={t.sources} /></details>
    </li>))}</ol>;
}
// What the plan has for today, and why today's time is what it is.
export function PlanToday({ plan, topics, today, link }: { plan: Plan; topics: Topic[]; today: string; link?: string }) {
  const now = place(plan, today).filter((x) => x.state === "today"), { fits, days } = pace(plan, today), why = paceText(plan, today), on = nowOn(plan);
  return (
    <section className="plan-today">
      <h2 className="tag soft">{link ? <Link href={`/planner?plan=${plan.id}`}>{link}</Link> : "Today"}</h2>
      {now.map(({ i }) => <div key={i} className={i < on || plan.now >= plan.count * plan.base ? "done" : undefined}><strong>{named(topics[i])}</strong><p>{topics[i].task}</p><Links sources={topics[i].sources} /></div>)}
      {!now.length && fits && <p>{days.length ? `Nothing from your plan today. It goes on ${shortDay(days[0])}.` : "That's the whole plan done."}</p>}
      {fits ? why && <p className="quiet">{why}</p> : link && <p className="rescue">What&apos;s left doesn&apos;t fit in {minutesText(plan.minutes)} a day any more. <Link href={`/planner?plan=${plan.id}`}>Choose what to do</Link></p>}
    </section>
  );
}
