// A notch asks all day long, and nearly always the answer is "nothing's running". That answer is kept in Vercel's cache,
// so the database can go to sleep. On the free plan, one that never sleeps runs out before the month does.
// Nothing here may break the timer: if the cache fails, the database is asked as usual.
import { getCache } from "@vercel/functions";
import { sha256 } from "./auth.ts";

const cache = () => (process.env.VERCEL ? getCache({ namespace: "quiet" }) : null); // elsewhere there's no shared one
const KEEP = 3600; // so a notch that was disconnected finds out within the hour. Until then it only hears "nothing's running"
const tag = (userId: string) => `quiet-${userId}`;
const calm = (e: unknown) => { console.error("[quiet]", (e as Error).message); return null; };

type Quiet = { focus: number; before: string | null; id?: string };
export const quiet = async (key: string) => (await cache()?.get(sha256(key)).catch(calm)) as Quiet | null | undefined;

// Something may have started while we were looking, so look back once more after saving.
export async function saveQuiet(key: string, userId: string, answer: Quiet, asked: number) {
  const c = cache();
  if (!c) return;
  try {
    await c.set(sha256(key), { ...answer, id: userId }, { ttl: KEEP, tags: [tag(userId)], name: "quiet" }); // the name is shown in Vercel, so never the key
    if (Number(await c.get(`stirred-${userId}`)) >= asked) await c.delete(sha256(key));
  } catch (e) { calm(e); }
}
// While someone has the site open, their notch looks every few seconds, because that's when they press things. Otherwise it takes its time.
export async function here(userId: string) { await cache()?.set(`here-${userId}`, true, { ttl: 45, name: "here" }).catch(calm); }
export const isHere = async (userId?: string) => Boolean(userId && (await cache()?.get(`here-${userId}`).catch(calm)));
// Call it after anything a waiting notch should hear about: a round starts, a hit lands, lengths change, it's disconnected.
export async function stir(userId: string) {
  const c = cache();
  if (!c) return;
  try { await c.set(`stirred-${userId}`, Date.now(), { ttl: 60, name: "stirred" }); await c.expireTag(tag(userId)); } catch (e) { calm(e); }
}
