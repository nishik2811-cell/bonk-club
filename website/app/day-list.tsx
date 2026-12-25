"use client";
import { startTransition, useActionState, useOptimistic, useState } from "react";
import { addMinutes, tick, undoMinutes } from "./goal-actions";
import { minutesText } from "@/lib/days";
import type { Item } from "@/lib/goals";

const Mark = ({ done }: { done: boolean }) => <svg className="mark" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" />{done && <path d="M7 12.500l3.500 3.500L17.500 8.500" />}</svg>;

function TickRow({ item, day }: { item: Item; day: string }) {
  const [done, show] = useOptimistic(item.done); // shows at once, and goes back by itself if saving fails
  const [problem, setProblem] = useState<string>();
  return (
    <li className={done ? "done" : undefined}>
      <button type="button" className="row" role="checkbox" aria-checked={done} data-cursor={done ? "UNDO" : "TICK IT OFF"}
        onClick={() => startTransition(async () => { show(!done); setProblem(await tick(item.id, day, !done).catch(() => "That didn't save. Check your connection and try again.")); })}>
        <Mark done={done} /><span>{item.title}</span>
      </button>
      {problem && <p className="problem" role="alert">{problem}</p>}
    </li>
  );
}

function StudyRow({ item, day }: { item: Item; day: string }) {
  const [state, act, busy] = useActionState(addMinutes, undefined);
  const target = item.target_minutes!, part = Math.min(1, item.minutes / target);
  return (
    <li className={item.done ? "done" : undefined}>
      <div className="row">
        <Mark done={item.done} /><span>{item.title}</span>
        <b className="amount">{minutesText(item.minutes)} <i>/ {minutesText(target)}</i></b>
      </div>
      <div className="bar" role="progressbar" aria-label={item.title} aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(item.minutes, target)}><i style={{ width: `${part * 100}%` }} /></div>
      <div className="by-hand">
        <form action={act} key={state?.saved}>
          <input type="hidden" name="id" value={item.id} /><input type="hidden" name="day" value={day} />
          <label><span className="sr">Minutes to add to {item.title}</span><input name="minutes" type="number" inputMode="numeric" min={1} max={960} required placeholder="30" /></label>
          <button className="small" disabled={busy}>Add minutes</button>
        </form>
        {item.by_hand > 0 && <form action={undoMinutes}><input type="hidden" name="id" value={item.id} /><input type="hidden" name="day" value={day} /><button className="plain">Undo last</button></form>}
      </div>
      {item.by_hand > 0 && <small>{minutesText(item.by_hand)} added by hand</small>}
      {state?.error && <p className="problem" role="alert">{state.error}</p>}
    </li>
  );
}

export const DayList = ({ items, day }: { items: Item[]; day: string }) => (
  <ul className="day">{items.map((i) => (i.target_minutes ? <StudyRow key={i.id} item={i} day={day} /> : <TickRow key={i.id} item={i} day={day} />))}</ul>
);
