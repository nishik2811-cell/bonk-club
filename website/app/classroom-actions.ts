"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as classroom from "@/lib/classroom";
import { query } from "@/lib/db";
import { me } from "@/lib/session";

async function who() { const p = await me(); if (!p) redirect("/sign-in"); return p; }
export async function checkClassroom() {
  const p = await who(), link = await classroom.linkOf(query, p.id);
  if (link && !(link.checked && Date.now() - link.checked < 20e3)) await classroom.sync(query, p.id); // not on every tap
  revalidatePath("/", "layout");
}
export async function hideWork(id: string) { await classroom.hideWork(query, (await who()).id, String(id).slice(0, 200)); revalidatePath("/", "layout"); }
export async function showWork() { await classroom.showWork(query, (await who()).id); revalidatePath("/", "layout"); }
export async function postedLectures() { return classroom.posted(query, (await who()).id); }
export async function disconnectClassroom() { await classroom.disconnect(query, (await who()).id); revalidatePath("/", "layout"); }
