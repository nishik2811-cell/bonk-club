"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as bots from "@/lib/bots";
import { query } from "@/lib/db";
import * as groups from "@/lib/groups";
import { MOST_BYTES } from "@/lib/picture";
import { me } from "@/lib/session";

async function who() { const p = await me(); if (!p) redirect("/sign-in"); return p; }
const idOf = (s: unknown) => (typeof s === "string" && /^\d{1,18}$/.test(s) ? s : "0");
const friendsIn = (f: FormData) => f.getAll("friend").slice(0, 200).map(idOf);
const fresh = () => revalidatePath("/", "layout");

export type GroupState = { error?: string; saved?: number } | undefined;
export async function makeGroup(_: GroupState, f: FormData): Promise<GroupState> {
  const p = await who(), name = groups.cleanName(String(f.get("name") ?? "")), friends = friendsIn(f);
  if (!name) return { error: "Give the group a name." };
  if (!friends.length) return { error: "Pick at least one friend." };
  if (friends.length >= groups.MOST_PEOPLE) return { error: `A group holds ${groups.MOST_PEOPLE} people, with you in it.` };
  const id = await groups.makeGroup(query, p.id, name, friends);
  if (!id) return { error: `That's the limit of ${groups.MOST_GROUPS} groups.` };
  fresh();
  redirect(`/friends?group=${id}`);
}
export async function startCrew() {
  const id = await bots.startCrew(query, (await who()).id);
  fresh();
  redirect(id ? `/friends?group=${id}` : "/friends");
}
export async function askIn(_: GroupState, f: FormData): Promise<GroupState> {
  const p = await who(), friends = friendsIn(f);
  if (!friends.length) return { error: "Pick at least one friend." };
  await groups.askIn(query, p.id, idOf(f.get("id")), friends);
  fresh();
  return { saved: Date.now() };
}
export async function joinGroup(id: string) {
  const joined = await groups.join(query, (await who()).id, idOf(id));
  fresh();
  if (joined) redirect(`/friends?group=${id}`);
}
export async function leaveGroup(id: string) { await groups.leave(query, (await who()).id, idOf(id)); fresh(); redirect("/friends"); }
export async function removeGroup(id: string) { await groups.removeGroup(query, (await who()).id, idOf(id)); fresh(); redirect("/friends"); }
export async function setAdmin(id: string, them: string, on: boolean) { await groups.setAdmin(query, (await who()).id, idOf(id), idOf(them), on === true); fresh(); }
export async function saveGroup(_: GroupState, f: FormData): Promise<GroupState> {
  const p = await who(), name = groups.cleanName(String(f.get("name") ?? ""));
  if (!name) return { error: "Give the group a name." };
  if (!(await groups.saveGroup(query, p.id, idOf(f.get("id")), name, f.get("adds") === "all" ? "all" : "admins"))) return { error: "Only an admin can change this." };
  fresh();
  return { saved: Date.now() };
}
export async function saveIcon(id: string, f: FormData | null): Promise<string | undefined> {
  const p = await who(), file = f?.get("picture");
  if (f && (!(file instanceof File) || file.size > MOST_BYTES)) return "That picture didn't work. Try another one.";
  if (!(await groups.saveIcon(query, p.id, idOf(id), file instanceof File ? new Uint8Array(await file.arrayBuffer()) : null))) return "That picture didn't work. Try another one.";
  fresh();
}
export async function takeOut(id: string, them: string) { await groups.takeOut(query, (await who()).id, idOf(id), idOf(them)); fresh(); }
