"use client";
import Link from "next/link";
import { startTransition, useActionState, useEffect, useOptimistic, useRef, useState } from "react";
import { addStep, reachAim, removeAim, removeStep, saveAim, tickStep } from "../aim-actions";
import { Drop, Mark } from "../day-list";
import { SeesField, seenBy } from "../sees";
import { addDays, minutesText } from "@/lib/days";
import { partOf, type Aim, type Step } from "@/lib/aims";

const apart = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const date = (day: string) => new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(day + "T12:00:00Z"));
const left = (a: Aim, today: string) => {
  const n = apart(today, a.ends_on), w = Math.round(n / 7);
  return a.done ? "Reached" : n < 0 ? `Ended ${date(a.ends_on)}` : n === 0 ? "Last day today" : n < 14 ? `${n} ${n === 1 ? "day" : "days"} left` : `${w} weeks left`;
};
const SPANS = [["A month", 30], ["A semester", 126], ["A year", 365]] as const;

// How far along, with a notch for how much of the time has gone.
export function AimBar({ aim, today }: { aim: Aim; today: string }) {
  const part = partOf(aim), gone = Math.min(1, Math.max(0, apart(aim.starts_on, today) / Math.max(1, apart(aim.starts_on, aim.ends_on))));
  const says = aim.hours ? `${minutesText(aim.minutes)} of ${aim.hours}h` : aim.steps.length ? `${aim.steps.filter((s) => s.done).length} of ${aim.steps.length} steps` : "";
  return (
    <>
      <small>{[left(aim, today), says].filter(Boolean).join(" · ")}</small>
      {(says || aim.done) && <div className="bar aim-bar" role="progressbar" aria-label={aim.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(part * 100)}><i style={{ width: `${part * 100}%` }} />{!aim.done && gone > 0 && gone < 1 && <b style={{ left: `${gone * 100}%` }} title="Today" />}</div>}
    </>
  );
}

export function AimForm({ aim, today, onSaved }: { aim?: Aim; today: string; onSaved?: () => void }) {
  const [state, act, busy] = useActionState(saveAim, undefined), [hours, count] = useState(Boolean(aim?.hours)), [ends, end] = useState(aim?.ends_on ?? addDays(today, 126));
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.saved) { if (onSaved) onSaved(); else { form.current?.reset(); count(false); end(addDays(today, 126)); } } }, [state?.saved]);
  return (
    <form ref={form} className="goal-form" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => act(f)); }}>
      {aim && <input type="hidden" name="id" value={aim.id} />}
      <label><span>What do you want to reach?</span><input name="title" required maxLength={80} defaultValue={aim?.title} placeholder="Pass all my semester exams" autoComplete="off" /></label>
      <fieldset><legend>By when?</legend>
        <div className="choices">{SPANS.map(([name, n]) => <button key={name} type="button" className={ends === addDays(today, n) ? "small strong" : "small"} aria-pressed={ends === addDays(today, n)} onClick={() => end(addDays(today, n))}>{name}</button>)}
          <label className="by"><span className="sr">Or pick the date</span><input name="ends" type="date" required min={addDays(today, 1)} max={addDays(today, 5 * 366)} value={ends} onChange={(e) => end(e.target.value)} /></label></div></fieldset>
      <fieldset><legend>How do you measure it?</legend>
        <div className="choices">
          <label><input type="radio" name="kind" value="steps" checked={!hours} onChange={() => count(false)} /><span>Steps to tick off</span></label>
          <label><input type="radio" name="kind" value="hours" checked={hours} onChange={() => count(true)} /><span>Hours of focus</span></label>
        </div></fieldset>
      {hours ? <div className="length"><label><input name="hours" type="number" inputMode="numeric" min={1} max={5000} required defaultValue={aim?.hours ?? 200} /><span>hours in all, counted from your focus time</span></label></div>
        : !aim && <small>Add the steps once it's made, like chapters or exams.</small>}
      <SeesField sees={aim?.sees} />
      {state?.error && <p className="problem" role="alert">{state.error}</p>}
      <button type="submit" disabled={busy}>{busy ? "Saving…" : aim ? "Save" : "Add long-term goal"}</button>
    </form>
  );
}

