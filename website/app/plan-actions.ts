"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { GoalState } from "./goal-actions";
import { dayFor } from "@/lib/days";
import { query } from "@/lib/db";
import { cleanLectures } from "@/lib/lectures";
import * as plan from "@/lib/plan";
import * as ai from "@/lib/planner";
import { finishTalk, startTalk } from "@/lib/plan-chat";
import { cleanSees } from "@/lib/sees";
import { me } from "@/lib/session";

async function who() { const p = await me(); if (!p) redirect("/sign-in"); return { id: p.id, today: dayFor(p.time_zone) }; }
const text = (f: FormData, key: string) => { const v = f.get(key); return typeof v === "string" ? v : ""; };
const idOf = (s: unknown) => (typeof s === "string" && /^\d{1,18}$/.test(s) ? s : "0");
const fresh = () => revalidatePath("/", "layout");

export async function makePlan(_: GoalState, f: FormData): Promise<GoalState> {
  const p = await who();
  if (!ai.aiReady()) return { error: "The planner isn't switched on yet." };
  const span = Number(text(f, "long")) * ({ days: 1, weeks: 7, months: 30 }[text(f, "unit")] ?? 7);
  const d = plan.cleanPlan({ goal: text(f, "goal"), level: text(f, "level"), span, days: span < 7 ? [0, 1, 2, 3, 4, 5, 6] : f.getAll("day").map(Number), minutes: Number(text(f, "hours") || 0) * 60 + Number(text(f, "minutes") || 0) }, p.today);
  if (typeof d === "string") return { error: d };
  d.lectures = cleanLectures(text(f, "lectures"));
  const made = await ai.askForPlan(query, p.id, d, p.today);
  if (typeof made === "string") return { error: made };
  after(() => ai.draftPlan(query, made.id, d, p.today)); // the answer goes out now, and the page checks back
  fresh();
  redirect(`/planner?plan=${made.id}`);
}
export async function usePlan(_: GoalState, f: FormData): Promise<GoalState> {
  const p = await who(), ok = await plan.usePlan(query, p.id, p.today, cleanSees(f.get("sees")));
  fresh();
  return ok ? { saved: Date.now() } : { error: "That didn't work. You may be at the limit of 5 plans or 20 goals: remove one and try again." };
}
export async function talk(_: GoalState, f: FormData): Promise<GoalState> {
  const p = await who();
  if (!ai.aiReady()) return { error: "The planner isn't switched on yet." };
  const r = await startTalk(query, p.id, p.today, text(f, "text"), cleanLectures(text(f, "lectures")), idOf(text(f, "plan")));
  if (typeof r === "string") return { error: r };
  after(() => finishTalk(query, p.id, p.today, r.plan));
  fresh();
  return { saved: Date.now() };
}
export async function dropDraft() { const p = await who(); await plan.dropDraft(query, p.id); fresh(); redirect("/planner"); }
export async function stopPlan(id: string) { const p = await who(); await plan.stopPlan(query, p.id, p.today, idOf(id)); fresh(); redirect("/planner"); }
export async function tickTopic(id: string, n: number | number[], done: boolean) { const p = await who(); await plan.tickTopic(query, p.id, p.today, idOf(id), [n].flat().filter((x) => Number.isInteger(x) && x > 0 && x < 1000), done === true); fresh(); }
export async function dropTopic(id: string, n: number) { const p = await who(), ok = await plan.dropTopic(query, p.id, p.today, idOf(id), Number.isInteger(n) ? n : 0); fresh(); return ok; }
export async function giveRoom(plan_: string, how: "time" | "date" | "topics") {
  const p = await who(), id = idOf(plan_);
  if (how === "topics") { if (ai.aiReady() && (await ai.startTrim(query, p.id, p.today, id))) after(() => ai.trimPlan(query, p.id, p.today, id)); }
  else if (how === "time" || how === "date") await plan.giveRoom(query, p.id, p.today, how, id);
  fresh();
}
