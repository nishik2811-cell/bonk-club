"use client";
import { useActionState } from "react";
import { saveLengths, startRound } from "../study-actions";
import type { Lengths } from "@/lib/timer";

export function StartForm({ goals, minutes, subjects, topic }: { goals: { id: string; title: string }[]; minutes: number; subjects: string[]; topic?: string }) {
  const [state, act, busy] = useActionState(startRound, undefined);
  return (
    <form action={act}>
      {goals.length > 1 ? <fieldset><legend>Which goal?</legend><div className="choices">{goals.map((g, i) => <label key={g.id}><input type="radio" name="goal" value={g.id} defaultChecked={!i} /><span>{g.title}</span></label>)}</div></fieldset>
        : <input type="hidden" name="goal" value={goals[0].id} />}
      <label><span>What are you studying? (optional)</span><input name="subject" maxLength={40} placeholder="Physics" defaultValue={topic} key={topic} list="subjects" autoComplete="off" /></label>
      <datalist id="subjects">{subjects.map((s) => <option key={s} value={s} />)}</datalist>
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
