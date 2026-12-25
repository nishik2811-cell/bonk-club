import assert from "node:assert/strict";
import { createECDH, randomBytes } from "node:crypto";
import { before, test } from "node:test";
import { generateRequestDetails } from "web-push";
import { endLogin, startLogin } from "../lib/auth.ts";
import { localDb, type Query } from "../lib/db.ts";
import * as f from "../lib/friends.ts";
import * as g from "../lib/goals.ts";
import * as p from "../lib/push.ts";
import { startRound } from "../lib/timer.ts";

let q: Query, n = 0;
before(async () => { q = await localDb(); process.env.AUTH_SECRET = "x".repeat(40); });
const person = async () => String((await q("insert into users (name, email, email_verified_at) values ('T', $1, now()) returning id", [`p${++n}@example.com`]))[0].id);
const keys = () => { const e = createECDH("prime256v1"); return { p256dh: e.generateKeys("base64url"), auth: randomBytes(16).toString("base64url") }; };
const device = (at = `https://fcm.googleapis.com/fcm/send/${++n}`) => p.cleanDevice({ endpoint: at, keys: keys() });
const news = { title: "Ravi bonked you", body: "Go study!", url: "/", tag: "hit-1" };

test("the site's key pair stays the same, and really signs a notification", () => {
  assert.deepEqual(p.pushKey(), p.pushKey());
  const r = generateRequestDetails({ endpoint: "https://fcm.googleapis.com/x", keys: keys() }, "hi", { vapidDetails: { subject: "https://example.com", ...p.pushKey() } });
  assert.match(String(r.headers.Authorization), /^vapid t=/);
});
test("only real push services are ever contacted", () => {
  for (const at of ["https://web.push.apple.com/a", "https://updates.push.services.mozilla.com/a", "https://wns2-sg2p.notify.windows.com/a", "https://fcm.googleapis.com/a"]) assert.ok(device(at), at);
  for (const at of ["http://fcm.googleapis.com/a", "https://localhost/a", "https://169.254.169.254/a", "https://evil.com/fcm.googleapis.com", "https://fcm.googleapis.com.evil.com/a", "https://evilpush.apple.com/a", "https://fcm.googleapis.com:8443/a", "https://a@fcm.googleapis.com/a", "nope", ""]) assert.equal(device(at), null, at);
  assert.equal(p.cleanDevice(null), null); assert.equal(p.cleanDevice({ endpoint: "https://fcm.googleapis.com/a", keys: { p256dh: "B", auth: "x" } }), null);
});
test("it reaches every device of that person only, and signing out ends it there", async () => {
  const u = await person(), v = await person(), phone = await startLogin(q, u), laptop = await startLogin(q, u), other = await startLogin(q, v), a = device()!, b = device()!, c = device()!, got: string[] = [];
  await p.addDevice(q, phone, a); await p.addDevice(q, laptop, b); await p.addDevice(q, other, c);
  const by = async (d: p.Device) => { got.push(d.endpoint); };
  assert.equal(await p.tell(q, u, news, by), 2); assert.deepEqual(got.sort(), [a.endpoint, b.endpoint].sort());
  assert.equal(await p.hasDevice(q, phone, a.endpoint), true); assert.equal(await p.hasDevice(q, other, a.endpoint), false);
  await p.dropDevice(q, other, a.endpoint); assert.equal(await p.hasDevice(q, phone, a.endpoint), true, "nobody can turn off someone else's");
  await endLogin(q, phone); assert.equal(await p.tell(q, u, news, by), 1);
  await p.addDevice(q, other, b); assert.equal(await p.tell(q, u, news, by), 0, "the same browser with someone else signed in is theirs now");
});
test("a device that's gone is forgotten, and a passing problem isn't", async () => {
  const says = console.error; console.error = () => {};
  const u = await person(), t = await startLogin(q, u), a = device()!, b = device()!;
  await p.addDevice(q, t, a); await p.addDevice(q, t, b);
  await p.tell(q, u, news, async (d) => { throw Object.assign(new Error("no"), { statusCode: d.endpoint === a.endpoint ? 410 : 500 }); });
  assert.equal(await p.hasDevice(q, t, a.endpoint), false); assert.equal(await p.hasDevice(q, t, b.endpoint), true);
  for (let i = 0; i < 12; i++) await p.addDevice(q, t, device()!);
  assert.equal(await p.tell(q, u, news, async () => {}), 10); console.error = says;
});
test("nothing arrives in the middle of a round", async () => {
  const u = await person(), t = await startLogin(q, u); await p.addDevice(q, t, device()!);
  await g.addGoal(q, u, "2026-12-25", { title: "Read", days: 127, targetMinutes: 60 });
  assert.equal(await startRound(q, u, "2026-12-25", (await g.myGoals(q, u, "2026-12-25"))[0].id, ""), true);
  assert.equal(await p.tell(q, u, news, async () => {}), 0);
});
test("asking to be friends says so once, and never to someone who said no", async () => {
  const x = await person(), y = await person();
  assert.equal(await f.ask(q, x, y), true); assert.equal(await f.ask(q, x, y), false);
  await f.decline(q, y, x); assert.equal(await f.ask(q, x, y), false);
  const z = await person(); await f.ask(q, x, z); assert.equal(await f.ask(q, z, x), false, "asking back makes them friends, so there's nothing to answer");
});
