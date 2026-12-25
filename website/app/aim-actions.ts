"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { GoalState } from "./goal-actions";
import * as aims from "@/lib/aims";
import { dayFor } from "@/lib/days";
import { query } from "@/lib/db";
import { cleanSees } from "@/lib/sees";
import { me } from "@/lib/session";

async function who() { const p = await me(); if (!p) redirect("/sign-in"); return p; }
const text = (f: FormData, key: string) => { const v = f.get(key); return typeof v === "string" ? v : ""; };
const idOf = (s: unknown) => (typeof s === "string" && /^\d{1,18}$/.test(s) ? s : "0");
const fresh = () => revalidatePath("/", "layout");

export async function saveAim(_: GoalState, f: FormData): Promise<GoalState> {
  const p = await who(), today = dayFor(p.time_zone);
  const a = aims.cleanAim({ title: text(f, "title"), endsOn: text(f, "ends"), hours: text(f, "kind") === "hours" ? Number(text(f, "hours")) : null, sees: cleanSees(f.get("sees")) }, today);
  if (typeof a === "string") return { error: a };
  if (f.has("id")) { if (!(await aims.changeAim(query, p.id, idOf(f.get("id")), a))) return { error: "That goal isn't there any more." }; }
  else if (!(await aims.addAim(query, p.id, today, a))) return { error: `That's the limit of ${aims.MOST_AIMS} long-term goals at once.` };
  fresh();
  return { saved: Date.now() };
}
export async function reachAim(id: string, done: boolean) { const p = await who(); await aims.reachAim(query, p.id, idOf(id), done === true); fresh(); }
export async function removeAim(id: string) { const p = await who(); await aims.removeAim(query, p.id, idOf(id)); fresh(); }
export async function addStep(f: FormData) { const p = await who(); await aims.addStep(query, p.id, idOf(f.get("id")), text(f, "title")); fresh(); }
export async function tickStep(id: string, done: boolean) { const p = await who(); await aims.tickStep(query, p.id, idOf(id), done === true); fresh(); }
export async function removeStep(id: string) { const p = await who(); await aims.removeStep(query, p.id, idOf(id)); fresh(); }
