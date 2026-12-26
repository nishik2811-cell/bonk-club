import Link from "next/link";
import { redirect } from "next/navigation";
import { Hero } from "../hero";
import { Links, PlanToday, shortDay, Topics } from "./parts";
import { Accept, Choose, PlanForm, Stop, Waiting, type Start } from "./planner-ui";
import { aimsOf } from "@/lib/aims";
import { dayFor, daysText, minutesText } from "@/lib/days";
import { query } from "@/lib/db";
import { activePlan, MOST_TRIMS, newPlan, pace, topicsOf, ways } from "@/lib/plan";
import { aiReady } from "@/lib/planner";
import { me } from "@/lib/session";

export const maxDuration = 300; // the research goes on after the page has answered

export default async function Planner({ searchParams }: { searchParams: Promise<{ aim?: string }> }) {
  const person = await me();
  if (!person) redirect("/sign-in");
  const today = dayFor(person.time_zone), { aim: aimId } = await searchParams;
  const plan = (await activePlan(query, person.id, today)) ?? (await newPlan(query, person.id, today));
  const topics = plan ? await topicsOf(query, plan.id) : [];
  if (plan?.state === "active") {
    const { fits, target } = pace(plan, today), w = ways(plan, today), done = Math.min(1, plan.now / (plan.count * plan.base));
    return (
      <>
        <Hero on="planner"><p className="tag">Until {shortDay(plan.ends_on!)} · {daysText(plan.days)}</p><h1>{plan.goal}</h1></Hero>
        <section className="page">
          <div className="bar" role="progressbar" aria-label="How much of the plan is done" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(done * 100)}><i style={{ width: `${done * 100}%` }} /></div>
          <p className="quiet">{minutesText(plan.now)} of {minutesText(plan.count * plan.base)} studied. Now {minutesText(target)} a day, never more than {minutesText(plan.minutes)}.</p>
          {plan.trimming ? <Waiting>Making the plan shorter…</Waiting> : !fits && <Choose most={plan.minutes} minutes={w.minutes} ends_on={w.ends_on} topics={aiReady() && plan.trims < MOST_TRIMS ? w.topics : 0} over={plan.count - w.kept} />}
          {plan.problem && <p className="problem">{plan.problem}</p>}
          <PlanToday plan={plan} topics={topics} today={today} />
          <h2 className="tag soft">The whole plan</h2>
          {plan.note && <p className="quiet">{plan.note}</p>}
          <Topics plan={plan} topics={topics} today={today} />
          <p className="quiet">Miss a day and its time is shared over the days left. Study extra and they get shorter.</p>
          <p className="quiet"><Link href="/timetable">Your class timetable</Link></p>
          <Stop />
        </section>
      </>
    );
  }
  if (plan?.state === "working") return <><Hero on="planner"><h1>Writing your plan</h1></Hero><section className="page"><Waiting>Looking up “{plan.goal}” and putting the days in order. It can take a few minutes, and you can leave this page.</Waiting></section></>;
  if (plan?.state === "draft") return (
    <>
      <Hero on="planner"><p className="tag">Your plan is ready</p><h1>{plan.goal}</h1></Hero>
      <section className="page">
        <p>{plan.count} study days of {minutesText(plan.base)}, starting today. That leaves room up to your {minutesText(plan.minutes)} for catching up if you miss one.</p>
        {plan.note && <p className="quiet">{plan.note}</p>}
        <Accept />
        <h2 className="tag soft">Day by day</h2>
        <Topics plan={plan} topics={topics} today={today} />
        <h2 className="tag soft">Where it comes from</h2>
        <Links sources={plan.sources} />
        <p className="quiet">An AI wrote this from those pages, so check exam dates and the syllabus against your college&apos;s own.</p>
      </section>
    </>
  );
  const aim = aimId ? (await aimsOf(query, person.id, person.id)).find((a) => a.id === aimId) : undefined;
  const start: Start | undefined = plan ?? (aim && { goal: aim.title, weeks: Math.max(1, Math.ceil((Date.parse(aim.ends_on) - Date.parse(today)) / 6048e5)) });
  return (
    <>
      <Hero on="planner"><h1>Plan with AI</h1></Hero>
      <section className="page">
        {plan?.problem && <p className="problem">{plan.problem}</p>}
        <p className="quiet"><Link href="/timetable">Your class timetable</Link>, filled in from a photo.</p>
        {aiReady() ? <><p>Say what you want and how long you have. It reads up on it, writes a plan for each day with links, and changes it when you miss a day.</p><PlanForm start={start} /></>
          : <p>The planner isn&apos;t switched on yet. Whoever runs this site needs to add its two keys. Everything else works without it.</p>}
      </section>
    </>
  );
}
