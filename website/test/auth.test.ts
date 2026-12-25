// node --test. A private in-memory Postgres; nothing here touches real data or sends mail.
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { localDb, type Query } from "../lib/db.ts";
import * as a from "../lib/auth.ts";

process.env.AUTH_SECRET = "test-secret-test-secret-test-secret";
process.env.INVITE_CODE = "test-invite-code-123";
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

test("Google: needs an invite to join, not to come back", async () => {
  const g = { sub: "g1", email: "g1@example.com", name: "Gee  \u0000One" };
  assert.deepEqual(await a.googleSignIn(q, g, { invited: false, timeZone: "UTC" }), { error: "invite" });
  const made: any = await a.googleSignIn(q, g, { invited: true, timeZone: "nonsense" });
  const [u] = await q("select name, time_zone from users where id = $1", [made.id]);
  assert.deepEqual(u, { name: "Gee One", time_zone: "UTC" });
  assert.deepEqual(await a.googleSignIn(q, g, { invited: false, timeZone: "UTC" }), { id: made.id });
  assert.equal((await a.signIn(q, g.email, "") as any).why, "wrong", "no password means no password sign-in");
});

test("Google links to a confirmed account and keeps its password", async () => {
  const { id, email } = await join();
  assert.deepEqual(await a.googleSignIn(q, { sub: "g2", email, name: "x" }, { invited: false, timeZone: "UTC" }), { id });
  assert.equal((await a.signIn(q, email, "correct horse")).ok, true);
  assert.deepEqual(await a.googleSignIn(q, { sub: "g3", email, name: "x" }, { invited: true, timeZone: "UTC" }), { error: "other_google" });
});

test("Google voids the password of an account nobody confirmed", async () => {
  const { id, email } = await join(false);
  assert.deepEqual(await a.googleSignIn(q, { sub: "g4", email, name: "x" }, { invited: false, timeZone: "UTC" }), { id });
  assert.equal((await a.signIn(q, email, "correct horse") as any).why, "wrong");
});

test("invite codes, signed notes and typed values", () => {
  assert.equal(a.invited("test-invite-code-123"), true);
  assert.equal(a.invited("test-invite-code-124"), false);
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
