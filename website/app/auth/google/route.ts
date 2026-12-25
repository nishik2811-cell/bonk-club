import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { newToken, signNote } from "@/lib/auth";
import { googleReady, googleUrl } from "@/lib/google";
import { cookieOptions } from "@/lib/session";
import { siteUrl } from "@/lib/site";

export async function POST(req: Request) {
  if (!googleReady()) return NextResponse.redirect(`${siteUrl()}/sign-in?problem=google`, 303);
  const f = await req.formData(), state = newToken();
  const note = signNote("google", { state, timeZone: String(f.get("timeZone") ?? "").slice(0, 60) }, 10);
  (await cookies()).set("google", note, { ...cookieOptions(), path: "/auth/google", maxAge: 600 });
  return NextResponse.redirect(googleUrl(state), 303);
}
