import assert from "node:assert/strict";
import { before, test } from "node:test";
import { localDb, type Query } from "../lib/db.ts";
import * as g from "../lib/goals.ts";
import { progress } from "../lib/progress.ts";
import * as t from "../lib/timer.ts";

let q: Query, n = 0;
const DAY = "2026-12-25";
const all = async () => (await q("select id::text from users")).map((u) => u.id);
before(async () => { q = await localDb(); });
async function student(target = 60) {
  const u = String((await q("insert into users (name, email, email_verified_at) values ('T', $1, now()) returning id", [`t${++n}@example.com`]))[0].id);
  await g.addGoal(q, u, DAY, { title: "Study", days: 127, targetMinutes: target });
  return { u, goal: (await g.myGoals(q, u, DAY))[0].id };
}
// Moves this person's rounds into the past, which is the same as time going by.
const pass = (u: string, minutes: number) => q("update sessions set started_at = started_at - make_interval(secs => $2), paused_at = paused_at - make_interval(secs => $2), ended_at = ended_at - make_interval(secs => $2) where user_id = $1", [u, Math.round(minutes * 60)]);
const state = async (u: string) => (await t.timerNow(q, u)).timer;
const minutes = async (u: string) => (await g.dayItems(q, u, DAY))[0].minutes;

test("a round, a break, then it waits for you", async () => {
  const { u, goal } = await student();
  assert.equal(await state(u), null);
  assert.equal(await t.startRound(q, u, DAY, goal, " Physics "), true);
  let s = (await state(u))!;
  assert.deepEqual([s.state, s.subject, s.round, s.length], ["studying", "Physics", 1, 25 * 60e3]);
  await pass(u, 10); assert.equal(await minutes(u), 10);
  await pass(u, 16); s = (await state(u))!;
  assert.deepEqual([s.state, s.length], ["break", 5 * 60e3]);
  await pass(u, 5); assert.equal((await state(u))!.state, "ready");
  assert.equal(await minutes(u), 25, "breaks and waiting don't count");
});

test("a forgotten timer is worth one round, no more", async () => {
  const { u, goal } = await student();
  await t.startRound(q, u, DAY, goal, "");
  await pass(u, 9 * 60);
  assert.equal(await minutes(u), 25);
  assert.equal(await state(u), null);
  await t.startRound(q, u, DAY, goal, "");
  assert.equal((await state(u))!.round, 1, "a new sitting starts at round 1");
});

test("pausing stops the count, and ending early keeps what was done", async () => {
  const { u, goal } = await student();
  await t.startRound(q, u, DAY, goal, "");
  await pass(u, 6); await t.pauseRound(q, u);
  await pass(u, 40);
  assert.equal(await minutes(u), 6);
  const s = (await state(u))!;
  assert.equal(s.state, "paused"); assert.equal(Math.round(s.endsAt / 60e3), 19);
  await t.resumeRound(q, u); await pass(u, 4);
  assert.equal(await minutes(u), 10);
  await t.pauseRound(q, u); await pass(u, 5); await t.endRound(q, u); await pass(u, 30);
  assert.equal(await minutes(u), 10);
  assert.equal(await state(u), null);
});

test("the long break comes after the fourth round", async () => {
  const { u, goal } = await student(240);
  for (let r = 1; r <= 4; r++) { assert.equal(await t.startRound(q, u, DAY, goal, ""), true); assert.equal((await state(u))!.round, r); await pass(u, 25); assert.equal((await state(u))!.length, (r === 4 ? 15 : 5) * 60e3); }
  assert.equal((await state(u))!.next, 1);
  assert.equal(await minutes(u), 100);
});

test("two taps at once start one round", async () => {
  const { u, goal } = await student();
  const made = await Promise.all([1, 2, 3].map(() => t.startRound(q, u, DAY, goal, "")));
  assert.equal(made.filter(Boolean).length, 1);
  assert.equal(await t.startRound(q, u, DAY, goal, ""), false, "not while one is going");
});

test("the break can be skipped, or be the end of it", async () => {
  const { u, goal } = await student();
  await t.startRound(q, u, DAY, goal, ""); await pass(u, 25);
  assert.equal(await t.startRound(q, u, DAY, goal, ""), true);
  assert.equal((await state(u))!.round, 2);
  await pass(u, 25); await t.stopRounds(q, u);
  assert.equal(await state(u), null);
  assert.equal(await minutes(u), 50);
});

