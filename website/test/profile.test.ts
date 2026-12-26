import assert from "node:assert/strict";
import { before, test } from "node:test";
import { localDb, type Query } from "../lib/db.ts";
import { addDays } from "../lib/days.ts";
import * as f from "../lib/friends.ts";
import * as g from "../lib/goals.ts";
import * as p from "../lib/profile.ts";
import * as a from "../lib/aims.ts";
import { progress } from "../lib/progress.ts";
import { stats, subjects, year } from "../lib/stats.ts";
import { timersNow } from "../lib/timer.ts";
const { cleanAim } = a;

let q: Query, n = 0;
before(async () => { q = await localDb(); });
const DAY = "2026-12-25", NOON = new Date(DAY + "T12:00:00Z"), day = (back: number) => addDays(DAY, -back);
const person = async (name = "T") => String((await q("insert into users (name, username, email, email_verified_at) values ($1, $2, $3, now()) returning id", [name, `u${++n}`, `p${n}@example.com`]))[0].id);
const goal = async (u: string, d: string, targetMinutes: number | null = null) => { await g.addGoal(q, u, d, { title: targetMinutes ? "Study" : "Gym", days: 127, targetMinutes }); return (await g.dayItems(q, u, d)).at(-1)!.id; };
const tick = async (u: string, id: string, ...back: number[]) => { for (const b of back) await g.tick(q, u, day(b), day(b), id, true); };
const round = (u: string, id: string, d: string, at = "10:00", minutes = 25, subject: string | null = null) =>
  q("insert into sessions (goal_id, user_id, day, subject, round, planned_minutes, started_at, ended_at) values ($1, $2, $3::date, $6, 1, $5, ($3 || ' ' || $4)::timestamptz, ($3 || ' ' || $4)::timestamptz + make_interval(mins => $5))", [id, u, d, at, minutes, subject]);
const befriend = async (x: string, y: string) => { await f.ask(q, x, y); await f.accept(q, y, x); };

