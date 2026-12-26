"use client";
import { startTransition, useActionState, useOptimistic, useState, useTransition } from "react";
import { startRound } from "./study-actions";
import { addMinutes, tick, undoMinutes } from "./goal-actions";
import { minutesText } from "@/lib/days";
import type { Item } from "@/lib/goals";

export const Mark = ({ done }: { done: boolean }) => <svg className="mark" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" />{done && <path d="M7 12.500l3.500 3.500L17.500 8.500" />}</svg>;

// Asks once more in the same place. "drop" says false when it couldn't.
export function Drop({ name, drop }: { name: string; drop: () => Promise<unknown> }) {
  const [sure, ask] = useState(false), [failed, fail] = useState(false), [busy, go] = useTransition();
  return <button type="button" className={sure ? "plain warn drop" : "plain drop"} disabled={busy} aria-label={sure ? `Yes, delete ${name}` : `Delete ${name}`} onBlur={() => ask(false)} onClick={() => (sure ? go(async () => { fail((await drop().catch(() => false)) === false); ask(false); }) : ask(true))}>{busy ? "Deleting…" : failed ? "Didn't work" : sure ? "Really?" : "Delete"}</button>;
}
// The same rounds and breaks as studying. One thing at a time, so the others wait while one is going.
function StartTimer({ item, timer }: { item: Item; timer?: string }) { // timer: the goal it's going for, "" if none, and nothing at all for yesterday
  const [state, act, busy] = useActionState(startRound, undefined);
  if (timer === item.id) return <span className="tag timing">On now</span>;
  if (timer !== "") return null;
  return <form action={act} className="timing"><input type="hidden" name="goal" value={item.id} />{state?.error && <small role="alert">{state.error}</small>}<button className="small" disabled={busy}>Start timer<span className="sr"> for {item.title}</span></button></form>;
}

// The time the timer added can go too, not only what was typed in.
const TakeOff = ({ item, day }: { item: Item; day: string }) => item.last > 0 && <form action={undoMinutes}><input type="hidden" name="id" value={item.id} /><input type="hidden" name="day" value={day} /><button className="plain">Remove last {minutesText(item.last)}<span className="sr"> of {item.title}</span></button></form>;

function TickRow({ item, day, timer }: { item: Item; day: string; timer?: string }) {
  const [done, show] = useOptimistic(item.done); // shows at once, and goes back by itself if saving fails
  const [problem, setProblem] = useState<string>();
  return (
    <li className={done ? "done" : undefined}>
      <div className="tick-row"><button type="button" className="row" role="checkbox" aria-checked={done} data-cursor={done ? "UNDO" : "TICK IT OFF"}
        onClick={() => startTransition(async () => { show(!done); setProblem(await tick(item.id, day, !done).catch(() => "That didn't save. Check your connection and try again.")); })}>
        <Mark done={done} /><span>{item.title}</span>{item.minutes > 0 && <b className="amount">{minutesText(item.minutes)}</b>}
      </button><StartTimer item={item} timer={timer} /></div>
      <TakeOff item={item} day={day} />
      {problem && <p className="problem" role="alert">{problem}</p>}
    </li>
  );
}

function StudyRow({ item, day, timer, tick, children }: { item: Item; day: string; timer?: string; tick?: React.ReactNode; children?: React.ReactNode }) {
  const [state, act, busy] = useActionState(addMinutes, undefined);
  const target = item.target_minutes!, part = Math.min(1, item.minutes / target);
  return (
    <li className={item.done ? "done" : undefined}>
      <div className="row">
        {tick ?? <Mark done={item.done} />}<span>{item.title}</span>
        <b className="amount">{minutesText(item.minutes)} <i>/ {minutesText(target)}</i></b>
      </div>
      <div className="bar" role="progressbar" aria-label={item.title} aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(item.minutes, target)}><i style={{ width: `${part * 100}%` }} /></div>
      <div className="by-hand">
        <form action={act} key={state?.saved}>
          <input type="hidden" name="id" value={item.id} /><input type="hidden" name="day" value={day} />
          <label><span className="sr">Minutes to add to {item.title}</span><input name="minutes" type="number" inputMode="numeric" min={1} max={960} required placeholder="30" /></label>
          <button className="small" disabled={busy}>Add minutes</button>
        </form>
        <StartTimer item={item} timer={timer} />
      </div>
      {(item.by_hand > 0 || item.last > 0) && <div className="took">{item.by_hand > 0 && <small>{minutesText(item.by_hand)} added by hand</small>}<TakeOff item={item} day={day} /></div>}
      {state?.error && <p className="problem" role="alert">{state.error}</p>}
      {children}
    </li>
  );
}

// "under" is what goes below a goal: a plan's topics. "ticks" is the tick for all of them.
export const DayList = ({ items, day, timer, under, ticks }: { items: Item[]; day: string; timer?: string; under?: Record<string, React.ReactNode>; ticks?: Record<string, React.ReactNode> }) => (
  <ul className="day">{items.map((i) => (i.target_minutes ? <StudyRow key={i.id} item={i} day={day} timer={timer} tick={ticks?.[i.line]}>{under?.[i.line]}</StudyRow> : <TickRow key={i.id} item={i} day={day} timer={timer} />))}</ul>
);
