"use client";
import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { saveGoal } from "../goal-actions";
import { SeesField } from "../sees";
import { EVERY_DAY, WEEKDAYS } from "@/lib/days";
import type { Sees } from "@/lib/sees";

type Start = { sees: Sees; id: string; title: string; days: number; target_minutes: number | null; is_new: boolean; planned?: boolean };

export function GoalForm({ goal, onSaved }: { goal?: Start; onSaved?: () => void }) {
  const [state, act, busy] = useActionState(saveGoal, undefined);
  const [study, setStudy] = useState(Boolean(goal?.target_minutes));
  const form = useRef<HTMLFormElement>(null), minutes = goal?.target_minutes ?? 120, days = goal?.days ?? EVERY_DAY;
  useEffect(() => { if (state?.saved) { if (onSaved) onSaved(); else { form.current?.reset(); setStudy(false); } } }, [state?.saved]);
  return (
    // onSubmit rather than action: React empties a form after an action, which would lose what was typed when something needs fixing.
    <form ref={form} className="goal-form" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => act(f)); }}>
      {goal && <input type="hidden" name="id" value={goal.id} />}
      <label><span>What do you want to keep up?</span><input name="title" required maxLength={60} defaultValue={goal?.title} placeholder="Gym, guitar, physics…" autoComplete="off" /></label>
      {goal?.planned ? <><input type="hidden" name="kind" value="tick" /><input type="hidden" name="day" value="0" /><p className="quiet">Your plan sets the days and the time. <Link href="/planner">Open the plan</Link></p></> : <>
      <fieldset>
        <legend>How is it done?</legend>
        <div className="choices">
          <label><input type="radio" name="kind" value="tick" checked={!study} onChange={() => setStudy(false)} /><span>Tick it off</span></label>
          <label><input type="radio" name="kind" value="study" checked={study} onChange={() => setStudy(true)} /><span>Spend a set time on it</span></label>
        </div>
      </fieldset>
      {study && (
        <fieldset>
          <legend>How long each day?</legend>
          <div className="length">
            <label><input name="hours" type="number" inputMode="numeric" min={0} max={16} defaultValue={Math.floor(minutes / 60)} /><span>hours</span></label>
            <label><input name="minutes" type="number" inputMode="numeric" min={0} max={59} defaultValue={minutes % 60} /><span>minutes</span></label>
          </div>
        </fieldset>
      )}
      <fieldset>
        <legend>Which days?</legend>
        <div className="choices days">
          {WEEKDAYS.map((d, i) => <label key={d}><input type="checkbox" name="day" value={i} defaultChecked={Boolean(days & (1 << i))} aria-label={d} /><span aria-hidden="true">{d.slice(0, 3)}</span></label>)}
        </div>
      </fieldset>
      </>}
      <SeesField sees={goal?.sees} />
      {goal && !goal.is_new && !goal.planned && <small>A new name and who can see it change right away. Changes to the days or time start tomorrow.</small>}
      {state?.error && <p className="problem" role="alert">{state.error}</p>}
      <button type="submit" disabled={busy}>{busy ? "Saving…" : goal ? "Save" : "Add goal"}</button>
    </form>
  );
}
