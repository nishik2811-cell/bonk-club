import assert from "node:assert/strict";
import { before, test } from "node:test";
import { localDb, type Query } from "../lib/db.ts";
import * as a from "../lib/auth.ts";
import * as f from "../lib/friends.ts";
import * as g from "../lib/goals.ts";
import * as gr from "../lib/groups.ts";
import { pictureBy } from "../lib/picture.ts";
import { progress } from "../lib/progress.ts";
import { stats } from "../lib/stats.ts";

let q: Query, n = 0;
before(async () => { q = await localDb(); });
const DAY = new Date().toISOString().slice(0, 10), NOON = new Date(DAY + "T12:00:00Z");
// Everyone studies 30 minutes of something friends may see, and 10 of something private.
async function person() {
  const id = String(await a.register(q, { name: `P${++n}`, email: `g${n}@secret.example`, password: "test horse 42", timeZone: "UTC" }));
  await q("update users set email_verified_at = now() where id = $1", [id]);
  for (const [title, sees, m] of [["Maths", "friends", 30], ["Secret", "me", 10]] as const) {
    await g.addGoal(q, id, DAY, { title, days: 127, targetMinutes: 60, sees });
    await g.addMinutes(q, id, DAY, DAY, (await g.myGoals(q, id, DAY)).find((x) => x.title === title)!.id, m);
  }
  return id;
}
const befriend = async (x: string, y: string) => { await f.ask(q, x, y); await f.accept(q, y, x); };
const sees = async (me: string, them: string) => ({
  minutes: (await stats(q, me, [them], "UTC", 7, NOON)).scores[0]?.minutes ?? null, week: (await progress(q, me, [them], "UTC", NOON))[0].minutes,
  goals: (await g.dayItems(q, them, DAY, me)).map((i) => i.title) });
const NOTHING = { minutes: null, week: 0, goals: [] }, FRIENDLY = { minutes: 30, week: 30, goals: ["Maths"] };
// x runs it and is friends with both; y and z don't know each other.
async function trio() { const [x, y, z] = [await person(), await person(), await person()]; await befriend(x, y); await befriend(x, z); return { x, y, z, id: (await gr.makeGroup(q, x, "Exam squad", [y, z]))! }; }

