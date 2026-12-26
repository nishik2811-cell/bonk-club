"use client";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useState, useTransition } from "react";
import { dropDraft, giveRoom, makePlan, stopPlan, usePlan } from "../plan-actions";
import { SeesField } from "../sees";
import { shortDay } from "./parts";
import { EVERY_DAY, minutesText, WEEKDAYS } from "@/lib/days";

const WEEKS = [1, 2, 4, 6, 8, 12];
export type Start = { goal: string; level?: string; weeks: number; days?: number; minutes?: number };
export function PlanForm({ start }: { start?: Start }) {
  const [state, act, busy] = useActionState(makePlan, undefined), minutes = start?.minutes ?? 120, days = start?.days ?? EVERY_DAY;
  const weeks = WEEKS.filter((w) => w <= (start?.weeks ?? 4)).at(-1) ?? 1;
  return (
    <form className="goal-form" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => act(f)); }}>
      <label><span>What do you want to get done?</span><input name="goal" required minLength={3} maxLength={200} defaultValue={start?.goal} placeholder="Finals in physics, chemistry and maths" autoComplete="off" /></label>
      <label><span>Where are you now? (optional)</span><input name="level" maxLength={200} defaultValue={start?.level} placeholder="Halfway through the physics book" autoComplete="off" /></label>
      <fieldset><legend>How many weeks?</legend><div className="choices days">{WEEKS.map((w) => <label key={w}><input type="radio" name="weeks" value={w} defaultChecked={w === weeks} /><span>{w}</span></label>)}</div></fieldset>
      <fieldset><legend>The most time you have in a day</legend><div className="length">
        <label><input name="hours" type="number" inputMode="numeric" min={0} max={16} defaultValue={Math.floor(minutes / 60)} /><span>hours</span></label>
        <label><input name="minutes" type="number" inputMode="numeric" min={0} max={59} defaultValue={minutes % 60} /><span>minutes</span></label></div></fieldset>
      <fieldset><legend>Which days?</legend><div className="choices days">{WEEKDAYS.map((d, i) => <label key={d}><input type="checkbox" name="day" value={i} defaultChecked={Boolean(days & (1 << i))} aria-label={d} /><span aria-hidden="true">{d.slice(0, 3)}</span></label>)}</div></fieldset>
      <small>What you type goes to a search service and an AI, so leave out names and anything private.</small>
      {state?.error && <p className="problem" role="alert">{state.error}</p>}
      <button type="submit" disabled={busy}>{busy ? "Starting…" : "Research and write my plan"}</button>
    </form>
  );
}
// Looks again every few seconds until the plan is there.
export function Waiting({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  useEffect(() => { const t = setInterval(() => router.refresh(), 3000); return () => clearInterval(t); }, []);
  return <div className="writing" role="status"><i aria-hidden="true" />{children}</div>;
}
export function Accept() {
  const [state, act, busy] = useActionState(usePlan, undefined);
  return (
    <form action={act} className="goal-form">
      <SeesField />
      {state?.error && <p className="problem" role="alert">{state.error}</p>}
      <button disabled={busy}>{busy ? "Starting…" : "Use this plan"}</button>
      <button type="button" className="plain" onClick={() => startTransition(() => dropDraft())}>Throw it away</button>
    </form>
  );
}
export function Choose({ most, minutes, ends_on, topics, over, exams }: { exams: boolean; most: number; minutes: number | null; ends_on: string | null; topics: number; over: number }) {
  const [busy, go] = useTransition(), pick = (how: "time" | "date" | "topics") => () => go(() => giveRoom(how));
  return (
    <section className="choose">
      <p><b>What&apos;s left doesn&apos;t fit any more.</b> You&apos;ve missed more than your {minutesText(most)} a day can catch up on. What should give?</p>
      {ends_on && <button type="button" disabled={busy} onClick={pick("date")}>Finish later, on {shortDay(ends_on)}</button>}
      {minutes && <button type="button" disabled={busy} className="small" onClick={pick("time")}>Up to {minutesText(minutes)} a day</button>}
      {topics > 0 && <button type="button" disabled={busy} className="small" onClick={pick("topics")}>{exams ? "Fit the topics to the days left" : `Fewer topics: ${topics} instead of ${over}`}</button>}
      <small>Today&apos;s time stays as it is.</small>
    </section>
  );
}
export function TakeIn({ exams }: { exams: string }) {
  const [busy, go] = useTransition();
  return <section className="choose"><p><b>{exams} {exams.includes(" and ") ? "aren't" : "isn't"} in this plan yet.</b> The days left can be shared out again to make room. What you&apos;ve done stays.</p><button type="button" disabled={busy} onClick={() => go(() => giveRoom("topics"))}>Work it in</button></section>;
}
// Two ways in: around exam dates, or for anything else.
export function Ways({ exams, other, first }: { exams: React.ReactNode; other: React.ReactNode; first: "exams" | "other" }) {
  const [way, set] = useState(first);
  return <>
    <fieldset className="ways"><legend>What&apos;s it for?</legend><div className="choices">{([["exams", "My exams"], ["other", "Something else"]] as const).map(([v, name]) => <label key={v}><input type="radio" name="way" checked={way === v} onChange={() => set(v)} /><span>{name}</span></label>)}</div></fieldset>
    <div hidden={way !== "exams"}>{exams}</div><div hidden={way !== "other"}>{other}</div>
  </>;
}
export function Stop() {
  const [asking, ask] = useState(false);
  return asking ? <div className="sure"><p>Stop this plan? Your study time and streak stay, and today still counts.</p><button type="button" className="small danger" onClick={() => startTransition(() => stopPlan())}>Stop it</button><button type="button" className="plain" autoFocus onClick={() => ask(false)}>Keep going</button></div>
    : <button type="button" className="plain" onClick={() => ask(true)}>Stop this plan</button>;
}