test("the best streak outlives the current one", async () => {
  const u = await person(), id = await goal(u, day(9));
  await tick(u, id, 9, 8, 7, 6, 4, 3, 1, 0); // missed 5 and 2
  const x = await p.facts(q, u, "UTC", NOON);
  assert.deepEqual([x.best, x.streak, x.days, x.done_today], [4, 2, 8, true]);
  const none = await p.facts(q, await person(), "UTC", NOON);
  assert.deepEqual(none, { best: 0, streak: 0, days: 0, done_today: false, minutes: 0, longest: 0, rounds: 0, early: false, friends: 0, today: 0 });
});
test("badges come from the timer, not from typed minutes, and stay once earned", async () => {
  const u = await person(), id = await goal(u, day(1), 60);
  await g.addMinutes(q, u, DAY, DAY, id, 900);
  let x = await p.facts(q, u, "UTC", NOON);
  assert.deepEqual([x.minutes, x.today], [0, 900]);
  for (const at of ["05:30", "08:00", "09:00", "10:00"]) await round(u, id, DAY, at);
  await p.award(q, u, x = await p.facts(q, u, "UTC", NOON));
  assert.deepEqual([x.rounds, x.early, x.minutes, x.longest], [4, true, 100, 100]);
  const got = async () => (await p.badgesOf(q, u)).map((b) => b.badge).sort();
  assert.deepEqual(await got(), ["early", "first-day", "rounds-4"]);
  await q("delete from sessions where user_id = $1", [u]);
  await p.award(q, u, await p.facts(q, u, "UTC", NOON));
  assert.deepEqual(await got(), ["early", "first-day", "rounds-4"]);
});
test("a round cut short earns no round badges", async () => {
  const u = await person(), id = await goal(u, DAY, 60);
  await round(u, id, DAY, "05:30");
  await q("update sessions set ended_at = started_at + interval '20 minutes' where user_id = $1", [u]);
  const x = await p.facts(q, u, "UTC", NOON);
  assert.deepEqual([x.rounds, x.early, x.minutes], [0, false, 20]);
});
test("only true things can be shared", async () => {
  const u = await person(), id = await goal(u, day(1));
  assert.deepEqual(p.offers(await p.facts(q, u, "UTC", NOON), []), []);
  await tick(u, id, 1, 0);
  assert.deepEqual(p.offers(await p.facts(q, u, "UTC", NOON), ["first-day", "made-up"]).map((o) => o.title), ["Finished everything today", "2-day streak", "Earned “First full day”"]);
});
test("stories reach friends only, for a day, and only the owner sees who looked", async () => {
  const x = await person("X"), y = await person("Y"), stranger = await person("S");
  await befriend(x, y);
  await p.share(q, x, { kind: "day", title: "Finished everything today" }, "  so\u0000  tired ");
  await p.share(q, x, { kind: "day", title: "Finished everything today" }, "second try");
  assert.deepEqual((await p.rings(q, y)).map((r) => [r.name, r.fresh, r.stories.map((s) => s.caption)]), [["X", true, ["second try"]]]);
  assert.deepEqual(await p.rings(q, stranger), []);
  const id = (await p.rings(q, y))[0].stories[0].id;
  await p.sawStory(q, stranger, id); await p.sawStory(q, y, id); await p.sawStory(q, y, id);
  assert.equal((await p.rings(q, y))[0].fresh, false);
  assert.deepEqual((await p.rings(q, x))[0].stories[0].by, ["Y"]);
  assert.deepEqual((await p.rings(q, y))[0].stories[0].by, []);
  await p.unshare(q, y, id);
  assert.equal((await p.rings(q, x)).length, 1, "you can't take down someone else's");
  await q("update stories set created_at = now() - interval '25 hours'");
  assert.deepEqual(await p.rings(q, y), []);
});
test("what is private stays private, everywhere", async () => {
  const [x, friend, stranger] = [await person("A"), await person("B"), await person("C")];
  await befriend(x, friend);
  for (const sees of ["friends", "me", "everyone"] as const) await g.addGoal(q, x, day(3), { title: sees, days: 127, targetMinutes: 60, sees });
  const mine = await g.dayItems(q, x, DAY);
  for (const i of mine) await round(x, i.id, day(1), "10:00", 60, `about ${i.title}`);
  const titles = async (v: string) => (await g.dayItems(q, x, DAY, v)).map((i) => i.title).sort();
  assert.deepEqual([await titles(x), await titles(friend), await titles(stranger)], [["everyone", "friends", "me"], ["everyone", "friends"], ["everyone"]]);
  const seen = async (v: string) => [(await p.facts(q, x, "UTC", NOON, v)).minutes, (await progress(q, v, [x], "UTC", NOON))[0].minutes, (await stats(q, v, [x], "UTC", 7, NOON)).scores[0]?.minutes];
  assert.deepEqual([await seen(x), await seen(friend), await seen(stranger)], [[180, 180, 180], [120, 120, 120], [60, 0, undefined]]);
  const hidden = mine.find((i) => i.title === "me")!.id;
  await q("insert into sessions (goal_id, user_id, day, subject, round, planned_minutes, started_at, open) values ($1, $2, current_date, 'my secret', 1, 25, now(), true)", [hidden, x]);
  assert.deepEqual([(await timersNow(q, friend, [x]))[0].timer!.subject, (await timersNow(q, x, [x]))[0].timer!.subject], ["", "my secret"]);
  await q("update users set sees = 'me' where id = $1", [x]);
  const [now] = await progress(q, friend, [x], "UTC", NOON);
  assert.deepEqual([now.shows, now.minutes, now.streak, (await stats(q, friend, [x, friend], "UTC", 7, NOON)).scores.map((s) => s.name)], [false, 0, 0, ["B"]]);
  await g.changeGoal(q, x, DAY, mine.find((i) => i.title === "friends")!.id, { title: "friends", days: 1, targetMinutes: 30, sees: "me" });
  assert.deepEqual((await g.dayItems(q, x, addDays(DAY, 3), friend)).map((i) => i.title), ["everyone"]); // Monday: the changed version is private too
});
test("long-term goals: steps, hours, who sees them", async () => {
  const [x, friend, stranger] = [await person("A"), await person("B"), await person("C")];
  await befriend(x, friend);
  assert.equal(typeof cleanAim({ title: "Exam", endsOn: DAY, hours: null, sees: "me" }, DAY), "string");
  assert.equal(typeof cleanAim({ title: "Exam", endsOn: "2027-02-31", hours: null, sees: "me" }, DAY), "string");
  assert.equal(typeof cleanAim({ title: "Exam", endsOn: "2027-05-01", hours: NaN, sees: "me" }, DAY), "string");
  const aim = (title: string, hours: number | null, sees: "friends" | "me") => a.addAim(q, x, day(5), cleanAim({ title, endsOn: "2027-05-01", hours, sees }, DAY) as a.AimInput);
  await aim("Semester", null, "friends"); await aim("Study a lot", 10, "me");
  const study = await goal(x, day(9), 60); await round(x, study, day(2), "10:00", 90); await round(x, study, day(8), "10:00", 60); // the second is from before it began
  let [s, h] = await a.aimsOf(q, x, x);
  assert.deepEqual([h.minutes, a.partOf(h), a.partOf(s)], [90, 0.15, 0]);
  await a.addStep(q, x, s.id, "Chapter 1"); await a.addStep(q, x, s.id, "Chapter 2"); await a.addStep(q, friend, s.id, "not yours");
  [s] = await a.aimsOf(q, x, x);
  await a.tickStep(q, friend, s.steps[0].id, true); assert.equal((await a.aimsOf(q, x, x))[0].steps[0].done, false);
  await a.tickStep(q, x, s.steps[0].id, true);
  assert.equal(a.partOf((await a.aimsOf(q, x, x))[0]), 0.5);
  assert.deepEqual([(await a.aimsOf(q, x, friend)).map((v) => v.title), await a.aimsOf(q, x, stranger)], [["Semester"], []]);
  await a.removeAim(q, friend, s.id); await a.reachAim(q, friend, s.id, true); assert.equal((await a.aimsOf(q, x, x))[0].done, false);
  await a.reachAim(q, x, s.id, true);
  assert.deepEqual((await a.aimsOf(q, x, x)).map((v) => [v.title, v.done, v.fresh]), [["Study a lot", false, false], ["Semester", true, true]]);
});
test("the leaderboard ranks by study time, and equal times share a place", async () => {
  const [x, y, z] = [await person("A"), await person("B"), await person("C")];
  await befriend(x, y); await befriend(x, z);
  const [gx, gy, gz] = [await goal(x, day(20), 60), await goal(y, day(20), 60), await goal(z, day(20), 60)];
  await round(x, gx, day(2), "10:00", 60, "Physics"); await round(y, gy, day(1), "10:00", 90); await g.addMinutes(q, z, day(0), day(0), gz, 60); await round(x, gx, day(10), "10:00", 45, "physics");
  const s = await stats(q, x, [x, y, z], "UTC", 7, NOON);
  assert.deepEqual(s.scores.map((r) => [r.name, r.rank, r.minutes, r.byHand, r.done, r.total]), [["B", 1, 90, 0, 1, 6], ["A", 2, 60, 0, 1, 6], ["C", 2, 60, 60, 1, 7]]);
  assert.deepEqual(s.scores[1].daily, [0, 0, 0, 0, 60, 0, 0]);
  assert.deepEqual(await subjects(q, x, "UTC", 30, NOON), [{ name: "Physics", minutes: 105 }]);
});
test("the year: a square a day up to today, stronger for more study, and nobody else's private things", async () => {
  const [x, y] = [await person("A"), await person("B")];
  const study = await goal(x, day(20), 60), gym = await goal(x, day(20));
  await round(x, study, day(3), "10:00", 30); await round(x, study, day(2), "10:00", 250); await g.tick(q, x, day(1), day(1), gym, true); await g.tick(q, x, day(0), day(0), gym, true); await g.addMinutes(q, x, day(0), day(0), study, 60);
  const mine = (await year(q, x, [x], "UTC", NOON))[x];
  assert.deepEqual([mine.length % 7 || 7, new Date(mine[0].day).getUTCDay(), mine.at(-1)!.day], [(new Date(day(0)).getUTCDay() + 6) % 7 + 1, 1, day(0)]); assert(mine.length > 364);
  assert.deepEqual(mine.slice(-5).map((s) => [s.minutes, s.done, s.total, s.level]), [[0, 0, 2, 0], [30, 0, 2, 1], [250, 1, 2, 4], [0, 1, 2, 1], [60, 2, 2, 2]]);
  assert.equal((await year(q, y, [x], "UTC", NOON))[x]?.some((s) => s.level) ?? false, false); // not a friend
});
test("most bonked counts hits taken and given, in range, and not for people who hide", async () => {
  const [x, y, z] = [await person("A"), await person("B"), await person("C")];
  await befriend(x, y); await befriend(x, z);
  const poke = (from: string, to: string, back: number, kind: string) => q("insert into pokes (from_id, to_id, day, kind) values ($1, $2, $3::date, $4)", [from, to, day(back), kind]);
  await poke(x, y, 0, "bonk"); await poke(z, y, 1, "slipper"); await poke(z, y, 2, "bonk"); await poke(y, x, 6, "scratch"); await poke(y, x, 7, "scratch");
  const by = async (viewer: string) => Object.fromEntries((await stats(q, viewer, [x, y, z], "UTC", 7, NOON)).scores.map((s) => [s.name, [s.taken, s.given, s.hits]]));
  assert.deepEqual(await by(x), { A: [1, 1, { scratch: 1 }], B: [3, 1, { bonk: 2, slipper: 1 }], C: [0, 2, {}] });
  await q("update users set sees = 'me' where id = $1", [y]); assert.equal((await by(x)).B, undefined);
});
