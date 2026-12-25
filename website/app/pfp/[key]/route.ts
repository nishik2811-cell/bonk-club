import { cookies } from "next/headers";
import { personFor } from "@/lib/auth";
import { query } from "@/lib/db";
import { pictureBy } from "@/lib/picture";

// Only for people who are signed in, like the names next to them.
export async function GET(_: Request, { params }: { params: Promise<{ key: string }> }) {
  const p = await personFor(query, (await cookies()).get("sid")?.value), image = p && (await pictureBy(query, (await params).key));
  if (!image) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(image), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=31536000, immutable" } });
}
