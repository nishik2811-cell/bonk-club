import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { newToken, signNote } from "@/lib/auth";
import { classroomUrl, driveUrl } from "@/lib/classroom";
import { googleReady } from "@/lib/google";
import { cookieOptions, me } from "@/lib/session";
import { siteUrl } from "@/lib/site";

export async function POST(req: Request) {
  const person = await me();
  if (!person) return NextResponse.redirect(`${siteUrl()}/sign-in`, 303);
  if (!googleReady()) return NextResponse.redirect(`${siteUrl()}/today`, 303);
  const state = newToken(), f = await req.formData().catch(() => null), page = String(f?.get("back") ?? ""), back = /^\/planner(\?(plan|aim)=\d{1,18})?$/.test(page) ? page : undefined; // "back": they're after files from their Drive, for the plan on that page
  (await cookies()).set("classroom", signNote("classroom", { state, id: person.id, to: f?.get("to") === "planner" ? "planner" : "today", back }, 10), { ...cookieOptions(), path: "/auth/classroom", maxAge: 600 });
  return NextResponse.redirect(back ? driveUrl(state) : classroomUrl(state), 303);
}
