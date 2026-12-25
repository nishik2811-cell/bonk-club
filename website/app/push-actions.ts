"use server";
import { cookies } from "next/headers";
import { after } from "next/server";
import { query } from "@/lib/db";
import { addDevice, cleanDevice, dropDevice, hasDevice, tell } from "@/lib/push";
import { me } from "@/lib/session";
import { APP } from "@/lib/site";

// Notifications belong to this sign-in on this device, so signing out ends them.
const here = async () => { const p = await me(), token = (await cookies()).get("sid")?.value; return p && token ? { p, token } : null; };

export async function pushIsOn(endpoint: string) { const h = await here(); return Boolean(h && typeof endpoint === "string" && (await hasDevice(query, h.token, endpoint))); }
export async function pushOff(endpoint: string) { const h = await here(); if (h && typeof endpoint === "string") await dropDevice(query, h.token, endpoint); }
export async function pushOn(device: unknown) {
  const h = await here(), d = cleanDevice(device);
  if (!h || !d) return false;
  await addDevice(query, h.token, d);
  after(() => tell(query, h.p.id, { title: "Notifications are on", body: `${APP} will tell you about hits and friend requests.`, url: "/profile", tag: "on" }));
  return true;
}
