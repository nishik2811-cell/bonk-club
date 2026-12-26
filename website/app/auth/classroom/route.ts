import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { newToken, signNote } from "@/lib/auth";
import { classroomUrl } from "@/lib/classroom";
import { googleReady } from "@/lib/google";
import { cookieOptions, me } from "@/lib/session";
import { siteUrl } from "@/lib/site";

export async function POST(req: Request) {
  const person = await me();
  if (!person) return NextResponse.redirect(`${siteUrl()}/sign-in`, 303);
  if (!googleReady()) return NextResponse.redirect(`${siteUrl()}/today`, 303);
  const state = newToken();
  (await cookies()).set("classroom", signNote("classroom", { state, id: person.id, to: (await req.formData().catch(() => null))?.get("to") === "planner" ? "planner" : "today" }, 10), { ...cookieOptions(), path: "/auth/classroom", maxAge: 600 });
  return NextResponse.redirect(classroomUrl(state), 303);
}
