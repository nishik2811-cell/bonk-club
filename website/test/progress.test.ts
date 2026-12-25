import assert from "node:assert/strict";
import { before, test } from "node:test";
import { localDb, type Query } from "../lib/db.ts";
import { addDays, dayFor } from "../lib/days.ts";
import * as g from "../lib/goals.ts";
import { progress } from "../lib/progress.ts";

let q: Query, n = 0;
const all = async () => (await q("select id::text from users")).map((u) => u.id);
before(async () => { q = await localDb(); });
const NOON = new Date("2026-12-25T12:00:00Z"), FRI = "2026-12-25"; // the week is Mon 21 to Sun 27
const day = (back: number) => addDays(FRI, -back);
const gym = { title: "Gym", days: 127, targetMinutes: null };
const person = async (zone = "UTC") => String((await q("insert into users (name, email, email_verified_at, time_zone) values ('T', $1, now(), $2) returning id", [`s${++n}@example.com`, zone]))[0].id);
const of = async (u: string, now = NOON) => (await progress(q, u, await all(), "UTC", now)).find((p) => p.id === u)!;
// Ticks everything that was set on each day, as if done at the time.
async function finish(u: string, ...days: string[]) {
  for (const d of days) for (const i of await g.dayItems(q, u, d))
    if (i.target_minutes) await g.addMinutes(q, u, d, d, i.id, i.target_minutes); else await g.tick(q, u, d, d, i.id, true);
}

test("nothing set, no streak", async () => {
  const u = await person();
  assert.deepEqual(await of(u), { id: u, name: "T", username: null, picture: null, day: FRI, streak: 0, rescue: 0, today: { done: 0, total: 0 }, week: ["off", "off", "off", "off", "off", "ahead", "ahead"], minutes: 0, shows: true });
});

test("one more for each finished day, and today counts once it's done", async () => {
  const u = await person();
  await g.addGoal(q, u, day(3), gym);
  await finish(u, day(3), day(2), day(1));
  assert.equal((await of(u)).streak, 3, "an unfinished today doesn't break it");
  assert.equal((await of(u)).week[4], "open");
  await finish(u, FRI);
  assert.equal((await of(u)).streak, 4);
});

test("a missed day starts it again", async () => {
  const u = await person();
  await g.addGoal(q, u, day(4), gym);
  await finish(u, day(4), day(3), day(1), FRI);
  const p = await of(u);
  assert.equal(p.streak, 2);
  assert.equal(p.rescue, 0);
  assert.deepEqual(p.week, ["done", "done", "missed", "done", "done", "ahead", "ahead"]);
});

test("everything set that day has to be done", async () => {
  const u = await person();
  await g.addGoal(q, u, day(1), gym); await g.addGoal(q, u, day(1), { title: "Study", days: 127, targetMinutes: 60 });
  const [study, tick] = await g.dayItems(q, u, day(1));
  await g.tick(q, u, day(1), day(1), tick.id, true); await g.addMinutes(q, u, day(1), day(1), study.id, 59);
  assert.equal((await of(u)).streak, 0);
  assert.equal((await of(u)).week[3], "part");
  await g.addMinutes(q, u, day(1), day(1), study.id, 1);
  assert.equal((await of(u)).streak, 1);
  assert.equal((await of(u)).minutes, 60);
});

test("days off are skipped: they don't add and don't break", async () => {
  const u = await person();
  await g.addGoal(q, u, "2026-12-14", { ...gym, days: 0b0010101 }); // Mon, Wed, Fri
  await finish(u, "2026-12-14", "2026-12-16", "2026-12-18", "2026-12-21", "2026-12-23");
  const p = await of(u);
  assert.equal(p.streak, 5);
  assert.deepEqual(p.week, ["done", "off", "done", "off", "open", "ahead", "ahead"]);
});

test("an unfinished yesterday shows what filling it in would save", async () => {
  const u = await person();
  await g.addGoal(q, u, day(5), gym);
  await finish(u, day(5), day(4), day(3), day(2));
  let p = await of(u);
  assert.deepEqual([p.streak, p.rescue], [0, 5]);
  await finish(u, FRI);
  p = await of(u);
  assert.deepEqual([p.streak, p.rescue], [1, 6], "today counts on top");
  const [i] = await g.dayItems(q, u, day(1));
  await g.tick(q, u, FRI, day(1), i.id, true);
  p = await of(u);
  assert.deepEqual([p.streak, p.rescue], [6, 0]);
});

test("changing or removing a goal never rewrites the past", async () => {
  const u = await person();
  await g.addGoal(q, u, day(4), gym);
  await finish(u, day(4), day(3));
  const id = (await g.myGoals(q, u, day(2)))[0].id;
  await g.changeGoal(q, u, day(2), id, { ...gym, days: 1 << 5 }); // from day(1) only Saturdays, but day(2) still counts
  assert.equal((await of(u)).streak, 0, "the day it was changed on was still missed");
  await finish(u, day(2));
  assert.equal((await of(u)).streak, 3);
  await g.removeGoal(q, u, day(0), (await g.myGoals(q, u, FRI))[0].id);
  assert.equal((await of(u)).streak, 3);
});

test("the day changes at 4am where each person lives", async () => {
  const late = new Date("2026-12-25T22:00:00Z"); // 3:30am on the 26th in India, still the 25th for them
  const u = await person("Asia/Kolkata");
  await g.addGoal(q, u, day(1), gym);
  await finish(u, day(1));
  assert.equal((await of(u, late)).streak, 1);
  assert.equal((await of(u, late)).today.total, 1);
  const after = new Date("2026-12-26T22:31:00Z"); // 4:01am on the 27th: the 25th and 26th were missed
  assert.equal(dayFor("Asia/Kolkata", after), "2026-12-27");
  assert.equal((await of(u, after)).streak, 0);
  assert.equal((await of(u, after)).rescue, 1, "only yesterday can be saved, the 25th is gone");
});

test("long streaks count right through months and leap days", async () => {
  const u = await person();
  await g.addGoal(q, u, "2024-02-01", gym);
  await q("insert into checkins (goal_id, day) select g.id, d::date from goals g, generate_series('2024-02-01'::timestamp, '2026-12-24'::timestamp, interval '1 day') d where g.user_id = $1", [u]);
  assert.equal((await of(u)).streak, 1058);
});