test("study ticks itself off, and adds up with minutes typed in", async () => {
  const { u, goal } = await student(30);
  await t.startRound(q, u, DAY, goal, ""); await pass(u, 25);
  assert.equal((await g.dayItems(q, u, DAY))[0].done, false);
  await g.addMinutes(q, u, DAY, DAY, goal, 5);
  const [i] = await g.dayItems(q, u, DAY);
  assert.deepEqual([i.done, i.minutes, i.by_hand], [true, 30, 5]);
  const me = (await progress(q, u, await all(), "UTC", new Date(DAY + "T12:00:00Z"))).find((p) => p.id === u)!;
  assert.deepEqual([me.streak, me.minutes], [1, 30]);
  await g.undoMinutes(q, u, DAY, DAY, goal);
  assert.equal(await minutes(u), 25, "the newest goes first");
  assert.equal((await g.dayItems(q, u, DAY))[0].last, 0); assert.equal(await g.undoMinutes(q, u, DAY, DAY, goal), false, "the clock is still on this round");
  await t.stopRounds(q, u); assert.equal((await g.dayItems(q, u, DAY))[0].last, 25);
  const other = await student(30); assert.equal(await g.undoMinutes(q, other.u, DAY, DAY, goal), false, "not someone else's");
  assert.equal(await g.undoMinutes(q, u, DAY, DAY, goal), true); assert.equal(await minutes(u), 0);
});

