"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { query } from "@/lib/db";
import { me } from "@/lib/session";
import * as t from "@/lib/timetable";

async function who() { const p = await me(); if (!p) redirect("/sign-in"); return p.id; }

export async function saveTimetable(classes: t.Class[]) {
  await t.saveTimetable(query, await who(), t.cleanClasses(classes));
  revalidatePath("/", "layout");
}
// Nothing is saved here: the page shows the change, and saves it the way it saves one made by hand.
export async function tellTimetable(text: string, classes: t.Class[], before: t.Line[]) {
  const id = await who();
  if (!t.canRead()) return "The chat isn't switched on yet.";
  return t.talk(query, id, String(text), t.cleanClasses(classes), (Array.isArray(before) ? before : []).slice(-6).map((l) => ({ mine: l?.mine === true, text: String(l?.text ?? "") })));
}
export async function readPhoto(f: FormData): Promise<t.Class[] | string> {
  const id = await who(), photo = f.get("photo"), batch = f.get("batch");
  if (!t.canRead()) return "Reading photos isn't switched on yet.";
  if (!(photo instanceof File) || photo.size > t.MOST_PHOTO) return "That picture didn't work. Try another one.";
  return t.readPhoto(query, id, new Uint8Array(await photo.arrayBuffer()), typeof batch === "string" ? batch : "");
}
