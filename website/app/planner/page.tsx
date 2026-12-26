import Link from "next/link";
import { redirect } from "next/navigation";
import { Hero } from "../hero";
import { doneCount, Links, PlanToday, shortDay, Topics } from "./parts";
import { ExamPlanForm } from "../calendar/calendar-ui";
import { Accept, Chat, Choose, PlanForm, RemovePlan, TakeIn, Waiting, Ways, type Start } from "./planner-ui";
import { aimsOf } from "@/lib/aims";
import { addDays, dayFor, daysText, minutesText } from "@/lib/days";
import { query } from "@/lib/db";
import { activePlans, examDays, MOST_PLANS, MOST_TRIMS, newPlan, pace, plansLeft, topicsOf, ways, type Plan } from "@/lib/plan";
import { aiReady, examsAhead } from "@/lib/planner";
import { chatOf } from "@/lib/plan-chat";
import { me } from "@/lib/session";

export const maxDuration = 300; // the research goes on after the page has answered

export default async function Planner({ searchParams }: { searchParams: Promise<{ aim?: string; plan?: string }> }) {
  const person = await me();
  if (!person) redirect("/sign-in");
  const today = dayFor(person.time_zone), { aim: aimId, plan: planId } = await searchParams;
  const [going, fresh] = await Promise.all([activePlans(query, person.id, today), newPlan(query, person.id, today)]), plan = [...going, ...(fresh && fresh.state !== "failed" ? [fresh] : [])].find((p) => p.id === planId);
  const back = <p className="back"><Link href="/planner">← All your plans</Link></p>;
  const topics = plan ? await topicsOf(query, plan.id) : [], said = plan ? await chatOf(query, plan.id) : [];
  const exams = await examsAhead(query, person.id, today);
  if (plan?.state === "active") {
    const canChange = aiReady() && plan.trims < MOST_TRIMS, added = plan.exams && canChange ? exams.filter((e) => !e.planned && examDays(plan.days, today, e.day).length) : [];
    const { fits, target } = pace(plan, today), w = ways(plan, today), ticked = doneCount(plan, topics), done = Math.min(1, Math.max(plan.now / (plan.count * plan.base), ticked / plan.count));
    return (
      <>
        <Hero on="planner"><p className="tag">Until {shortDay(plan.ends_on!)} · {daysText(plan.days)}</p><h1>{plan.goal}</h1></Hero>
        <section className="page">
          {back}
          <div className="bar" role="progressbar" aria-label="How much of the plan is done" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(done * 100)}><i style={{ width: `${done * 100}%` }} /></div>
          <p className="quiet">{ticked} of {plan.count} done. Tick a topic when you finish it, or the timer does it for you. Now {minutesText(target)} a day, never more than {minutesText(plan.minutes)}.</p>
          {plan.trimming ? !said.length && <Waiting>Changing your plan…</Waiting> : added.length ? <TakeIn plan={plan.id} exams={added.map((e) => e.subject).join(" and ")} /> : !fits && <Choose plan={plan.id} exams={plan.exams} most={plan.minutes} minutes={w.minutes} ends_on={w.ends_on} topics={canChange ? (plan.exams ? 1 : w.topics) : 0} over={plan.count - w.kept} />}
          {plan.problem && <p className="problem">{plan.problem}</p>}
          <PlanToday plan={plan} topics={topics} today={today} />
          {aiReady() && <><h2 className="tag soft">Change something</h2><Chat plan={plan.id} had={plan.lectures.map((l) => l.name)} first="How is it going? Tell me what isn't working, and I'll change the days you haven't started." said={said} busy={plan.trimming} hint="I was sick for two days" /></>}
          <div className="leave"><RemovePlan id={plan.id} goal={plan.goal} /></div>
          <h2 className="tag soft">The whole plan</h2>
          {plan.note && <p className="quiet">{plan.note}</p>}
          <Topics plan={plan} topics={topics} today={today} />
          <p className="quiet">Miss a day and its time is shared over the days left. Study extra and they get shorter.</p>
          <p className="quiet"><Link href="/calendar">Your calendar</Link>, where you can change exam dates and times, and <Link href="/timetable">your class timetable</Link></p>
        </section>
      </>
    );
  }
  if (plan?.state === "working") return <><Hero on="planner"><h1>Writing your plan</h1></Hero><section className="page">{back}<Waiting>{plan.exams ? "Looking up your subjects and sharing the days out between them." : `Looking up “${plan.goal}” and putting the days in order.`} It can take a few minutes, and you can leave this page.</Waiting></section></>;
  const days = plan?.state === "draft" ? Math.min(plan.count, examDays(plan.days, today, plan.due.length ? addDays(plan.due.at(-1)!.by, 1) : addDays(today, plan.span)).length) : 0;
  if (plan?.state === "draft") return (
    <>
      <Hero on="planner"><p className="tag">Your plan is ready</p><h1>{plan.goal}</h1></Hero>
      <section className="page">
        {back}
        <p>{days === 1 ? "1 study day" : `${days} study days`} of {minutesText(plan.daily)}{plan.count > days && ` in ${Math.round(plan.daily / plan.base)} sittings`}, starting today. That leaves room up to {minutesText(plan.minutes)} a day for catching up if you miss one.</p>
        {plan.note && <p className="quiet">{plan.note}</p>}
        {plan.lectures.length > 0 && <><h2 className="tag soft">Your lectures</h2><ul className="chosen">{plan.lectures.map((l) => <li key={l.name}><span>{l.name}</span><small>{l.pages} {l.pages === 1 ? "page" : "pages"}{l.hours && `, ${l.hard === 3 ? "hard" : l.hard === 1 ? "easy" : "medium"}, about ${minutesText(Math.round(l.hours * 60))}`}{!l.text && ". Only pictures, so what's in it couldn't be read"}</small></li>)}</ul></>}
        {aiReady() && <Chat plan={plan.id} had={plan.lectures.map((l) => l.name)} first={`Does this look right? Tell me what to change: longer or shorter, other days, less time, or something you already know. ${plan.lectures.length ? "Add another lecture with +." : "There are no lectures in this plan. Add yours with + and I'll write it again from them."}`} said={said} busy={plan.trimming} hint="Make it 6 weeks" />}
        <Accept wait={plan.trimming} />
        <h2 className="tag soft">Day by day</h2>
        <Topics plan={plan} topics={topics} today={today} />
        <h2 className="tag soft">Where it comes from</h2>
        <Links sources={plan.sources} />
        <p className="quiet">An AI wrote this from {!plan.lectures.some((l) => l.text) ? "those pages" : plan.sources.length ? "your lectures, and those pages are for more reading and practice" : "your lectures"}, so check exam dates and the syllabus against your college&apos;s own.</p>
      </section>
    </>
  );
  // No plan opened: the ones they have, and a new one.
  const failed = fresh?.state === "failed" ? fresh : undefined, aim = aimId ? (await aimsOf(query, person.id, person.id)).find((a) => a.id === aimId) : undefined;
  const start: Start | undefined = (failed?.exams ? undefined : failed) ?? (aim && { goal: aim.title, span: Math.min(364, Math.max(1, Math.round((Date.parse(aim.ends_on) - Date.parse(today)) / 864e5))) });
  const waiting = fresh && !failed ? fresh : undefined, all = [...(waiting ? [waiting] : []), ...going], examPlan = going.find((p) => p.exams);
  const about = (p: Plan) => p.state === "working" ? "Being written now" : p.state === "draft" ? "Ready. Look through it, change it, then start it" : !pace(p, today).fits ? "What's left doesn't fit any more: choose what to do" : `${minutesText(pace(p, today).target)} a day until ${shortDay(p.ends_on!)} · ${Math.round(Math.min(1, p.now / (p.count * p.base)) * 100)}% done`;
  const { most, left } = await plansLeft(query, person.id);
  const make = (
    <>
      <p className="quiet">You can make {most} new plans in 30 days, and you have {left} left. Changing a plan in its chat doesn&apos;t use one up.</p>
      {failed?.problem && <p className="problem">{failed.problem}</p>}
      <Ways first={start || examPlan ? "other" : "exams"}
        exams={examPlan ? <p>Your exams already have a plan. <Link href={`/planner?plan=${examPlan.id}`}>Open it</Link> and say what to change.</p> : <><p>Say when your exams are and how you find each one. The harder ones get more days, the last day before an exam is for that subject, and the plan moves along if a date changes.</p><ExamPlanForm exams={exams} start={failed?.exams ? failed : undefined} /></>}
        other={<><p>Say what you want and how long you have. It reads up on it, writes a plan for each day with links, and changes it when you miss a day.</p><PlanForm start={start} /></>} />
    </>
  );
  return (
    <>
      <Hero on="planner">{all.length > 0 && <p className="tag">{all.length === 1 ? "1 plan" : `${all.length} plans`}</p>}<h1>{all.length ? "Your plans" : "Plan with AI"}</h1></Hero>
      <section className="page">
        {all.length > 0 && <><ul className="plans">{all.map((p) => <li key={p.id}><Link href={`/planner?plan=${p.id}`}><b>{p.goal}</b><small>{about(p)}</small></Link>{p.state !== "working" && <RemovePlan short id={p.id} goal={p.goal} draft={p.state === "draft"} />}</li>)}</ul>
          <p className="quiet">Open a plan to see its days and tell the planner what to change.</p></>}
        {!aiReady() ? <p>The planner isn&apos;t switched on yet. Whoever runs this site needs to add its two keys. Everything else works without it.</p>
          : waiting ? <p className="quiet">You can make another once you&apos;ve started or removed the new one.</p>
          : going.length >= MOST_PLANS ? <p className="quiet">That&apos;s {MOST_PLANS} plans, which is the limit. Remove one to make another.</p>
          : !left ? <p className="quiet">{most ? `You've used your ${most} new plans for these 30 days.` : "You can't make new plans right now."} You can still change the ones you have in their chat.</p>
          : all.length ? <details className="add" open={Boolean(failed || aim)}><summary>Make another plan</summary>{make}</details> : make}
        <p className="quiet"><Link href="/timetable">Your class timetable</Link>, filled in from a photo.</p>
      </section>
    </>
  );
}