test("only your own study goals can be timed, with your own lengths", async () => {
  const a = await student(), b = await student();
  assert.equal(await t.startRound(q, b.u, DAY, a.goal, ""), false);
  await g.addGoal(q, a.u, DAY, { title: "Gym", days: 127, targetMinutes: null });
  assert.equal(await t.setLengths(q, a.u, { focus: 50, rest: 10, long: 20 }), true);
  assert.equal(await t.setLengths(q, a.u, { focus: 0, rest: 10, long: 20 }), false);
  await t.startRound(q, a.u, DAY, a.goal, "");
  assert.equal((await state(a.u))!.length, 50 * 60e3);
  await t.pauseRound(q, b.u); await t.endRound(q, b.u);
  assert.equal((await state(a.u))!.state, "studying", "nobody else can stop it");
});
test("started new, a round is New session 1, and any round can be renamed", async () => {
  const { u, goal } = await student(), names = async () => (await t.todaysRounds(q, u, DAY)).map((r) => r.subject);
  await g.addGoal(q, u, DAY, { title: "Gym", days: 127, targetMinutes: null }); const gym = (await g.myGoals(q, u, DAY)).find((x) => x.title === "Gym")!.id;
  await t.startFrom(q, u, DAY, goal); await t.endRound(q, u); await pass(u, 5);
  await t.startFrom(q, u, DAY); await t.endRound(q, u); await pass(u, 5); // Resume previous is the same session
  await t.startFrom(q, u, DAY, goal); await t.endRound(q, u); await pass(u, 5);
  await t.startFrom(q, u, DAY, gym); await t.endRound(q, u); await pass(u, 5);
  await t.startRound(q, u, DAY, goal, "French"); await t.endRound(q, u); await pass(u, 5); await t.startRound(q, u, DAY, goal, "French"); await t.endRound(q, u);
  assert.deepEqual(await names(), ["French", "French", "Gym", "New session 2", "New session 1", "New session 1"]);
  const ids = (await t.todaysRounds(q, u, DAY)).map((r) => r.id);
  assert.equal(await t.renameRound(q, u, DAY, ids[5], "  Optics "), true); assert.equal(await t.renameRound(q, u, DAY, ids[0], "Verbs"), true); assert.equal(await t.renameRound(q, u, DAY, ids[2], "Legs"), true);
  assert.deepEqual(await names(), ["Verbs", "French", "Legs", "New session 2", "Optics", "Optics"], "one session together, others one at a time");
  assert.equal(await t.renameRound(q, u, DAY, ids[0], "  "), false); assert.equal(await t.renameRound(q, (await student()).u, DAY, ids[0], "Mine"), false, "nobody else's");
  await t.startFrom(q, u, DAY, goal); assert.equal((await names())[0], "New session 3");
});
test("a focus session can be for anything, and only you see what it is without a goal", async () => {
  const { u, goal } = await student(), friend = await student();
  await q("update users set sees = 'everyone' where id = $1", [u]).catch(() => {});
  assert.equal(await t.newName(q, u, DAY, ""), "New session 1");
  assert.equal(await t.startRound(q, u, DAY, "", "Edit my video"), true); assert.equal(await t.startRound(q, u, DAY, "", "Two at once"), false);
  let s = (await state(u))!; assert.deepEqual([s.state, s.goal_id, s.subject, s.study], ["studying", null, "Edit my video", false]);
  const [seen] = await t.timersNow(q, friend.u, [u]); assert.deepEqual([seen.timer!.state, seen.timer!.subject], ["studying", ""], "a friend sees no name");
  await t.endRound(q, u); await pass(u, 10); assert.equal(await t.lastLoose(q, u, DAY), "Edit my video");
  await t.startFrom(q, u, DAY); s = (await state(u))!; assert.deepEqual([s.goal_id, s.subject], [null, "Edit my video"], "Resume previous goes back to it"); await t.endRound(q, u);
  const [last] = await t.todaysRounds(q, u, DAY); assert.equal(last.line, null);
  assert.equal(await t.renameRound(q, u, DAY, last.id, "Optics", friend.goal), false, "not someone else's goal");
  assert.equal(await t.renameRound(q, u, DAY, last.id, "Optics", goal), true); let now = (await t.todaysRounds(q, u, DAY))[0]; assert.deepEqual([now.subject, now.line, now.study], ["Optics", goal, true], "it can count towards a goal after all");
  assert.equal(await t.lastLoose(q, u, DAY), null);
  assert.equal(await t.renameRound(q, u, DAY, last.id, "Optics", ""), true); assert.equal((await t.todaysRounds(q, u, DAY))[0].line, null);
});
test("the notch's Start carries on with what was studied last", async () => {
  const { u, goal } = await student();
  await g.addGoal(q, u, DAY, { title: "Exam", days: 127, targetMinutes: 90 }); await g.addGoal(q, u, DAY, { title: "Gym", days: 127, targetMinutes: null });
  const exam = (await g.myGoals(q, u, DAY)).find((x) => x.title === "Exam")!.id;
  await t.startFrom(q, u, DAY); assert.equal((await state(u))!.goal_id, goal, "never studied: the first study goal");
  await t.endRound(q, u); await pass(u, 5); await t.startRound(q, u, DAY, exam, "Optics"); await t.endRound(q, u);
  await t.startFrom(q, u, DAY); let s = (await state(u))!; assert.deepEqual([s.state, s.goal_id, s.subject], ["studying", exam, "Optics"]);
  await t.startFrom(q, u, DAY); assert.equal((await state(u))!.round, s.round, "a second press changes nothing");
  await t.endRound(q, u); await t.startFrom(q, u, "2026-12-26"); s = (await state(u))!; assert.deepEqual([s.goal_id, s.subject], [exam, ""], "yesterday's subject isn't today's");
  await t.endRound(q, u); assert.deepEqual((await t.studyGoals(q, u, DAY)).map((x) => [x.title, x.studied]), [["Exam", true], ["Study", true], ["Gym", false]], "the last one first, then study goals");
  await t.startFrom(q, u, DAY, goal); assert.equal((await state(u))!.goal_id, goal, "or the one that was picked"); await t.endRound(q, u);
  const theirs = await student(); await t.startFrom(q, theirs.u, DAY, goal); assert.equal(await state(theirs.u), null, "never someone else's");
  const other = String((await q("insert into users (name, email, email_verified_at) values ('T', 'none@example.com', now()) returning id"))[0].id);
  await t.startFrom(q, other, DAY); assert.equal(await state(other), null, "no study goal: nothing starts");
});
test("a goal that's ticked off can be timed too, and that never counts as study", async () => {
  const { u, goal } = await student(); await g.addGoal(q, u, DAY, { title: "Gym", days: 127, targetMinutes: null });
  const gym = (await g.myGoals(q, u, DAY)).find((x) => x.title === "Gym")!.id;
  assert.equal(await t.startRound(q, u, DAY, gym, ""), true); let s = (await state(u))!; assert.deepEqual([s.subject, s.study], ["Gym", false]);
  await pass(u, 20); await t.endRound(q, u);
  const items = async () => Object.fromEntries((await g.dayItems(q, u, DAY)).map((i) => [i.title, [i.minutes, i.done]]));
  assert.deepEqual((await items()).Gym, [20, false], "the time shows, and ticking it off is still up to you");
  const studied = async () => Number((await q("select coalesce(sum(seconds), 0) / 60 as n from studied s join goals g on g.id = s.goal_id where g.user_id = $1", [u]))[0].n);
  assert.equal(await studied(), 0); await t.startRound(q, u, DAY, goal, "Maths"); assert.equal((await state(u))!.study, true); await pass(u, 10); await t.endRound(q, u); assert.equal(await studied(), 10);
  await t.startRound(q, u, DAY, gym, ""); await t.endRound(q, u); await t.startFrom(q, u, DAY); s = (await state(u))!; assert.equal(s.goal_id, gym, "Resume previous goes back to it");
});

test("a round can be deleted, by the person it belongs to, and its time goes with it", async () => {
  const { u, goal } = await student(), other = await student(), long = "Relation design and functional dependency, normal forms";
  await t.startRound(q, u, DAY, goal, long); await pass(u, 25); const [r] = await t.todaysRounds(q, u, DAY); assert.equal(r.subject, long);
  assert.equal(await t.removeRound(q, other.u, DAY, r.id), false); assert.equal((await t.todaysRounds(q, u, DAY)).length, 1);
  assert.equal(await t.removeRound(q, u, DAY, r.id), true); assert.deepEqual(await t.todaysRounds(q, u, DAY), []);
});
