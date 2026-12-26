"use client";
import { useActionState, useState } from "react";
import { saveLengths, startRound } from "../study-actions";
import type { Lengths } from "@/lib/timer";

export function StartForm({ goals, minutes, subjects }: { goals: { id: string; title: string; topic?: string }[]; minutes: number; subjects: string[] }) {
  const [state, act, busy] = useActionState(startRound, undefined), [picked, pick] = useState(goals[0].id), topic = goals.find((g) => g.id === picked)?.topic;
  return (
    <form action={act} id="start">
      {goals.length > 1 ? <fieldset><legend>Which goal?</legend><div className="choices">{goals.map((g, i) => <label key={g.id}><input type="radio" name="goal" value={g.id} defaultChecked={!i} onChange={() => pick(g.id)} /><span>{g.title}</span></label>)}</div></fieldset>
        : <input type="hidden" name="goal" value={goals[0].id} />}
      <label><span>What are you studying? (optional)</span><input name="subject" maxLength={40} placeholder="Physics" defaultValue={topic} key={`${picked} ${topic}`} list="subjects" autoComplete="off" /></label>
      <datalist id="subjects">{subjects.map((s) => <option key={s} value={s} />)}</datalist>
      {state?.error && <p className="problem" role="alert">{state.error}</p>}
      <button disabled={busy}>{busy ? "Starting…" : `Start ${minutes} minutes`}</button>
    </form>
  );
}
// With no study goal yet: name one, and the first round starts with it.
export function FirstForm({ minutes }: { minutes: number }) {
  const [state, act, busy] = useActionState(startRound, undefined);
  return (
    <form action={act} id="start">
      <label><span>What are you studying?</span><input name="title" maxLength={60} required placeholder="Physics" autoComplete="off" /></label>
      <div className="length"><label><input name="hours" type="number" inputMode="decimal" min={0.5} max={16} step={0.5} required defaultValue={2} /><span>hours a day</span></label></div>
      <small>This becomes a daily goal your friends can see. Change it any time on Goals.</small>
      {state?.error && <p className="problem" role="alert">{state.error}</p>}
      <button disabled={busy}>{busy ? "Starting…" : `Start ${minutes} minutes`}</button>
    </form>
  );
}
export function LengthsForm({ lengths }: { lengths: Lengths }) {
  const [state, act, busy] = useActionState(saveLengths, undefined);
  const field = (name: keyof Lengths, label: string, max: number) => <label><span>{label}</span><input name={name} type="number" inputMode="numeric" min={1} max={max} required defaultValue={lengths[name]} /></label>;
  return (
    <form action={act}>
      <div className="three">{field("focus", "Study", 120)}{field("rest", "Break", 60)}{field("long", "Long break", 90)}</div>
      <small>In minutes. A round that's already going keeps its length.</small>
      {state?.error ? <p className="problem" role="alert">{state.error}</p> : state?.saved ? <p role="status">Saved.</p> : null}
      <button disabled={busy}>Save</button>
    </form>
  );
}
