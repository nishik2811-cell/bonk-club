import { query } from "@/lib/db";
import { here } from "@/lib/quiet";
import { me } from "@/lib/session";
import { timerKey, timerNow } from "@/lib/timer";

// A small, cheap "has anything changed?" for the open page, so a button pressed in the notch shows up here quickly.
export async function GET(req: Request) {
  const p = await me();
  if (p && new URL(req.url).searchParams.has("here")) await here(p.id);
  return p ? Response.json({ key: timerKey((await timerNow(query, p.id)).timer) }) : Response.json({}, { status: 401 });
}
