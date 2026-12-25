"use client";
import { useState } from "react";
import { keepGoal, removeGoal } from "../goal-actions";
import { seenBy } from "../sees";
import { GoalForm } from "./goal-form";
import { daysText, minutesText } from "@/lib/days";
import type { Goal } from "@/lib/goals";

const short = (day: string) => new Intl.DateTimeFormat("en", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(day + "T12:00:00Z"));
const about = (g: { days: number; target_minutes: number | null }) => (g.target_minutes ? `${minutesText(g.target_minutes)} · ` : "") + daysText(g.days);

export function GoalList({ goals, today }: { goals: Goal[]; today: string }) {
  const [editing, edit] = useState<string>();
  return (
    <ul className="goals">
      {goals.map((g) => {
        const leaving = g.ends_on === today && !g.next;
        return (
          <li key={g.id}>
            <div className="goal"><div><strong>{g.title}</strong><small>{about(g)}{g.ends_on && g.ends_on > today && ` · until ${short(g.ends_on)}`}{seenBy(g.sees) && ` · ${seenBy(g.sees)}`}</small></div>
              {editing !== g.id && !leaving && <button className="plain" type="button" onClick={() => edit(g.id)} aria-label={`Change ${g.title}`}>Change</button>}</div>
            {(g.next || leaving) && (
              <form action={keepGoal} className="waiting">
                <input type="hidden" name="id" value={g.id} />
                <span>{g.next ? `From tomorrow: ${about(g.next)}` : "Last day today. Gone tomorrow."}</span>
                <button className="plain">{g.next ? "Keep as it was" : "Keep it"}</button>
              </form>
            )}
            {editing === g.id && (
              <div className="edit">
                <GoalForm goal={g.next ? { ...g, ...g.next } : g} onSaved={() => edit(undefined)} />
                <div className="edit-more">
                  <button className="plain" type="button" onClick={() => edit(undefined)}>Cancel</button>
                  {!g.planned && <form action={async (f) => { await removeGoal(f); edit(undefined); }}><input type="hidden" name="id" value={g.id} /><button className="plain warn">{g.is_new ? "Remove" : "Remove from tomorrow"}</button></form>}
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
