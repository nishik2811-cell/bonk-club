import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { readNote } from "@/lib/auth";
import { connect, driveKey, seal } from "@/lib/classroom";
import { query } from "@/lib/db";
import { cookieOptions, me } from "@/lib/session";
import { siteUrl } from "@/lib/site";

export async function GET(req: Request) {
  const jar = await cookies(), url = new URL(req.url), person = await me();
  const note = readNote<{ state: string; id: string; to?: string; back?: string }>("classroom", jar.get("classroom")?.value), code = url.searchParams.get("code");
  const go = (said: string) => NextResponse.redirect(note?.back ? siteUrl() + note.back : said === "connected" ? `${siteUrl()}/${note?.to === "planner" ? "planner" : "today"}` : `${siteUrl()}/today?classroom=${said}`, 303);
  jar.set("classroom", "", { ...cookieOptions(), path: "/auth/classroom", maxAge: 0 });
  // The answer has to belong to this browser and to whoever is signed in now.
  if (!person || !note || !code || note.id !== person.id || note.state !== url.searchParams.get("state")) return go("stopped");
  if (note.back) {
    const key = await driveKey(code).catch((e) => { console.error("[drive]", e.message); return null; });
    if (key) jar.set("drive", seal(JSON.stringify({ ...key, id: person.id })), { ...cookieOptions(), path: "/planner", maxAge: 300 }); // the page takes it from there, once
    return go("");
  }
  try { return go(await connect(query, person.id, code)); } catch (e) { console.error("[classroom]", (e as Error).message); return go("stopped"); }
}
