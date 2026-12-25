import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { readNote } from "@/lib/auth";
import { connect } from "@/lib/classroom";
import { query } from "@/lib/db";
import { cookieOptions, me } from "@/lib/session";
import { siteUrl } from "@/lib/site";

export async function GET(req: Request) {
  const go = (said: string) => NextResponse.redirect(`${siteUrl()}/today${said === "connected" ? "" : `?classroom=${said}`}`, 303);
  const jar = await cookies(), url = new URL(req.url), person = await me();
  const note = readNote<{ state: string; id: string }>("classroom", jar.get("classroom")?.value), code = url.searchParams.get("code");
  jar.set("classroom", "", { ...cookieOptions(), path: "/auth/classroom", maxAge: 0 });
  // The answer has to belong to this browser and to whoever is signed in now.
  if (!person || !note || !code || note.id !== person.id || note.state !== url.searchParams.get("state")) return go("stopped");
  try { return go(await connect(query, person.id, code)); } catch (e) { console.error("[classroom]", (e as Error).message); return go("stopped"); }
}
