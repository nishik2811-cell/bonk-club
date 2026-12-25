import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { endLogin, personFor, SESSION_DAYS, startLogin } from "./auth.ts";
import { dayFor } from "./days.ts";
import { query } from "./db.ts";
import { waiting } from "./friends.ts";
import { settle } from "./plan.ts";
import { siteUrl } from "./site.ts";

export const cookieOptions = () => ({ httpOnly: true, sameSite: "lax" as const, secure: siteUrl().startsWith("https:"), path: "/" });
export const me = cache(async () => {
  const p = await personFor(query, (await cookies()).get("sid")?.value);
  if (p) await settle(query, p.id, dayFor(p.time_zone)).catch((e) => console.error("plan:", e)); // a plan must never keep anyone out
  return p;
});
// Hits that haven't played yet and friend requests to answer, for the menu and the cartoon.
export const inbox = cache(async () => { const p = await me(); return p ? waiting(query, p.id) : { hits: 0, asks: 0 }; });
export async function letIn(userId: string) {
  (await cookies()).set("sid", await startLogin(query, userId), { ...cookieOptions(), maxAge: SESSION_DAYS * 86400 });
}
export async function letOut() {
  const jar = await cookies(), token = jar.get("sid")?.value;
  if (token) await endLogin(query, token);
  jar.delete("sid");
}
