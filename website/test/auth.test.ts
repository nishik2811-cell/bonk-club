// node --test. A private in-memory Postgres; nothing here touches real data or sends mail.
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { localDb, type Query } from "../lib/db.ts";
import * as a from "../lib/auth.ts";

process.env.AUTH_SECRET = "test-secret-test-secret-test-secret";
let q: Query;
before(async () => { q = await localDb(); });

let n = 0;
async function join(confirm = true) {
  const email = `p${++n}@example.com`;
  const id = (await a.register(q, { name: "P" + n, email, password: "correct horse", timeZone: "Asia/Kolkata" }))!;
  if (confirm) await a.confirmEmail(q, (await a.emailToken(q, id, "confirm", 48))!);
  return { id, email };
}

test("join, confirm, sign in, stay signed in, sign out", async () => {
  const { id, email } = await join(false);
  assert.deepEqual(await a.signIn(q, email, "correct horse"), { ok: false, why: "unconfirmed", id });
  const link = (await a.emailToken(q, id, "confirm", 48))!;
  assert.equal(await a.confirmEmail(q, link), id);
  assert.equal(await a.confirmEmail(q, link), null, "a link works once");
  assert.deepEqual(await a.signIn(q, email, "correct horse"), { ok: true, id });
  const token = await a.startLogin(q, id);
  assert.equal((await a.personFor(q, token))?.time_zone, "Asia/Kolkata");
  await a.endLogin(q, token);
  assert.equal(await a.personFor(q, token), null);
});

test("only the first confirmed person runs the group", async () => {
  await join(); await join();
  assert.equal((await q("select 1 from users where runs_group")).length, 1);
});

test("one account per address", async () => {
  const { email } = await join();
  assert.equal(await a.register(q, { name: "X", email, password: "something else", timeZone: "UTC" }), null);
});

test("five wrong tries lock the account for 15 minutes, even with the right password", async () => {
  const { id, email } = await join();
  for (let i = 1; i <= 4; i++) assert.equal((await a.signIn(q, email, "nope" + i) as any).why, "wrong");
  assert.equal((await a.signIn(q, email, "nope5") as any).why, "locked");
  assert.equal((await a.signIn(q, email, "correct horse") as any).why, "locked");
  await q("update users set locked_until = now() - interval '1 second' where id = $1", [id]);
  assert.equal((await a.signIn(q, email, "nope") as any).why, "wrong", "after the wait there are fresh tries");
  assert.equal((await a.signIn(q, email, "correct horse")).ok, true);
  assert.equal((await q("select failed_tries from users where id = $1", [id]))[0].failed_tries, 0);
});

test("a burst of guesses at once can't get past the lock", async () => {
  const { email } = await join();
  const all = await Promise.all(Array.from({ length: 30 }, (_, i) => a.signIn(q, email, "guess" + i)));
  assert.equal(all.filter((r: any) => r.why === "wrong").length, 4);
});

test("the right password on the fifth try still works", async () => {
  const { email } = await join();
  for (let i = 0; i < 4; i++) await a.signIn(q, email, "nope");
  assert.equal((await a.signIn(q, email, "correct horse")).ok, true);
});

test("a reset link changes the password, lifts the lock and signs out everywhere", async () => {
  const { id, email } = await join();
  const token = await a.startLogin(q, id);
  for (let i = 0; i < 5; i++) await a.signIn(q, email, "nope");
  const link = (await a.emailToken(q, id, "reset", 1))!;
  assert.equal(await a.confirmEmail(q, link), null, "a reset link can't be used to confirm");
  assert.equal(await a.resetPassword(q, link, "brand new pass"), id);
  assert.equal(await a.resetPassword(q, link, "again and again"), null);
  assert.equal(await a.personFor(q, token), null);
  assert.equal((await a.signIn(q, email, "brand new pass")).ok, true);
});

test("old links and repeated requests are refused", async () => {
  const { id } = await join();
  const link = (await a.emailToken(q, id, "reset", 1))!;
  assert.equal(await a.emailToken(q, id, "reset", 1), null, "one email a minute");
  await q("update email_tokens set expires_at = now() - interval '1 second' where user_id = $1", [id]);
  assert.equal(await a.resetPassword(q, link, "brand new pass"), null);
});

