"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dayFor } from "@/lib/days";
import { query } from "@/lib/db";
import { removePerson as removeFor } from "@/lib/auth";
import * as goals from "@/lib/goals";
import { cleanSees } from "@/lib/sees";
import { me } from "@/lib/session";

export type GoalState = { error?: string; saved?: number } | undefined;

// Every action starts here: who is asking, and what day it is for them. Never taken from the form.
async function start() {
  const person = await me();
  if (!person) redirect("/sign-in");
  return { person, today: dayFor(person.time_zone) };
}
const text = (f: FormData, key: string) => { const v = f.get(key); return typeof v === "string" ? v : ""; };
const idOf = (s: string) => (/^\d{1,18}$/.test(s) ? s : "0");
const fresh = () => revalidatePath("/", "layout");
const TOO_LATE = "That day is closed now. Reload the page to see today.";

export async function saveGoal(_: GoalState, f: FormData): Promise<GoalState> {
  const { person, today } = await start();
  const g = goals.cleanGoal({ title: text(f, "title"), days: f.getAll("day").map(Number), timed: text(f, "kind") === "study", minutes: Number(text(f, "hours") || 0) * 60 + Number(text(f, "minutes") || 0), sees: cleanSees(f.get("sees")) });
  if (typeof g === "string") return { error: g };
  const id = text(f, "id");
  if (id) { if (!(await goals.changeGoal(query, person.id, today, idOf(id), g))) return { error: "That goal isn't there any more." }; }
  else if (!(await goals.addGoal(query, person.id, today, g))) return { error: `That's the limit of ${goals.MOST_GOALS} goals. Remove one first.` };
  fresh();
  return { saved: Date.now() };
}
export async function removeGoal(f: FormData) {
  const { person, today } = await start();
  await goals.removeGoal(query, person.id, today, idOf(text(f, "id")));
  fresh();
}
export async function keepGoal(f: FormData) {
  const { person, today } = await start();
  await goals.keepGoal(query, person.id, today, idOf(text(f, "id")));
  fresh();
}
export async function tick(id: string, day: string, done: boolean): Promise<string | undefined> {
  const { person, today } = await start();
  const ok = await goals.tick(query, person.id, today, String(day), idOf(String(id)), done === true);
  fresh();
  return ok ? undefined : TOO_LATE;
}
export async function addMinutes(_: GoalState, f: FormData): Promise<GoalState> {
  const { person, today } = await start();
  const minutes = Number(text(f, "minutes"));
  if (!Number.isInteger(minutes) || minutes < 1) return { error: "Type how many minutes." };
  if (!(await goals.addMinutes(query, person.id, today, text(f, "day"), idOf(text(f, "id")), minutes))) return { error: "That's more than fits in one day, or the day is closed now." };
  fresh();
  return { saved: Date.now() };
}
export async function undoMinutes(f: FormData) {
  const { person, today } = await start();
  await goals.undoMinutes(query, person.id, today, text(f, "day"), idOf(text(f, "id")));
  fresh();
}
export async function removePerson(f: FormData) {
  const { person } = await start();
  await removeFor(query, person.id, idOf(text(f, "id")));
  fresh();
}
