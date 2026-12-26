"use server";
import { revalidatePath } from "next/cache";
import { ban, cleanPlans, plansFor, plansForAll, unban } from "@/lib/admin";
import { query } from "@/lib/db";
import { me } from "@/lib/session";

const text = (f: FormData, key: string) => { const v = f.get(key); return typeof v === "string" ? v : ""; };
const idOf = (f: FormData) => (/^\d{1,18}$/.test(text(f, "id")) ? text(f, "id") : "0");
// Each of these checks again, in the database, that it's really the admin asking.
export async function setBan(f: FormData) {
  const p = await me(); if (!p?.admin) return;
  await (text(f, "on") ? ban : unban)(query, p.id, idOf(f));
  revalidatePath("/", "layout");
}
export async function setPlans(f: FormData) {
  const p = await me(), n = cleanPlans(text(f, "plans")); if (!p?.admin || n === undefined) return;
  await (f.has("id") ? plansFor(query, p.id, idOf(f), n) : plansForAll(query, p.id, n));
  revalidatePath("/", "layout");
}