test("people who aren't friends see each other's progress once both have joined, and never what's private", async () => {
  const { y, z, id } = await trio();
  assert.deepEqual([await sees(y, z), await sees(z, y)], [NOTHING, NOTHING], "asked in, neither has joined");
  assert.equal(await gr.join(q, y, id), true);
  assert.deepEqual([await sees(y, z), await sees(z, y)], [NOTHING, NOTHING], "only one has joined");
  assert.equal(await gr.join(q, z, id), true);
  assert.deepEqual([await sees(y, z), await sees(z, y)], [FRIENDLY, FRIENDLY]);
  await q("update users set sees = 'me' where id = $1", [z]);
  assert.deepEqual([(await sees(y, z)).minutes, (await sees(y, z)).week], [null, 0], "someone who keeps their hours private keeps them private here too");
});
test("leaving or being taken out ends it at once", async () => {
  const { x, y, z, id } = await trio();
  await gr.join(q, y, id); await gr.join(q, z, id);
  await gr.takeOut(q, y, id, z);
  assert.deepEqual(await sees(y, z), FRIENDLY, "only whoever runs it can take people out");
  await gr.takeOut(q, x, id, z);
  assert.deepEqual([await sees(y, z), await sees(z, y), await gr.groupFor(q, z, id)], [NOTHING, NOTHING, null]);
  assert.deepEqual(await sees(x, z), FRIENDLY, "they're still friends");
  await gr.leave(q, y, id);
  assert.equal(await gr.groupFor(q, y, id), null);
});
test("a group doesn't make anyone friends: no hits, no stories", async () => {
  const { x, y, z, id } = await trio();
  await gr.join(q, y, id); await gr.join(q, z, id);
  assert.deepEqual(await f.friendIds(q, y), [x]);
  assert.deepEqual((await f.friendsNow(q, y, "UTC", NOON)).map((p) => p.id), [x]);
  assert.equal(await f.hit(q, y, "UTC", z, "bonk", NOON), "gone");
  const { people } = (await gr.groupFor(q, y, id))!;
  assert.deepEqual(people.map((p) => [p.id, p.link]), [[x, "friend"], [y, "you"], [z, "none"]]);
});
test("outsiders and people still deciding can't open it, join it, or bring people in", async () => {
  const { x, y, z, id } = await trio(), out = await person(), pal = await person();
  await befriend(out, pal); await befriend(y, pal);
  await gr.join(q, y, id);
  assert.deepEqual([await gr.groupFor(q, out, id), await gr.groupFor(q, z, id)], [null, null]);
  assert.equal(await gr.join(q, out, id), false);
  await gr.askIn(q, out, id, [pal]); await gr.askIn(q, y, id, [pal]); await gr.askIn(q, x, id, [out]);
  assert.equal((await gr.groupFor(q, x, id))!.people.length, 3, "only whoever runs it, and only their own friends");
  assert.deepEqual((await gr.myGroups(q, z)).map((r) => [r.joined, r.people.length]), [[false, 2]]);
  assert.equal((await f.waiting(q, z)).asks, 1);
  await gr.leave(q, z, id);
  assert.equal((await f.waiting(q, z)).asks, 0, "saying no");
});
test("when whoever runs it leaves, the next one does; when nobody's left, it's gone", async () => {
  const { x, y, z, id } = await trio();
  await gr.join(q, y, id);
  assert.deepEqual([(await gr.groupFor(q, x, id))!.runs, (await gr.groupFor(q, y, id))!.runs], [true, false]);
  await gr.leave(q, x, id);
  assert.equal((await gr.groupFor(q, y, id))!.runs, true);
  await gr.leave(q, y, id);
  assert.equal((await q("select 1 from study_groups where id = $1", [id])).length, 0);
  assert.deepEqual(await gr.myGroups(q, z), []);
  assert.equal(await gr.join(q, z, id), false);
});
test("points: hours, finished days, and a streak up to a week", () => {
  assert.equal(gr.pointsFor(575, 4, 9), 95 + 40 + 7);
  assert.equal(gr.pointsFor(5, 0, 0), 0);
  assert.ok(gr.pointsFor(5 * 60, 5, 5) > gr.pointsFor(9 * 60, 1, 1), "an hour every day beats nine hours once");
  const s = (id: string, minutes: number, done = 0) => ({ id, name: id, minutes, byHand: 0, done });
  assert.deepEqual(gr.rankThem([s("c", 60), s("b", 120), s("a", 0, 1), s("d", 0)], new Map()).map((p) => [p.id, p.rank]), [["b", 1], ["a", 2], ["c", 2], ["d", 4]]);
});
test("everyone in a group gets the same ranking, whatever's private", async () => {
  const { x, y, z, id } = await trio(), ids = [x, y, z];
  await gr.join(q, y, id); await gr.join(q, z, id);
  await g.addMinutes(q, x, DAY, DAY, (await g.myGoals(q, x, DAY)).find((i) => i.title === "Secret")!.id, 300); // only x knows
  await g.addMinutes(q, y, DAY, DAY, (await g.myGoals(q, y, DAY)).find((i) => i.title === "Maths")!.id, 60);
  const table = async (me: string) => { const streaks = new Map((await gr.groupProgress(q, me, ids, "UTC", NOON)).map((p) => [p.id, p.streak])); return gr.rankThem((await gr.groupStats(q, me, ids, "UTC", gr.daysThisWeek("UTC", NOON), NOON)).scores, streaks).map(({ name, ...p }) => p); };
  const mine = await table(x);
  assert.deepEqual([mine[0].id, mine[0].minutes, mine[0].full, mine[0].streak, mine[0].points], [y, 90, 1, 1, 26]);
  assert.deepEqual([await table(y), await table(z)], [mine, mine]);
  await q("update users set sees = 'me' where id = $1", [x]);
  for (const me of ids) assert.deepEqual((await table(me)).map((p) => p.id), [y, z], "hours kept private means not in the ranking, for them either");
});
test("a group holds eight, and a person ten groups", async () => {
  const x = await person(), pals: string[] = [];
  for (let i = 0; i < 9; i++) { pals.push(await person()); await befriend(x, pals[i]); }
  const id = (await gr.makeGroup(q, x, "Big", pals.slice(0, 5)))!;
  await gr.askIn(q, x, id, pals); await gr.askIn(q, x, id, pals);
  assert.equal((await gr.groupFor(q, x, id))!.people.length, gr.MOST_PEOPLE);
  assert.equal((await gr.groupFor(q, x, (await gr.makeGroup(q, x, "All", pals))!))!.people.length, gr.MOST_PEOPLE);
  for (let i = 2; i < gr.MOST_GROUPS; i++) assert.ok(await gr.makeGroup(q, x, "More", []));
  assert.equal(await gr.makeGroup(q, x, "One too many", []), null);
});
test("a group's years: everyone's, the same for each of them, without private things", async () => {
  const { x, y, z, id } = await trio(); await gr.join(q, y, id);
  const last = async (me: string, ids: string[]) => Object.fromEntries(Object.entries(await gr.groupYear(q, me, ids, "UTC", NOON)).map(([who, s]) => [who, s.at(-1)!.minutes]));
  assert.deepEqual(await last(x, [x, y]), { [x]: 30, [y]: 30 }); assert.deepEqual(await last(y, [x, y]), { [x]: 30, [y]: 30 });
  await gr.join(q, z, id); assert.deepEqual(await last(z, [x, y, z]), { [x]: 30, [y]: 30, [z]: 30 }); // y and z aren't friends
  await q("update users set sees = 'me' where id = $1", [y]); assert.deepEqual(Object.keys(await last(x, [x, y, z])).sort(), [x, z].sort());
});

