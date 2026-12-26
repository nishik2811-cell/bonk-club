import assert from "node:assert/strict";
import { before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { localDb, SCHEMA, type Query } from "../lib/db.ts";
import * as a from "../lib/auth.ts";
import * as f from "../lib/friends.ts";
import * as g from "../lib/goals.ts";
import * as t from "../lib/timer.ts";

let q: Query, n = 0;
before(async () => { q = await localDb(); });
const DAY = new Date().toISOString().slice(0, 10), NOON = new Date(DAY + "T12:00:00Z");
async function person(name = "T") {
  const id = String(await a.register(q, { name, email: `f${++n}@secret.example`, password: "test horse 42", timeZone: "UTC" }));
  await q("update users set email_verified_at = now() where id = $1", [id]);
  return id;
}
const link = async (me: string, them: string) => (await f.personByUsername(q, me, (await q("select username from users where id = $1", [them]))[0].username))!.link;
const befriend = async (x: string, y: string) => { await f.ask(q, x, y); await f.accept(q, y, x); };
const now = async (me: string, them: string) => (await f.friendsNow(q, me, "UTC", NOON)).find((p) => p.id === them);
const gym = async (u: string) => { await g.addGoal(q, u, DAY, { title: "Gym", days: 127, targetMinutes: null }); return (await g.dayItems(q, u, DAY)).find((i) => i.title === "Gym")!.id; };

test("ask, accept, unfriend", async () => {
  const x = await person(), y = await person();
  await f.ask(q, x, y); await f.ask(q, x, y);
  assert.deepEqual([await link(x, y), await link(y, x)], ["asked", "asking"]);
  await f.accept(q, x, y); // you can't accept your own request
  assert.equal(await link(x, y), "asked");
  await f.accept(q, y, x);
  assert.deepEqual([await link(x, y), await link(y, x)], ["friend", "friend"]);
  await f.unfriend(q, y, x);
  assert.equal(await link(x, y), "none");
});
test("asking each other makes you friends, also at the same moment", async () => {
  const x = await person(), y = await person();
  await Promise.all([f.ask(q, x, y), f.ask(q, y, x)]);
  assert.equal(await link(x, y), "friend");
});
test("being declined isn't announced and can't be asked again, but the other person can still ask", async () => {
  const x = await person(), y = await person();
  await f.ask(q, x, y); await f.decline(q, y, x);
  assert.deepEqual([await link(x, y), await link(y, x)], ["asked", "none"]);
  await f.ask(q, x, y);
  assert.equal((await f.requests(q, y)).theirs.length, 0);
  await f.accept(q, y, x);
  assert.equal(await link(x, y), "asked", "an old request can't be accepted after declining");
  await f.ask(q, y, x);
  assert.deepEqual([await link(x, y), await link(y, x)], ["asking", "asked"], "it needs their yes again");
  await f.accept(q, x, y);
  assert.equal(await link(x, y), "friend");
});
test("nobody can ask themselves or someone who never confirmed", async () => {
  const x = await person(), y = await person();
  await q("update users set email_verified_at = null where id = $1", [y]);
  await f.ask(q, x, x); await f.ask(q, x, y);
  assert.equal((await f.requests(q, x)).yours.length, 0);
});
test("search finds names and usernames, never emails", async () => {
  const x = await person("Searcher"), y = await person("Zubin Rao");
  assert.equal(await a.setUsername(q, y, "zub_99"), null);
  assert.deepEqual((await f.search(q, x, "zubin")).map((p) => p.id), [y]);
  assert.deepEqual((await f.search(q, x, "@ZUB_9")).map((p) => p.id), [y]);
  assert.deepEqual(Object.keys((await f.search(q, x, "zubin"))[0]).sort(), ["id", "link", "name", "picture", "username"]);
  for (const s of ["secret.example", "f1@", "%%", "__", "z", " "]) assert.deepEqual(await f.search(q, x, s), [], s);
});
test("a chosen username can't block a new person's first one", async () => {
  const x = await person("Asha"), next = Number(x) + 1;
  assert.equal(await a.setUsername(q, x, `asha${next}`), null);
  assert.ok(await a.setUsername(q, x, `asha-${next}`), "a dash can't be typed");
  assert.equal(await person("Asha"), String(next));
});
test("strangers and people still waiting for a yes see nothing and can't hit", async () => {
  const x = await person(), stranger = await person(), asked = await person();
  await gym(stranger); await gym(asked); await f.ask(q, x, asked);
  assert.deepEqual(await f.friendsNow(q, x, "UTC", NOON), []);
  assert.equal(await f.hit(q, x, "UTC", stranger, "bonk", NOON), "gone");
  assert.equal(await f.hit(q, x, "UTC", asked, "bonk", NOON), "gone");
  assert.equal(await f.hit(q, x, "UTC", x, "bonk", NOON), "gone");
});
const old = (from: string, to: string, back: number) => q("insert into pokes (from_id, to_id, day, kind, why) values ($1, $2, $3::date - $4::int, 'bonk', 'unfinished goals')", [from, to, DAY, back]);
test("only the first friend gets to hit, for a real reason, and friends of both see it", async () => {
  const [x, z, y] = [await person("Asha"), await person("Zoya"), await person("Shreya")], stranger = await person(), other = await person();
  await befriend(x, y); await befriend(z, y); await befriend(z, x); await befriend(other, y); const id = await gym(y);
  const both = await Promise.all([f.hit(q, x, "UTC", y, "bonk", NOON), f.hit(q, z, "UTC", y, "slipper", NOON)]);
  assert.deepEqual(both.map(String).sort(), ["null", "taken"]); const first = both[0] === null ? x : z, late = first === x ? z : x;
  assert.equal(await f.hit(q, late, "UTC", y, "bonk", NOON), "taken"); assert.deepEqual([(await now(late, y))!.cant, (await now(late, y))!.by], ["taken", first === x ? "Asha" : "Zoya"]);
  assert.deepEqual([(await now(other, y))!.cant, (await now(other, y))!.by], ["taken", null], "not their friend, so no name");
  assert.deepEqual((await f.lately(q, late, DAY)).map((h) => [h.from, h.to, h.why]), [[first === x ? "Asha" : "Zoya", "Shreya", "unfinished goals"]]);
  assert.equal((await f.lately(q, y, DAY))[0].to, "you"); assert.equal((await f.lately(q, first, DAY))[0].from, "You");
  assert.deepEqual([(await f.lately(q, stranger, DAY)).length, (await f.lately(q, other, DAY)).length], [0, 0]);
  await q("update users set sees = 'me' where id = $1", [y]); assert.equal((await f.lately(q, late, DAY)).length, 0); assert.ok(id);
  assert.deepEqual([0, 1, 2, 6].map((rescue) => f.reason({ rescue })), ["unfinished goals", "missing a day", "missing a day", "breaking a 5-day streak"]);
});
test("one hit a day, only while something is unfinished", async () => {
  const x = await person("Asha"), y = await person();
  await befriend(x, y);
  assert.equal((await now(x, y))!.cant, "done", "nothing set, nothing to hit for");
  const id = await gym(y);
  assert.equal(await f.hit(q, x, "UTC", y, "slipper", NOON), null);
  assert.equal(await f.hit(q, x, "UTC", y, "bonk", NOON), "already");
  assert.equal((await f.waiting(q, y)).hits, 1);
  const [one, two] = await Promise.all([f.takeHits(q, y), f.takeHits(q, y)]);
  assert.equal(one.length + two.length, 1, "it plays once");
  assert.deepEqual({ ...[...one, ...two][0], id: "" }, { id: "", kind: "slipper", name: "Asha", why: "unfinished goals" });
  await g.tick(q, y, DAY, DAY, id, true);
  assert.equal((await now(x, y))!.cant, "done");
});
test("nobody gets hit while studying, and hitting back waits until your own day is done", async () => {
  const x = await person(), y = await person();
  await befriend(x, y);
  await g.addGoal(q, y, DAY, { title: "Study", days: 127, targetMinutes: 60 });
  const study = (await g.myGoals(q, y, DAY))[0].id, mine = await gym(x);
  await t.startRound(q, y, DAY, study, "Maths");
  const f1 = (await now(x, y))!;
  assert.deepEqual([f1.cant, f1.doing, f1.subject, f1.left], ["studying", "studying", "Maths", 25]);
  assert.equal(await f.hit(q, x, "UTC", y, "scratch", NOON), "studying");
  await t.endRound(q, y); const lift = await gym(y); await t.startRound(q, y, DAY, lift, ""); const f2 = (await now(x, y))!;
  assert.deepEqual([f2.cant, f2.doing, f.doingNow(f2)], ["studying", "active", "Gym, 25 min left"]);
  await t.endRound(q, y);
  assert.equal(await f.hit(q, y, "UTC", x, "scratch", NOON), null);
  assert.equal(await f.hit(q, x, "UTC", y, "scratch", NOON), "yours");
  await g.tick(q, x, DAY, DAY, mine, true);
  assert.equal(await f.hit(q, x, "UTC", y, "scratch", NOON), null);
});
test("friends with something going on come first, so a long list can be cut short", async () => {
  const x = await person(), idle = await person("Aa"), busy = await person("Zz"), studying = await person("Zzz");
  for (const p of [idle, busy, studying]) await befriend(x, p);
  await gym(busy); await g.addGoal(q, studying, DAY, { title: "Study", days: 127, targetMinutes: 60 });
  await t.startRound(q, studying, DAY, (await g.myGoals(q, studying, DAY))[0].id, "");
  assert.deepEqual((await f.friendsNow(q, x, "UTC", NOON)).map((p) => p.id), [studying, busy, idle]);
});
test("old hits, and hits from someone you've unfriended, don't play", async () => {
  const x = await person(), y = await person(), z = await person();
  for (const p of [x, z]) { await befriend(p, y); }
  await gym(y);
  await old(x, y, 1); await f.hit(q, z, "UTC", y, "bonk", NOON);
  await q("update pokes set created_at = now() - interval '3 days' where from_id = $1", [x]);
  await f.unfriend(q, y, z);
  assert.deepEqual(await f.takeHits(q, y), []);
});

test("the notch hears of a hit once, and the site still plays it", async () => {
  const x = await person("Asha"), y = await person(), z = await person(), gone = await person(), more = [await person(), await person()];
  for (const p of [x, z, gone, ...more]) await befriend(p, y);
  await gym(y);
  await f.hit(q, x, "UTC", y, "bonk", NOON);
  const [one, two] = await Promise.all([f.tellHits(q, y), f.tellHits(q, y)]);
  assert.deepEqual([...one, ...two].map((h) => [h.kind, h.name]), [["bonk", "Asha"]]);
  assert.equal((await f.takeHits(q, y)).length, 1, "the site hasn't played it yet");
  await old(z, y, 1); await f.takeHits(q, y);
  assert.deepEqual(await f.tellHits(q, y), [], "already played on the site");
  await old(gone, y, 2); await f.unfriend(q, y, gone);
  assert.deepEqual(await f.tellHits(q, y), []);
  await old(more[0], y, 3); await old(more[1], y, 4);
  await q("update pokes set created_at = now() - interval '3 days' where from_id = $1", [more[0]]);
  assert.equal((await f.tellHits(q, y)).length, 1, "old ones are let go");
});

test("a database from before scratches: its slaps turn into scratches", async () => {
  const db = new PGlite();
  await db.exec(SCHEMA);
  await db.exec(`alter table pokes drop constraint pokes_kind_check; alter table pokes add constraint pokes_kind_check check (kind in ('bonk', 'slap', 'slipper'));
    insert into users (name, email) values ('A', 'a@x.example'), ('B', 'b@x.example'); insert into pokes (from_id, to_id, day, kind) values (1, 2, '2026-12-01', 'slap'), (2, 1, '2026-12-01', 'bonk');`);
  await db.exec(SCHEMA); await db.exec(SCHEMA);
  assert.deepEqual((await db.query("select kind from pokes order by id")).rows, [{ kind: "scratch" }, { kind: "bonk" }]);
  await db.close();
});

test("a request can be taken back, without telling them or nagging them", async () => {
  const x = await person(), y = await person(), lists = async (u: string) => { const r = await f.requests(q, u); return [r.theirs.length, r.yours.length]; };
  assert.equal(await f.ask(q, x, y), true); await f.takeBack(q, y, x); assert.equal(await link(x, y), "asked", "only by whoever asked");
  await f.takeBack(q, x, y); assert.deepEqual([await link(x, y), await link(y, x), await lists(x), await lists(y)], ["none", "none", [0, 0], [0, 0]]);
  await f.accept(q, y, x); assert.equal(await link(x, y), "none", "nothing left to accept");
  assert.equal(await f.ask(q, x, y), false, "no second notification"); assert.deepEqual([await link(x, y), await link(y, x)], ["asked", "asking"]);
  await f.takeBack(q, x, y); assert.equal(await f.ask(q, y, x), true, "it's a new request, not an instant yes"); assert.deepEqual([await link(x, y), await link(y, x)], ["asking", "asked"]);
  const a = await person(), b = await person(); await f.ask(q, a, b); await f.decline(q, b, a); await f.takeBack(q, a, b); assert.equal(await link(a, b), "none");
  await f.ask(q, a, b); assert.deepEqual([await link(a, b), await link(b, a)], ["asked", "none"], "still declined");
  await befriend(b, a); await f.accept(q, a, b); await f.takeBack(q, b, a); assert.equal(await link(a, b), "friend", "friends stay friends");
});
