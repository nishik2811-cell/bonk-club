"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { GoalState } from "./goal-actions";
import { dayFor } from "@/lib/days";
import { query } from "@/lib/db";
import * as plan from "@/lib/plan";
import * as ai from "@/lib/planner";
import { cleanSees } from "@/lib/sees";
import { me } from "@/lib/session";

async function who() { const p = await me(); if (!p) redirect("/sign-in"); return { id: p.id, today: dayFor(p.time_zone) }; }
const text = (f: FormData, key: string) => { const v = f.get(key); return typeof v === "string" ? v : ""; };
const fresh = () => revalidatePath("/", "layout");

export async function makePlan(_: GoalState, f: FormData): Promise<GoalState> {
  const p = await who();
  if (!ai.aiReady()) return { error: "The planner isn't switched on yet." };
  const d = plan.cleanPlan({ goal: text(f, "goal"), level: text(f, "level"), weeks: Number(text(f, "weeks")), days: f.getAll("day").map(Number), minutes: Number(text(f, "hours") || 0) * 60 + Number(text(f, "minutes") || 0) });
  if (typeof d === "string") return { error: d };
  const made = await ai.askForPlan(query, p.id, d);
  if (typeof made === "string") return { error: made };
  after(() => ai.draftPlan(query, made.id, d)); // the answer goes out now, and the page checks back
  fresh();
  return { saved: Date.now() };
}
export async function usePlan(_: GoalState, f: FormData): Promise<GoalState> {
  const p = await who(), ok = await plan.usePlan(query, p.id, p.today, cleanSees(f.get("sees")));
  fresh();
  return ok ? { saved: Date.now() } : { error: "That didn't work. You may be at the limit of 20 goals: remove one and try again." };
}
export async function dropDraft() { const p = await who(); await plan.dropDraft(query, p.id); fresh(); }
export async function stopPlan() { const p = await who(); await plan.stopPlan(query, p.id, p.today); fresh(); }
export async function giveRoom(how: "time" | "date" | "topics") {
  const p = await who();
  if (how === "topics") { if (ai.aiReady() && (await ai.startTrim(query, p.id, p.today))) after(() => ai.trimPlan(query, p.id, p.today)); }
  else if (how === "time" || how === "date") await plan.giveRoom(query, p.id, p.today, how);
  fresh();
}
