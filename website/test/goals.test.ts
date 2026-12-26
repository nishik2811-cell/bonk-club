import assert from "node:assert/strict";
import { before, test } from "node:test";
import { localDb, type Query } from "../lib/db.ts";
import { addDays, dayFor, daysText, minutesText, weekday } from "../lib/days.ts";
import * as g from "../lib/goals.ts";
import { personFor, startLogin, removePerson } from "../lib/auth.ts";

let q: Query, n = 0;
before(async () => { q = await localDb(); });
const person = async (runs = false) => String((await q("insert into users (name, email, email_verified_at, runs_group) values ('T', $1, now(), $2) returning id", [`g${++n}@example.com`, runs]))[0].id);
const FRI = "2026-12-25", SAT = "2026-12-26", ALL = 127;
const gym = { title: "Gym", days: ALL, targetMinutes: null }, study = { title: "Study", days: ALL, targetMinutes: 120 };
const titles = async (u: string, day: string) => (await g.dayItems(q, u, day)).map((i) => i.title);
const only = async (u: string, day: string) => (await g.myGoals(q, u, day))[0];

test("days end at 4am local time", () => {
  assert.equal(dayFor("Asia/Kolkata", new Date("2026-12-25T22:29:00Z")), FRI); // 3:59am on the 26th
  assert.equal(dayFor("Asia/Kolkata", new Date("2026-12-25T22:30:00Z")), SAT); // 4:00am
  assert.equal(dayFor("UTC", new Date("2027-01-01T01:00:00Z")), "2026-12-31");
  assert.equal(dayFor("UTC", new Date("2026-12-25T00:00:00Z")), "2026-12-24"); // midnight is hour 0, not 24
  assert.equal(dayFor("America/New_York", new Date("2026-03-08T07:59:00Z")), "2026-03-07"); // 3:59am, the night clocks change
  assert.equal(dayFor("America/New_York", new Date("2026-03-08T08:00:00Z")), "2026-03-08");
  assert.equal(addDays("2026-02-28", 1), "2026-03-01");
  assert.equal(weekday(FRI), 4);
  assert.deepEqual([daysText(127), daysText(31), daysText(0b10101), minutesText(120), minutesText(95), minutesText(45)], ["Every day", "Weekdays", "Mon, Wed, Fri", "2h", "1h\u00a035\u00a0min", "45\u00a0min"]);
});

test("a new goal starts today, only on its days", async () => {
  const u = await person();
  await g.addGoal(q, u, FRI, { ...gym, days: 1 << 4 });
  assert.deepEqual(await titles(u, FRI), ["Gym"]);
  assert.deepEqual(await titles(u, SAT), []);
  assert.deepEqual(await titles(u, addDays(FRI, -7)), [], "not in the past");
});

test("changing days or time starts tomorrow, and can be taken back", async () => {
  const u = await person();
  await g.addGoal(q, u, "2026-12-20", study);
  const { id } = await only(u, FRI);
  await g.changeGoal(q, u, FRI, id, { ...study, targetMinutes: 30 });
  await g.changeGoal(q, u, FRI, id, { ...study, targetMinutes: 45 }); // twice in a day keeps one
  assert.equal((await g.dayItems(q, u, FRI))[0].target_minutes, 120);
  assert.equal((await g.dayItems(q, u, SAT))[0].target_minutes, 45);
  assert.equal((await g.dayItems(q, u, SAT)).length, 1);
  assert.deepEqual((await only(u, FRI)).next, { days: ALL, target_minutes: 45 });
  await g.keepGoal(q, u, FRI, id);
  assert.equal((await g.dayItems(q, u, SAT))[0].target_minutes, 120);
  assert.equal((await only(u, FRI)).next, null);
});

test("a goal changed yesterday can't be changed again for today", async () => {
  const u = await person();
  await g.addGoal(q, u, "2026-12-20", gym);
  await g.changeGoal(q, u, "2026-12-24", (await only(u, "2026-12-24")).id, { ...gym, days: 0b0011111 });
  const now = await only(u, FRI);
  assert.equal(now.is_new, false);
  await g.changeGoal(q, u, FRI, now.id, { ...gym, days: 1 });
  assert.deepEqual(await titles(u, FRI), ["Gym"]);
  await g.removeGoal(q, u, FRI, (await only(u, FRI)).id);
  assert.deepEqual(await titles(u, FRI), ["Gym"]);
  assert.deepEqual(await titles(u, "2026-12-28"), [], "removing also drops the waiting change");
});

test("a new name shows at once", async () => {
  const u = await person();
  await g.addGoal(q, u, "2026-12-20", gym);
  await g.changeGoal(q, u, FRI, (await only(u, FRI)).id, { ...gym, title: "Swim" });
  assert.deepEqual([await titles(u, FRI), await titles(u, SAT)], [["Swim"], ["Swim"]]);
  assert.equal((await only(u, FRI)).next, null);
});

