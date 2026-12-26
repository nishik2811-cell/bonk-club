import assert from "node:assert/strict";
import { before, test } from "node:test";
import * as admin from "../lib/admin.ts";
import * as a from "../lib/auth.ts";
import { localDb, type Query } from "../lib/db.ts";
import * as f from "../lib/friends.ts";
import * as p from "../lib/plan.ts";
import { MAIL } from "../lib/site.ts";

let q: Query, boss = "", cat = "", n = 0;
const join = async (name = "Friend") => String((await q("insert into users (name, email, username, email_verified_at) values ($1, $2, $3, now()) returning id", [name, `a${++n}@example.com`, `a_${n}`]))[0].id);
before(async () => { q = await localDb(); await q("insert into users (name, email, username, email_verified_at, runs_group) values ('Boss', 'boss@example.com', 'boss', now(), true)"); boss = String((await q("select id from users"))[0].id); });

test("only the site's address is the admin, and only through Google", async () => {
  cat = String((await q("insert into users (name, email, username, email_verified_at, password_hash) values ('Cat', $1, 'cat', now(), 'x') returning id", [MAIL]))[0].id);
  assert.equal(await admin.isAdmin(q, cat), false); assert.equal((await a.personFor(q, await a.startLogin(q, cat)))!.admin, false);
  await a.googleSignIn(q, { sub: "g", email: MAIL, name: "Cat" }, "UTC"); assert.equal(await admin.isAdmin(q, cat), true); assert.equal((await a.personFor(q, await a.startLogin(q, cat)))!.admin, true);
  assert.equal(await admin.isAdmin(q, boss), false); assert.equal((await a.personFor(q, await a.startLogin(q, boss)))!.admin, false);
  const u = await join(); for (const who of [boss, u]) { assert.equal(await admin.ban(q, who, u), false); assert.equal(await admin.unban(q, who, u), false); assert.equal(await admin.plansFor(q, who, u, 99), false); assert.equal(await admin.plansForAll(q, who, 99), false); }
  assert.equal((await p.limitsOf(q, u)).plans, 10);
});
test("a ban signs them out everywhere, keeps them out and off lists, and can be undone", async () => {
  const u = await join("Rude Person"), pal = await join(), site = await a.startLogin(q, u), notch = await a.startLogin(q, u, "notch");
  await q("insert into friendships (from_id, to_id, accepted_at) values ($1, $2, now())", [u, pal]);
  const seen = async () => [(await q("select 1 from friends where user_id = $1", [pal])).length, (await f.search(q, pal, "rude")).length];
  assert.deepEqual(await seen(), [1, 1]); assert.equal(await admin.ban(q, cat, u), true); assert.deepEqual(await seen(), [0, 0]);
  assert.deepEqual([await a.personFor(q, site), await a.personFor(q, notch, "notch"), await a.startLogin(q, u)], [null, null, ""]); assert.equal((await q("select 1 from logins where user_id = $1", [u])).length, 0);
  assert.equal(await admin.unban(q, cat, u), true); assert.deepEqual(await seen(), [1, 1]); assert.ok(await a.personFor(q, await a.startLogin(q, u)));
});
test("the admin and whoever runs the site can't be banned", async () => { for (const x of [cat, boss]) assert.equal(await admin.ban(q, cat, x), false); });
test("plans can be changed for everyone, or for one person", async () => {
  const u = await join(), v = await join(), most = async () => [(await p.plansLeft(q, u)).most, (await p.plansLeft(q, v)).most, (await p.plansLeft(q, boss)).most];
  await admin.plansForAll(q, cat, 6); await admin.plansFor(q, cat, u, 25); assert.deepEqual(await most(), [25, 6, 50]); assert.equal((await p.limitsOf(q, u)).tries, 50);
  await admin.plansFor(q, cat, u, 0); assert.equal((await p.plansLeft(q, u)).left, 0); await admin.plansFor(q, cat, u, null); await admin.plansForAll(q, cat, null); assert.deepEqual(await most(), [10, 10, 50]);
  assert.deepEqual(["", " 7 ", "0", "201", "-1", "2.5", "x"].map(admin.cleanPlans), [null, 7, 0, undefined, undefined, undefined, undefined]);
});
test("the numbers leave out bots, and the list can be searched by email", async () => {
  await q("insert into users (name, email, username, email_verified_at, bot_at) values ('Bot', 'bot:x', 'x_bot', now(), now())");
  const u = await join("Zed 100%"), [g] = await q("insert into goals (user_id, title, days, target_minutes, starts_on) values ($1, 'S', 127, 30, current_date) returning id", [u]); await q("insert into sessions (goal_id, day, added_minutes) values ($1, current_date, 45)", [g.id]); await q("update users set seen_on = (now() at time zone time_zone)::date where id = $1", [u]);
  const s = await admin.stats(q), all = await admin.members(q); assert.deepEqual([s.people, s.today, s.week, s.minutes, s.minutes_week, s.days.length, s.days.at(-1)!.minutes], [all.length, 1, 1, 45, 45, 14, 45]); assert.ok(!all.some((m) => m.name === "Bot")); assert.equal(all[0].name, "Zed 100%");
  assert.deepEqual((await admin.members(q, "100%")).map((m) => m.name), ["Zed 100%"]); assert.deepEqual((await admin.members(q, MAIL.toUpperCase())).map((m) => [m.name, m.safe]), [["Cat", true]]);
});