test("whoever runs a group can delete it for everyone, and nobody else can", async () => {
  const { x, y, id } = await trio(), z = await person(); await gr.join(q, y, id);
  await gr.removeGroup(q, y, id); await gr.removeGroup(q, z, id); assert.equal((await gr.myGroups(q, y)).length, 1);
  await gr.removeGroup(q, x, id); assert.deepEqual([await gr.myGroups(q, x), await gr.myGroups(q, y)], [[], []]);
});
test("admins: made by whoever runs it, they ask people in and take members out, but not each other", async () => {
  const { x, y, z, id } = await trio(), pal = await person(), role = async (who: string) => (await gr.groupFor(q, x, id))!.people.find((p) => p.id === who)?.role; await befriend(y, pal);
  await gr.setAdmin(q, x, id, y, true); assert.equal(await role(y), null, "has to join first");
  await gr.join(q, y, id); await gr.join(q, z, id); await gr.setAdmin(q, y, id, y, true); await gr.setAdmin(q, y, id, z, true); assert.deepEqual([await role(x), await role(y), await role(z)], ["runs", null, null]);
  await gr.setAdmin(q, x, id, y, true); const mine = (await gr.groupFor(q, y, id))!; assert.deepEqual([mine.runs, mine.owns, mine.may_add, await role(x), await role(y)], [true, false, true, "runs", "admin"]);
  await gr.askIn(q, y, id, [pal]); assert.equal((await gr.groupFor(q, x, id))!.people.length, 4); await gr.takeOut(q, y, id, pal);
  await gr.setAdmin(q, y, id, z, true); await gr.takeOut(q, y, id, x); await gr.removeGroup(q, y, id); assert.deepEqual([await role(x), await role(y), await role(z)], ["runs", "admin", null], "an admin can't do these");
  await gr.setAdmin(q, x, id, z, true); await gr.takeOut(q, y, id, z); assert.equal(await role(z), "admin"); await gr.setAdmin(q, x, id, z, false); await gr.takeOut(q, y, id, z); assert.equal(await role(z), undefined);
  await gr.leave(q, x, id); assert.equal((await gr.groupFor(q, y, id))!.owns, true, "the admin takes over");
});
test("whoever took over stays in charge when they make someone who joined earlier an admin", async () => {
  const { x, y, z, id } = await trio(); await gr.join(q, y, id); await q("update group_members set joined_at = joined_at - interval '1 hour' where user_id = $1", [y]); await gr.join(q, z, id);
  await gr.setAdmin(q, x, id, z, true); await gr.leave(q, x, id); assert.equal((await gr.groupFor(q, z, id))!.owns, true);
  await gr.setAdmin(q, z, id, y, true); assert.deepEqual([(await gr.groupFor(q, z, id))!.owns, (await gr.groupFor(q, y, id))!.owns], [true, false]);
  await q("update group_members set role = 0"); assert.equal((await gr.groupFor(q, y, id))!.owns, true, "a group from before admins: whoever joined first");
  await gr.setAdmin(q, y, id, z, true); assert.equal((await gr.groupFor(q, y, id))!.owns, true);
});
test("name, icon and who can add people are for admins, and everyone can add if they say so", async () => {
  const { x, y, id } = await trio(), pal = await person(), out = await person(); await befriend(y, pal); await befriend(out, pal); await gr.join(q, y, id);
  assert.equal(await gr.saveGroup(q, y, id, "Mine now", "all"), false); await gr.askIn(q, y, id, [pal]); assert.equal((await gr.groupFor(q, x, id))!.people.length, 3);
  assert.equal(await gr.saveGroup(q, x, id, "Finals", "all"), true); const now = (await gr.groupFor(q, y, id))!; assert.deepEqual([now.name, now.may_add, now.runs], ["Finals", true, false]);
  await gr.askIn(q, out, id, [pal]); assert.equal((await gr.groupFor(q, x, id))!.people.length, 3, "not from outside"); await gr.askIn(q, y, id, [pal]); assert.equal((await gr.groupFor(q, x, id))!.people.length, 4);
  await gr.takeOut(q, y, id, pal); assert.equal((await gr.groupFor(q, x, id))!.people.length, 4, "adding isn't removing");
  const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 1, 64, 1, 64, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual([await gr.saveIcon(q, y, id, jpg), await gr.saveIcon(q, x, id, Uint8Array.from([1, 2, 3])), await gr.saveIcon(q, x, id, jpg)], [false, false, true]);
  const key = (await gr.myGroups(q, y))[0].picture!; assert.deepEqual(new Uint8Array((await pictureBy(q, key))!), jpg); await gr.saveIcon(q, x, id, null); assert.equal(await pictureBy(q, key), undefined);
});