test("Google: makes an account the first time, and signs in to it after that", async () => {
  const g = { sub: "g1", email: "g1@example.com", name: "Gee  \u0000One" };
  const made: any = await a.googleSignIn(q, g, "nonsense");
  const [u] = await q("select name, time_zone from users where id = $1", [made.id]);
  assert.deepEqual(u, { name: "Gee One", time_zone: "UTC" });
  assert.deepEqual(await a.googleSignIn(q, g, "UTC"), { id: made.id });
  assert.equal((await a.signIn(q, g.email, "") as any).why, "wrong", "no password means no password sign-in");
});

test("Google links to a confirmed account and keeps its password", async () => {
  const { id, email } = await join();
  assert.deepEqual(await a.googleSignIn(q, { sub: "g2", email, name: "x" }, "UTC"), { id });
  assert.equal((await a.signIn(q, email, "correct horse")).ok, true);
  assert.deepEqual(await a.googleSignIn(q, { sub: "g3", email, name: "x" }, "UTC"), { error: "other_google" });
});

test("Google voids the password of an account nobody confirmed", async () => {
  const { id, email } = await join(false);
  assert.deepEqual(await a.googleSignIn(q, { sub: "g4", email, name: "x" }, "UTC"), { id });
  assert.equal((await a.signIn(q, email, "correct horse") as any).why, "wrong");
});

test("signed notes and typed values", () => {
  const note = a.signNote("google", { state: "s" }, 10);
  assert.equal(a.readNote<{ state: string }>("google", note)?.state, "s");
  assert.equal(a.readNote("other", note), null);
  assert.equal(a.readNote("google", note.slice(0, -2) + "xx"), null);
  assert.equal(a.readNote("google", a.signNote("google", {}, -1)), null);
  assert.equal(a.readNote("google", undefined), null);
  assert.equal(a.cleanEmail(" A@B.co "), "a@b.co");
  assert.equal(a.cleanEmail("nope"), null);
  assert.equal(a.cleanName("  Zo​e   Q "), "Zoe Q");
});

const pinFor = async (id: string) => { const r = await a.newPin(q, id); assert.ok("pin" in r); assert.match(r.pin, /^\d{6}$/); return r.pin; };
const wrong = (pin: string) => String((Number(pin) + 1) % 1e6).padStart(6, "0");
const later = (id: string, by: string) => q(`update email_tokens set created_at = created_at - interval '${by}', expires_at = expires_at - interval '${by}' where user_id = $1`, [id]);

test("a PIN works once, only for its own account, and not after 15 minutes", async () => {
  const me = await join(), other = await join(), pin = await pinFor(me.id);
  assert.equal(await a.checkPin(q, other.id, pin), "over", "they never asked for one");
  assert.equal(await a.checkPin(q, me.id, ""), "wrong");
  assert.equal(await a.checkPin(q, me.id, `${pin.slice(0, 3)} ${pin.slice(3)}`), "right", "a space is fine");
  assert.equal(await a.checkPin(q, me.id, pin), "over");
  const old = await pinFor(other.id);
  await later(other.id, "16 minutes");
  assert.equal(await a.checkPin(q, other.id, old), "over");
  assert.equal((await q("select 1 from email_tokens where token_hash like '%' || $1 || '%'", [pin])).length, 0, "the PIN itself isn't kept");
});

test("a new PIN replaces the last one, one a minute and five a day", async () => {
  const { id } = await join(), first = await pinFor(id);
  assert.deepEqual(await a.newPin(q, id), { no: "recent" });
  await later(id, "2 minutes");
  const second = await pinFor(id);
  if (first !== second) assert.equal(await a.checkPin(q, id, first), "wrong");
  assert.equal(await a.checkPin(q, id, second), "right");
  for (let i = 3; i <= 5; i++) { await later(id, "2 minutes"); await pinFor(id); }
  await later(id, "2 minutes");
  assert.deepEqual(await a.newPin(q, id), { no: "limit" });
  await later(id, "1 day");
  await pinFor(id);
});

test("five wrong PINs, even all at once, and the right one stops working", async () => {
  const { id } = await join(), pin = await pinFor(id);
  const all = await Promise.all(Array.from({ length: 30 }, () => a.checkPin(q, id, wrong(pin))));
  assert.equal(all.filter((r) => r === "wrong").length, 4);
  assert.equal(await a.checkPin(q, id, pin), "over");
});

