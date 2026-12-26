"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import * as classroom from "@/lib/classroom";
import { query } from "@/lib/db";
import { cookieOptions, me } from "@/lib/session";

async function who() { const p = await me(); if (!p) redirect("/sign-in"); return p; }
export async function checkClassroom() {
  const p = await who(), link = await classroom.linkOf(query, p.id);
  if (link && !(link.checked && Date.now() - link.checked < 20e3)) await classroom.sync(query, p.id); // not on every tap
  revalidatePath("/", "layout");
}
export async function hideWork(id: string) { await classroom.hideWork(query, (await who()).id, String(id).slice(0, 200)); revalidatePath("/", "layout"); }
export async function showWork() { await classroom.showWork(query, (await who()).id); revalidatePath("/", "layout"); }
export async function postedLectures() { return classroom.posted(query, (await who()).id); }
// The key Google just gave for their Drive, handed to their browser once.
export async function takeDriveKey() {
  const p = await who(), jar = await cookies(), sealed = jar.get("drive")?.value;
  if (!sealed) return null;
  jar.set("drive", "", { ...cookieOptions(), path: "/planner", maxAge: 0 });
  try { const { id, value, until } = JSON.parse(classroom.unseal(sealed)); return id === p.id ? { value: String(value), until: Number(until) } : null; } catch { return null; }
}
export async function disconnectClassroom() { await classroom.disconnect(query, (await who()).id); revalidatePath("/", "layout"); }