function StepRow({ step }: { step: Step }) {
  const [done, show] = useOptimistic(step.done);
  return (
    <li className={done ? "done" : undefined}>
      <button type="button" className="row" role="checkbox" aria-checked={done} onClick={() => startTransition(async () => { show(!done); await tickStep(step.id, !done); })}>
        <svg className="mark" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" />{done && <path d="M7 12.500l3.500 3.500L17.500 8.500" />}</svg><span>{step.title}</span></button>
      <button type="button" className="plain" aria-label={`Delete ${step.title}`} onClick={() => startTransition(() => removeStep(step.id))}>Delete</button>
    </li>
  );
}
function AddStep({ aim }: { aim: Aim }) {
  const form = useRef<HTMLFormElement>(null);
  return <form ref={form} className="by-hand" action={async (f) => { form.current?.reset(); await addStep(f); }}><input type="hidden" name="id" value={aim.id} /><label><span className="sr">Next step for {aim.title}</span><input name="title" maxLength={80} required placeholder="Add a step" autoComplete="off" /></label><button className="small">Add</button></form>;
}
function AimCard({ aim, today }: { aim: Aim; today: string }) {
  const [editing, edit] = useState(false), [asking, ask] = useState(false);
  const full = !aim.done && partOf(aim) === 1;
  return (
    <li>
      <div className="goal"><div><strong>{aim.title}</strong>{seenBy(aim.sees) && <small>{seenBy(aim.sees)}</small>}</div>{!editing && <button className="plain" type="button" onClick={() => edit(true)} aria-label={`Change ${aim.title}`}>Change</button>}</div>
      <AimBar aim={aim} today={today} />
      {!aim.done && <p className="send"><Link href={`/planner?aim=${aim.id}`}>Plan this with AI</Link></p>}
      {!aim.hours && (aim.steps.length > 0 || !aim.done) && <details className="steps" open={!aim.done}><summary>Steps</summary>
        <ul>{aim.steps.map((s) => <StepRow key={s.id} step={s} />)}</ul>
        {!aim.done && <AddStep aim={aim} />}</details>}
      {(full || editing) && <p className="send"><button type="button" className={full ? undefined : "small"} onClick={() => startTransition(() => reachAim(aim.id, !aim.done))}>{aim.done ? "Not reached yet" : "Mark as reached"}</button></p>}
      {aim.fresh && !editing && <p className="quiet">You did it. <a href="/profile">Share it as a story</a></p>}
      {editing && <div className="edit"><AimForm aim={aim} today={today} onSaved={() => edit(false)} />
        {asking ? <div className="sure"><p>Remove “{aim.title}” and its steps for good?</p><button type="button" className="small danger" onClick={() => startTransition(() => removeAim(aim.id))}>Remove</button><button type="button" className="plain" autoFocus onClick={() => ask(false)}>Keep it</button></div>
          : <div className="edit-more"><button className="plain" type="button" onClick={() => edit(false)}>Cancel</button><button className="plain warn" type="button" onClick={() => ask(true)}>Remove</button></div>}</div>}
    </li>
  );
}
// One in the to-do list: its next steps to tick, or itself when it has none.
export function AimTodo({ aim, today }: { aim: Aim; today: string }) {
  const [done, show] = useOptimistic(aim.done), from = Math.max(0, aim.steps.findIndex((s) => !s.done) - 2), shown = aim.steps.slice(from, from + 8), more = aim.steps.length - shown.length;
  return (
    <li className={done ? "done" : undefined}>
      <div className="tick-row"><button type="button" className="row" role="checkbox" aria-checked={done} data-cursor={done ? "UNDO" : "TICK IT OFF"} onClick={() => startTransition(async () => { show(!done); await reachAim(aim.id, !done); })}><Mark done={done} /><span>{aim.title}</span></button><Drop name={aim.title} drop={() => removeAim(aim.id)} /></div>
      <div className="aim-under"><AimBar aim={aim} today={today} />
        {!aim.done && !aim.hours && <div className="steps">{shown.length > 0 && <ul>{shown.map((s) => <StepRow key={s.id} step={s} />)}</ul>}<AddStep aim={aim} />{more > 0 && <small><Link href="/goals">{more} more {more === 1 ? "step" : "steps"}</Link></small>}</div>}</div>
    </li>
  );
}
export const AimList = ({ aims, today }: { aims: Aim[]; today: string }) => <ul className="goals aims">{aims.map((a) => <AimCard key={a.id} aim={a} today={today} />)}</ul>;
