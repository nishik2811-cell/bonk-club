import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { googleSignIn, readNote } from "@/lib/auth";
import { query } from "@/lib/db";
import { googleProfile } from "@/lib/google";
import { cookieOptions, letIn } from "@/lib/session";
import { siteUrl } from "@/lib/site";

export async function GET(req: Request) {
  const go = (path: string) => NextResponse.redirect(siteUrl() + path, 303);
  const jar = await cookies(), url = new URL(req.url);
  const note = readNote<{ state: string; invited: boolean; timeZone: string }>("google", jar.get("google")?.value);
  jar.set("google", "", { ...cookieOptions(), path: "/auth/google", maxAge: 0 });
  if (url.searchParams.get("error")) return go("/sign-in?problem=cancelled");
  const code = url.searchParams.get("code");
  // The state ties Google's answer to the browser that asked for it.
  if (!note || !code || note.state !== url.searchParams.get("state")) return go("/sign-in?problem=google");
  let who;
  try { who = await googleProfile(code); } catch (e) { console.error("[google]", (e as Error).message); return go("/sign-in?problem=google"); }
  if (!who) return go("/sign-in?problem=unverified");
  const r = await googleSignIn(query, who, note);
  if ("error" in r) return go(`/sign-in?problem=${r.error}`);
  await letIn(r.id);
  return go("/");
}
