import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { goodAsk, offerNotch } from "@/lib/notch";
import { me } from "@/lib/session";
import { siteUrl } from "@/lib/site";

// Only ever sends the code to this same computer, and only when Allow was pressed on this site.
export async function POST(req: Request) {
  const from = req.headers.get("sec-fetch-site"), f = await req.formData(), port = f.get("port"), challenge = f.get("challenge"), person = await me();
  if (!person || (from && from !== "same-origin") || !goodAsk(port, challenge)) return NextResponse.redirect(`${siteUrl()}/connect`, 303);
  return NextResponse.redirect(`http://127.0.0.1:${port}/?code=${await offerNotch(query, person.id, String(challenge))}`, 303);
}
