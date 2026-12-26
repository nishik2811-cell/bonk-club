import assert from "node:assert/strict";
import { before, test } from "node:test";
import * as a from "../lib/auth.ts";
import { BOTS, hasCrew, roundsOf, spareBots, startCrew, wakeBots } from "../lib/bots.ts";
import { addDays, dayFor } from "../lib/days.ts";
import { localDb, type Query } from "../lib/db.ts";
import * as f from "../lib/friends.ts";
import * as g from "../lib/goals.ts";
import * as groups from "../lib/groups.ts";
import { badgesOf, facts } from "../lib/profile.ts";

const ZONE = "Asia/Kolkata", T = dayFor(ZONE), at = (day: string, time: string) => new Date(`${day}T${time}:00+05:30`);
let q: Query, n = 0;
before(async () => { q = await localDb(); });
async function person() {
  const id = String(await a.register(q, { name: "T", email: `b${++n}@example.com`, password: "test horse 42", timeZone: ZONE }));
  await a.confirmEmail(q, (await a.emailToken(q, id, "confirm", 48))!);
  return id;
}
const rounds = async () => (await q<{ n: number }>("select count(*)::int as n from sessions s join users u on u.id = s.user_id where u.bot_at is not null"))[0].n;

test("they fill in what they've missed, once, and never the future", async () => {
  const now = at(T, "12:00"); await wakeBots(q, now); const had = await rounds();
  assert.ok(had > 40, `${had} rounds`); await Promise.all([wakeBots(q, now), wakeBots(q, now)]); assert.equal(await rounds(), had);
  assert.equal((await q("select 1 from sessions where started_at > $1::timestamptz", [now.toISOString()])).length, 0);
  const t0 = performance.now(); await wakeBots(q, now); console.log(`nothing new: ${Math.round(performance.now() - t0)} ms`);
  assert.equal((await q("select 1 from users where bot_at is not null")).length, 3);
  const later = at(T, "23:30"); await wakeBots(q, later);
  const due = BOTS.flatMap((b) => roundsOf(b, T).filter((r) => { const [h, m] = r.at.split(":").map(Number); return h * 60 + m > 720; }));
  assert.equal(await rounds(), had + due.length);
  assert.equal((await q("select 1 from sessions s join sessions o on o.user_id = s.user_id and o.id > s.id and o.started_at < s.started_at + make_interval(mins => s.planned_minutes) and s.started_at < o.started_at + make_interval(mins => o.planned_minutes)")).length, 0, "never two rounds at once");
});
test("no two days are quite the same, and they take some off", () => {
  for (const b of BOTS) {
    const days = Array.from({ length: 200 }, (_, i) => roundsOf(b, addDays(T, i))), off = days.filter((d) => !d.length).length;
    assert.ok(off > 0 && off < 90, `${b.name}: ${off} days off`); assert.ok(new Set(days.map((d) => d[0]?.at)).size > 20);
    for (const d of days) for (const [i, x] of d.entries()) { assert.ok(x.at < "23:35"); if (i) assert.ok(x.at > d[i - 1].at); }
  }
});
test("they accept a little later, join groups, and never run one", async () => {
  const u = await person(), pal = await person(), bots = await spareBots(q, u); assert.deepEqual(bots.map((b) => b.name), ["Ishaan", "Myra", "Riya"]);
  assert.equal(await f.ask(q, u, bots[0].id), true); await wakeBots(q); assert.equal((await f.friendIds(q, u)).length, 0);
  await q("update friendships set created_at = now() - interval '2 minutes'"); await wakeBots(q); assert.deepEqual(await f.friendIds(q, u), [bots[0].id]);
  assert.equal(await hasCrew(q, u), false); const x = (await startCrew(q, u))!; assert.equal(await hasCrew(q, u), true);
  assert.equal((await f.friendIds(q, u)).length, 3); assert.equal((await spareBots(q, u)).length, 0); assert.equal((await facts(q, u, ZONE)).friends, 0);
  const crew = (await groups.groupFor(q, u, x))!; assert.ok(crew.runs && crew.people.length === 4 && crew.people.every((p) => p.joined));
  await f.ask(q, u, pal); await f.accept(q, pal, u); await groups.askIn(q, u, x, [pal]); await groups.join(q, pal, x);
  await groups.leave(q, u, x); assert.ok((await groups.groupFor(q, pal, x))!.runs, "the next person runs it, not a bot");
  await groups.leave(q, pal, x); assert.equal((await q("select 1 from study_groups where id = $1", [x])).length, 0);
  const y = (await groups.makeGroup(q, u, "Us", [bots[1].id]))!; await wakeBots(q); assert.ok((await groups.groupFor(q, u, y))!.people.every((p) => p.joined));
  await a.deleteAccount(q, u); assert.equal((await q("select 1 from study_groups where id = $1", [y])).length, 0);
  assert.ok((await badgesOf(q, bots[2].id)).length > 0);
  assert.match((await a.setUsername(q, pal, "real_bot"))!, /already/); assert.equal((await a.signIn(q, "bot:riya_bot", "")).ok, false);
});
test("Ishaan hits friends who slack off in the evening, once a day, and nobody else. The others only hit back", async () => {
  let D = T; while (!roundsOf(BOTS[1], D).some((r) => r.at < "12:00") || !roundsOf(BOTS[0], D).length) D = addDays(D, 1); // a day they study
  const busy = await person(), done = await person(), stranger = await person(), gone = await person();
  const [ishaan, riya] = (await q<{ id: string }>("select id::text from users where username in ('ishaan_bot', 'riya_bot') order by username")).map((x) => x.id);
  const ids: Record<string, string> = {};
  for (const u of [busy, done, gone, stranger]) { await g.addGoal(q, u, addDays(D, -9), { title: "Gym", days: 127, targetMinutes: null }); ids[u] = (await g.dayItems(q, u, D))[0].id; }
  for (const u of [busy, done, gone]) for (const b of [ishaan, riya]) await q("insert into friendships (from_id, to_id, accepted_at) values ($1, $2, now())", [u, b]);
  for (const u of [busy, done, stranger]) await g.tick(q, u, D, addDays(D, -1), ids[u], true);
  await g.tick(q, done, D, D, ids[done], true);
  // The day played as if nobody had been here since it began.
  const play = async (time: string) => {
    await q("delete from sessions where day = $1::date and user_id in ($2, $3)", [D, ishaan, riya]); await q("update users set bot_at = $1::timestamptz where bot_at is not null", [at(D, "00:01").toISOString()]);
    return (await wakeBots(q, at(D, time))).map((h) => [h.to, h.name]);
  };
  assert.deepEqual(await play("12:00"), []);
  assert.deepEqual(await play("19:00"), [[busy, "Ishaan"]]);
  assert.deepEqual(await play("19:00"), []);
  await q("insert into pokes (from_id, to_id, day, kind) values ($1, $2, $3::date, 'bonk')", [gone, riya, D]);
  assert.deepEqual(await play("19:10"), []); // the same rule as for people: finish your own day first
  await q("update goals set days = 0 where user_id = $1", [riya]); assert.deepEqual(await play("19:10"), [[gone, "Riya"]]);
});
test("the site isn't handed to a bot", async () => {
  const people = (await q<{ id: string }>("select id::text from users where bot_at is null")).map((p) => p.id); for (const id of people) await a.deleteAccount(q, id);
  assert.equal((await q("select 1 from users where runs_group")).length, 0);
});