test("deleting an account takes everything of theirs, leaves everyone else's, and passes the site on", async () => {
  const [boss] = await q<{ id: string }>("select id::text from users where runs_group"), friend = await join();
  for (const id of [boss.id, friend.id]) {
    const [g] = await q("insert into goals (user_id, title, days, starts_on) values ($1, 'Maths', 127, '2026-01-01') returning id", [id]);
    await q("insert into checkins (goal_id, day) values ($1, '2026-01-01')", [g.id]);
    await q("insert into sessions (goal_id, user_id, day, added_minutes) values ($1, $2, '2026-01-01', 30)", [g.id, id]);
    await q("insert into badges (user_id, badge) values ($1, 'first-day')", [id]);
    await a.startLogin(q, id);
  }
  await q("insert into friendships (from_id, to_id, accepted_at) values ($1, $2, now())", [boss.id, friend.id]);
  const [alone] = await q("insert into study_groups (name) values ('Alone') returning id"), [shared] = await q("insert into study_groups (name) values ('Shared') returning id");
  await q("insert into group_members (group_id, user_id, joined_at) values ($1, $3, now()), ($2, $3, now()), ($2, $4, now())", [alone.id, shared.id, boss.id, friend.id]);
  await a.deleteAccount(q, boss.id);
  // Every column in the database that points at a person, so a table added later is covered as well.
  const columns = await q<{ t: string; c: string }>("select conrelid::regclass::text as t, a.attname as c from pg_constraint k join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1] where k.contype = 'f' and k.confrelid = 'users'::regclass");
  assert.ok(columns.length > 10);
  for (const { t, c } of columns) assert.equal((await q(`select 1 from ${t} where ${c} = $1`, [boss.id])).length, 0, `${t}.${c}`);
  assert.equal((await q("select 1 from users where id = $1", [boss.id])).length, 0);
  assert.deepEqual((await q("select name from study_groups")).map((g) => g.name), ["Shared"]);
  assert.equal((await q("select 1 from goals g join checkins c on c.goal_id = g.id join sessions s on s.goal_id = g.id where g.user_id = $1", [friend.id])).length, 1);
  const [oldest] = await q("select min(id)::text as id from users where email_verified_at is not null");
  assert.deepEqual(await q("select id::text from users where runs_group"), [{ id: oldest.id }]);
});

test("a flood of sign-ups nobody confirms makes new ones wait an hour", async () => {
  await q("update users set created_at = now() - interval '2 hours'");
  for (let i = 0; i < a.MOST_UNCONFIRMED; i++) { assert.equal(await a.tooManySignUps(q), false); await q("insert into users (name, email) values ('Bot', $1)", [`bot${i}@example.com`]); }
  assert.equal(await a.tooManySignUps(q), true);
  await q("update users set email_verified_at = now() where email = 'bot0@example.com'");
  assert.equal(await a.tooManySignUps(q), false, "people who confirm don't count");
});
test("a username is free or it isn't, three free ones are offered, and changing it takes a PIN of its own", async () => {
  const mk = async (name: string) => { const id = (await a.register(q, { name, email: `u${Math.random()}@example.com`, password: "long enough", timeZone: "UTC" }))!; await a.confirmEmail(q, (await a.emailToken(q, id, "confirm", 1))!); return id; };
  const me = await mk("Zoé van Dam"), other = await mk("Zoe Dam"), ideas = await a.usernameIdeas(q, "Zoé van Dam");
  assert.deepEqual(ideas, ["zoedam", "zoe_d", "zoe_studies"]); assert.equal(await a.setUsername(q, other, ideas[0]), null);
  assert.deepEqual(await a.usernameIdeas(q, "Zoé van Dam"), ["zoe_d", "zoe_studies", "zoe"]); assert.equal((await a.usernameIdeas(q, "नेहा")).length, 3);
  assert.match((await a.usernameProblem(q, me, " @ZoeDam "))!, /already has/); assert.match((await a.usernameProblem(q, other, "zoedam"))!, /already your/); assert.match((await a.usernameProblem(q, me, "a b"))!, /letters/); assert.match((await a.usernameProblem(q, me, "x_bot"))!, /already has/); assert.equal(await a.usernameProblem(q, me, "zoe_d"), null);
  const made = await a.newPin(q, me, "username"); assert.ok("pin" in made); assert.equal(await a.checkPin(q, me, made.pin), "over", "it can't delete the account"); assert.equal(await a.checkPin(q, other, made.pin, "username"), "over"); assert.equal(await a.checkPin(q, me, made.pin, "username"), "right"); assert.equal(await a.checkPin(q, me, made.pin, "username"), "over");
});
