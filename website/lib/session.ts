import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { cache } from "react";
import { endLogin, personFor, SESSION_DAYS, startLogin } from "./auth.ts";
import { wakeBots } from "./bots.ts";
import { dayFor } from "./days.ts";
import { query } from "./db.ts";
import { DID, waiting } from "./friends.ts";
import { settle } from "./plan.ts";
import { tell } from "./push.ts";
import { stir } from "./quiet.ts";
import { siteUrl } from "./site.ts";

export const cookieOptions = () => ({ httpOnly: true, sameSite: "lax" as const, secure: siteUrl().startsWith("https:"), path: "/" });
let woke = 0;
async function bots() {
  if (Date.now() - woke < 60e3) return;
  woke = Date.now();
  const hits = await wakeBots(query);
  if (hits.length) after(() => Promise.all(hits.map(async (h) => { await stir(h.to); await tell(query, h.to, { title: `${h.name} ${DID[h.kind]} you`, body: `For ${h.why}. Go study!`, url: "/", tag: `hit-bot-${h.name}` }); })));
}
export const me = cache(async () => {
  const p = await personFor(query, (await cookies()).get("sid")?.value);
  if (p) await bots().catch((e) => console.error("bots:", e)); // nor may a bot
  const today = p && dayFor(p.time_zone);
  if (p && p.seen !== today) await query("update users set seen_on = $2 where id = $1", [p.id, today]).catch((e) => console.error("seen:", e));
  if (p) await settle(query, p.id, today!).catch((e) => console.error("plan:", e)); // a plan must never keep anyone out
  return p;
});
// Hits that haven't played yet and friend requests to answer, for the menu and the cartoon.
export const inbox = cache(async () => { const p = await me(); return p ? waiting(query, p.id) : { hits: 0, asks: 0 }; });
export async function letIn(userId: string) {
  const token = await startLogin(query, userId);
  if (!token) redirect("/sign-in?problem=banned");
  (await cookies()).set("sid", token, { ...cookieOptions(), maxAge: SESSION_DAYS * 86400 });
}
export async function letOut() {
  const jar = await cookies(), token = jar.get("sid")?.value;
  if (token) await endLogin(query, token);
  jar.delete("sid");
}
