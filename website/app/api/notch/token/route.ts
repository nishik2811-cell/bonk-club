import { query } from "@/lib/db";
import { redeemNotch } from "@/lib/notch";

export async function POST(req: Request) {
  const d = await req.json().catch(() => null);
  const key = typeof d?.code === "string" && typeof d?.secret === "string" && d.code.length < 100 && d.secret.length < 100 ? await redeemNotch(query, d.code, d.secret) : null;
  return key ? Response.json({ key }) : Response.json({ error: "expired" }, { status: 400 });
}
