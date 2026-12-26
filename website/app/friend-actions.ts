"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { setUsername } from "@/lib/auth";
import { aimsOf } from "@/lib/aims";
import { query } from "@/lib/db";
import * as friends from "@/lib/friends";
import * as pictures from "@/lib/picture";
import * as profile from "@/lib/profile";
import { tell } from "@/lib/push";
import { cleanSees } from "@/lib/sees";
import { stir } from "@/lib/quiet";
import { me } from "@/lib/session";

async function who() { const p = await me(); if (!p) redirect("/sign-in"); return p; }
const idOf = (s: unknown) => (typeof s === "string" && /^\d{1,18}$/.test(s) ? s : "0");
const fresh = () => revalidatePath("/", "layout");

export async function find(typed: string) { return friends.search(query, (await who()).id, String(typed)); }
export async function answer(id: string, what: "ask" | "accept" | "decline" | "unfriend" | "takeBack") {
  const p = await who(), them = idOf(id);
  if (what === "ask") {
    if (await friends.ask(query, p.id, them)) after(() => tell(query, them, { title: `${p.name} wants to be friends`, body: "Tap to answer.", url: "/friends", tag: `ask-${p.id}` }));
  } else if (what === "accept" || what === "decline" || what === "unfriend" || what === "takeBack") await friends[what](query, p.id, them);
  fresh();
}
export async function hit(id: string, kind: friends.Hit) {
  const p = await who();
  const why = friends.HITS.includes(kind) ? await friends.hit(query, p.id, p.time_zone, idOf(id), kind) : "gone";
  if (!why) {
    await stir(idOf(id));
    after(() => tell(query, idOf(id), { title: `${p.name} ${friends.DID[kind]}`, body: "Go study!", url: "/", tag: `hit-${p.id}` }));
  }
  fresh();
  return why;
}
export async function takeHits() { return friends.takeHits(query, (await who()).id); }

export type ShareState = { error?: string; saved?: number } | undefined;
export async function share(_: ShareState, f: FormData): Promise<ShareState> {
  const p = await who(), now = await profile.facts(query, p.id, p.time_zone);
  const offer = profile.offers(now, (await profile.badgesOf(query, p.id)).map((b) => b.badge), (await aimsOf(query, p.id, p.id)).filter((a) => a.fresh)).find((o) => o.kind === f.get("kind"));
  if (!offer) return { error: "Pick something to share." };
  if (!(await profile.share(query, p.id, offer, String(f.get("caption") ?? "")))) return { error: `That's the limit of ${profile.MOST_STORIES} a day.` };
  fresh();
  return { saved: Date.now() };
}
export async function unshare(id: string) { const p = await who(); await profile.unshare(query, p.id, idOf(id)); fresh(); }
export async function sawStory(id: string) { await profile.sawStory(query, (await who()).id, idOf(id)); } // no refresh: the ring changes once the viewer is closed
export async function saveSees(_: ShareState, f: FormData): Promise<ShareState> {
  await query("update users set sees = $2 where id = $1", [(await who()).id, cleanSees(f.get("sees"))]);
  fresh();
  return { saved: Date.now() };
}
export async function saveUsername(_: ShareState, f: FormData): Promise<ShareState> {
  const p = await who(), error = await setUsername(query, p.id, String(f.get("username") ?? ""));
  if (error) return { error };
  fresh();
  return { saved: Date.now() };
}
// Gives back what went wrong, or nothing.
export async function savePicture(f: FormData): Promise<string | undefined> {
  const p = await who(), file = f.get("picture");
  if (!(file instanceof File) || file.size > pictures.MOST_BYTES || !(await pictures.savePicture(query, p.id, new Uint8Array(await file.arrayBuffer())))) return "That picture didn't work. Try another one.";
  fresh();
}
export async function removePicture() { await pictures.removePicture(query, (await who()).id); fresh(); }
