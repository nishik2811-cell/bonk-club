"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dayFor } from "@/lib/days";
import { query } from "@/lib/db";
import { dropNotch } from "@/lib/notch";
import { stir } from "@/lib/quiet";
import { me } from "@/lib/session";
import * as timer from "@/lib/timer";

export type StudyState = { error?: string; saved?: number } | undefined;
async function who() { const p = await me(); if (!p) redirect("/sign-in"); return p; }
const text = (f: FormData, key: string) => { const v = f.get(key); return typeof v === "string" ? v : ""; };
const fresh = () => revalidatePath("/", "layout");

export async function startRound(_: StudyState, f: FormData): Promise<StudyState> {
  const p = await who(), goal = text(f, "goal");
  const ok = /^\d{1,18}$/.test(goal) && (await timer.startRound(query, p.id, dayFor(p.time_zone), goal, text(f, "subject")));
  await stir(p.id);
  fresh();
  return ok ? { saved: Date.now() } : { error: "A round is already going, or that goal isn't there any more." };
}
// The buttons beside the clock, on every page.
export async function control(what: "pause" | "resume" | "end" | "stop" | "next") {
  const p = await who();
  if (what === "pause") await timer.pauseRound(query, p.id);
  else if (what === "resume") await timer.resumeRound(query, p.id);
  else if (what === "end") await timer.endRound(query, p.id);
  else if (what === "stop") await timer.stopRounds(query, p.id);
  else if (what === "next") await timer.nextRound(query, p.id, dayFor(p.time_zone));
  await stir(p.id);
  fresh();
}
export async function disconnectNotch() { const p = await who(); await dropNotch(query, p.id); await stir(p.id); fresh(); }
export async function saveLengths(_: StudyState, f: FormData): Promise<StudyState> {
  const p = await who();
  const ok = await timer.setLengths(query, p.id, { focus: Number(text(f, "focus")), rest: Number(text(f, "rest")), long: Number(text(f, "long")) });
  await stir(p.id);
  fresh();
  return ok ? { saved: Date.now() } : { error: "Use whole minutes: up to 120 to study, 60 for a break and 90 for the long one." };
}
