import { personFor } from "@/lib/auth";
import { dayFor } from "@/lib/days";
import { query } from "@/lib/db";
import { tellHits } from "@/lib/friends";
import * as timer from "@/lib/timer";

// What the notch may do, with its own key and never with the site's cookie.
export async function POST(req: Request) {
  const p = await personFor(query, req.headers.get("authorization")?.replace(/^Bearer /, ""), "notch");
  if (!p) return Response.json({ error: "not connected" }, { status: 401 });
  const what = (await req.json().catch(() => null))?.do;
  if (what === "pause") await timer.pauseRound(query, p.id);
  else if (what === "resume") await timer.resumeRound(query, p.id);
  else if (what === "end") await timer.endRound(query, p.id);
  else if (what === "stop") await timer.stopRounds(query, p.id);
  else if (what === "next") await timer.nextRound(query, p.id, dayFor(p.time_zone));
  else if (what !== "look") return Response.json({ error: "unknown" }, { status: 400 });
  const { timer: t, now, lengths } = await timer.timerNow(query, p.id);
  const hits = t?.state === "studying" ? [] : await tellHits(query, p.id); // never in the middle of a round
  return Response.json({ now, hits, focus: lengths.focus, timer: t && { state: t.state, subject: t.subject, round: t.round, endsAt: t.endsAt } });
}