test("removing starts tomorrow, except for a goal made today", async () => {
  const u = await person();
  await g.addGoal(q, u, "2026-12-20", gym);
  await g.addGoal(q, u, FRI, study);
  for (const x of await g.myGoals(q, u, FRI)) await g.removeGoal(q, u, FRI, x.id);
  assert.deepEqual(await titles(u, FRI), ["Gym"]);
  assert.deepEqual(await titles(u, SAT), []);
  await g.keepGoal(q, u, FRI, (await only(u, FRI)).id);
  assert.deepEqual(await titles(u, SAT), ["Gym"]);
});

test("ticking works for today and yesterday, and can be undone", async () => {
  const u = await person();
  await g.addGoal(q, u, "2026-12-20", gym);
  const { id } = await only(u, FRI);
  assert.equal(await g.tick(q, u, FRI, FRI, id, true), true);
  assert.equal(await g.tick(q, u, FRI, FRI, id, true), true, "twice is fine");
  assert.equal(await g.tick(q, u, FRI, "2026-12-24", id, true), true);
  assert.equal(await g.tick(q, u, FRI, "2026-12-23", id, true), false, "older days are locked");
  assert.equal(await g.tick(q, u, FRI, SAT, id, true), false, "no ticking ahead");
  assert.equal((await g.dayItems(q, u, FRI))[0].done, true);
  await g.tick(q, u, FRI, FRI, id, false);
  assert.equal((await g.dayItems(q, u, FRI))[0].done, false);
});

test("study is done when the minutes reach the target", async () => {
  const u = await person();
  await g.addGoal(q, u, FRI, study);
  const { id } = await only(u, FRI);
  assert.equal(await g.tick(q, u, FRI, FRI, id, true), false, "study can't just be ticked");
  await g.addMinutes(q, u, FRI, FRI, id, 90);
  assert.equal((await g.dayItems(q, u, FRI))[0].done, false);
  await g.addMinutes(q, u, FRI, FRI, id, 30);
  assert.deepEqual((await g.dayItems(q, u, FRI))[0], { id, line: id, title: "Study", target_minutes: 120, minutes: 120, by_hand: 120, last: 30, done: true });
  await g.undoMinutes(q, u, FRI, FRI, id);
  assert.equal((await g.dayItems(q, u, FRI))[0].minutes, 90);
  assert.equal(await g.addMinutes(q, u, FRI, FRI, id, 5000), false);
  assert.equal(await g.addMinutes(q, u, FRI, FRI, id, -10), false);
});

test("nobody can touch someone else's goals", async () => {
  const a = await person(), b = await person();
  await g.addGoal(q, a, "2026-12-20", gym); await g.addGoal(q, a, "2026-12-20", study);
  for (const { id } of await g.myGoals(q, a, FRI)) {
    assert.equal(await g.changeGoal(q, b, FRI, id, { ...gym, title: "Hacked" }), false);
    assert.equal(await g.removeGoal(q, b, FRI, id), false);
    assert.equal(await g.keepGoal(q, b, FRI, id), false);
    assert.equal(await g.tick(q, b, FRI, FRI, id, true), false);
    assert.equal(await g.addMinutes(q, b, FRI, FRI, id, 10), false);
    assert.equal(await g.undoMinutes(q, b, FRI, FRI, id), false);
  }
  assert.deepEqual(await titles(a, SAT), ["Study", "Gym"]);
});

test("typed goals are checked, and there's a limit", async () => {
  assert.equal(typeof g.cleanGoal({ title: " ", days: [0], timed: false, minutes: 0 }), "string");
  assert.equal(typeof g.cleanGoal({ title: "x", days: [9], timed: false, minutes: 0 }), "string");
  assert.equal(typeof g.cleanGoal({ title: "x", days: [0], timed: true, minutes: NaN }), "string");
  assert.deepEqual(g.cleanGoal({ title: " Gym  day ", days: [0, 2, 2], timed: false, minutes: 9 }), { title: "Gym day", days: 5, targetMinutes: null, sees: undefined });
  const u = await person();
  for (let i = 0; i < g.MOST_GOALS; i++) assert.equal(await g.addGoal(q, u, FRI, gym), true);
  assert.equal(await g.addGoal(q, u, FRI, gym), false);
});

test("only the group's runner can remove someone, and it removes everything of theirs", async () => {
  const boss = await person(true), a = await person(), b = await person();
  await g.addGoal(q, a, FRI, gym); await g.tick(q, a, FRI, FRI, (await only(a, FRI)).id, true);
  const token = await startLogin(q, a);
  assert.equal(await removePerson(q, b, a), false);
  assert.equal(await removePerson(q, boss, boss), false);
  assert.equal(await removePerson(q, boss, a), true);
  assert.equal(await personFor(q, token), null, "signed out at once");
  assert.equal((await g.myGoals(q, a, FRI)).length, 0);
});
