import assert from "node:assert/strict";
import { afterEach, before, beforeEach, test } from "node:test";
import * as c from "../lib/calendar.ts";
import { localDb, type Query } from "../lib/db.ts";
import { addDays } from "../lib/days.ts";
import * as p from "../lib/plan.ts";
import * as ai from "../lib/planner.ts";

let q: Query, n = 0, asked: string[] = [], searched: string[] = [];
const real = globalThis.fetch, D = (k: number) => addDays("2026-12-21", k), T = D(0); // a Monday
before(async () => { q = await localDb(); });
beforeEach(() => {
  asked = []; searched = []; process.env.NVIDIA_API_KEY = "nv"; process.env.TAVILY_API_KEY = "tv";
  globalThis.fetch = (async (url: any, o: any) => {
    const b = JSON.parse(o.body);
    if (String(url).endsWith("/search")) { searched.push(b.query); return Response.json({ results: [{ title: "Syllabus", url: "https://uni.example/s", content: "Waves" }] }); }
    const ask: string = b.messages[1].content; asked.push(ask);
    // Answers out of order on purpose: only the subject's number says which exam a day is for.
    const days = [...ask.matchAll(/Subject (\d+): (.+?), exam.*?exactly (\d+) days/g)].reverse().flatMap(([, s, name, k]) => Array.from({ length: Number(k) }, (_, i) => ({ subject: s === "1" ? 1 : name, topic: `${name} ${i + 1}`, task: "Read", sources: [1] })));
    return Response.json({ choices: [{ message: { content: JSON.stringify({ note: "Good luck.", days }) } }] });
  }) as any;
});
afterEach(() => { globalThis.fetch = real; });
const person = async () => String((await q("insert into users (name, email, email_verified_at) values ('T', $1, now()) returning id", [`c${++n}@example.com`]))[0].id);
const exam = (u: string, subject: string, day: number, feel: c.Feel = 2, parts = "") => c.saveExam(q, u, T, null, { subject, day: D(day), at: "10:00", feel, parts, color: "blue" });
const want: p.PlanInput = { goal: "Study for my exams", level: "BSc", weeks: 2, days: 127, minutes: 120, exams: true };
async function plan(u: string, at = T) {
  const made = (await ai.askForPlan(q, u, want)) as { id: string }; await ai.draftPlan(q, made.id, want, { all: await ai.examsAhead(q, u, at), today: at });
  assert.equal(await p.usePlan(q, u, at, "me"), true); return now(u, at);
}
const now = async (u: string, at = T) => { await p.settle(q, u, at); return (await p.activePlan(q, u, at))!; };
const topics = async (u: string, at = T) => (await p.topicsOf(q, (await now(u, at)).id)).map((t) => t.topic);
const study = (u: string, day: string, minutes: number) => q("insert into sessions (goal_id, day, added_minutes) select id, $2::date, $3 from goals where user_id = $1 and target_minutes is not null and starts_on <= $2::date and ends_on >= $2::date", [u, day, minutes]);

test("every day goes to an exam that's still to come, the last one before it is its own, and hard ones get more", () => {
  const days = Array.from({ length: 14 }, (_, i) => D(i)), exams = [{ id: "a", day: D(10), share: 3 }, { id: "b", day: D(12), share: 1 }, { id: "c", day: D(14), share: 2 }], got = p.arrange(exams, days);
  assert.equal(got.length, 14);
  for (const e of exams) { assert.ok(got.every((id, i) => id !== e.id || days[i] < e.day)); assert.equal(got[days.indexOf(addDays(e.day, -1))], e.id); }
  const count = (id: string) => got.filter((x) => x === id).length;
  assert.ok(count("a") > count("c") && count("c") > count("b"), JSON.stringify(got));
  assert.deepEqual(p.arrange([{ id: "a", day: D(3), share: 1, most: 1 }], days), ["a"], "never more than there is, and nothing after the last exam");
});
test("an exam plan follows the dates, says what's hard, and starts out on pace", async () => {
  const u = await person(); await exam(u, "Maths", 5, 3, "integration"); await exam(u, "Physics", 9, 1);
  const x = await plan(u), t = await topics(u);
  assert.match(asked[0], /Maths, exam on 2026-12-26, finds it hard, especially integration/); assert.ok(searched.every((s) => s.startsWith("BSc ")));
  assert.deepEqual([x.count, x.ends_on, x.exams, p.pace(x, T).target, p.pace(x, T).fits], [9, D(8), true, 95, true]);
  assert.equal(p.paceText(x, T), "");
  assert.deepEqual(t.filter((s) => s.startsWith("Maths")), ["Maths 1", "Maths 2", "Maths 3", "Maths 4", "Maths 5"]); assert.ok(t.lastIndexOf("Maths 5") < 5);
  assert.deepEqual((await c.examsOf(q, u, T)).map((e) => [e.at, e.planned]), [["10:00", true], ["10:00", true]]);
  assert.ok((await c.entriesOf(q, u, "UTC", T, T, D(30))).some((e) => e.kind === "plan" && e.day === D(4) && e.title === "Maths 5" && e.color === "blue"));
});
test("falling behind asks for more before the next exam, not just before the last one", async () => {
  const u = await person(); await exam(u, "Maths", 4); await exam(u, "Physics", 14); await plan(u);
  const x = await now(u, D(1)); // nothing done on the first day: 4 topics in 3 days
  assert.ok(p.pace(x, D(1)).target >= 120); assert.equal(p.pace(x, D(1)).fits, false, "380 minutes don't fit in 3 days of 120");
  assert.equal(p.ways(x, D(1)).ends_on, null, "an exam can't be put off");
  assert.equal(await ai.startTrim(q, u, D(1)), true); await ai.trimPlan(q, u, D(1));
  const y = await now(u, D(1)); assert.deepEqual([y.count, y.trimming, p.pace(y, D(1)).fits, p.pace(y, D(1)).target], [13, false, true, 95]);
});
test("moving an exam moves its topics, and once it's over they go", async () => {
  const u = await person(); await exam(u, "Maths", 4); await exam(u, "Physics", 8); await plan(u);
  await study(u, T, 95);
  const [m, f] = await c.examsOf(q, u, T);
  await c.saveExam(q, u, T, f.id, { ...f, day: D(3) }); // now it's the first one
  let t = await topics(u), x = await now(u); const first = t[0];
  assert.equal(first, "Maths 1", "what's done stays put"); assert.equal(x.ends_on, D(3)); assert.equal(x.count, 8);
  assert.ok(t.lastIndexOf("Physics 4") < 7 && t.at(-1)!.startsWith("Maths"));
  x = await now(u, D(3)); t = await topics(u, D(3)); // Physics is today: its topics are gone
  assert.ok(t.every((s) => s.startsWith("Maths")), t.join()); assert.equal(p.pace(x, D(3)).days.length, 1);
  await c.removeExam(q, u, D(3), m.id); assert.equal(await p.activePlan(q, u, D(3)), undefined, "no exams left, so the plan is over");
  assert.equal((await q("select state from plans where user_id = $1", [u]))[0].state, "ended");
});
test("moved much earlier, an exam still has all its topics before it", async () => {
  const u = await person(); await exam(u, "Maths", 9, 3); await exam(u, "Physics", 13); await exam(u, "English", 16, 1); await plan(u);
  const e = (await c.examsOf(q, u, T))[2]; await c.saveExam(q, u, T, e.id, { ...e, day: D(4) });
  const x = await now(u), t = await topics(u), on = p.place(x, T); assert.equal(x.count, 16);
  for (const [name, day] of [["English", 4], ["Maths", 9], ["Physics", 13]] as const) assert.ok(on.every((o, i) => !t[i].startsWith(name) || (o.day && o.day < D(day))), `${name}: ${t.map((s, i) => `${s} ${on[i].day}`).join(", ")}`);
});
test("an exam added later is taken in without touching what's done", async () => {
  const u = await person(); await exam(u, "Maths", 6); await plan(u); await study(u, T, 95); await now(u, D(1));
  assert.equal(await ai.startTrim(q, u, D(1)), false, "nothing to change");
  await exam(u, "Biology", 10, 3); assert.equal((await c.examsOf(q, u, T))[1].planned, false);
  assert.equal(await ai.startTrim(q, u, D(1)), true); await ai.trimPlan(q, u, D(1));
  const t = await topics(u, D(1)), x = await now(u, D(1));
  assert.equal(t[0], "Maths 1"); assert.ok(t.includes("Biology 1")); assert.deepEqual([x.count, x.ends_on], [10, D(9)]); assert.match(asked.at(-1)!, /already covered: Maths Maths 1/);
});
test("exams and to-dos are checked, and belong to one person", async () => {
  const u = await person(), other = await person(), ok = { subject: " Maths ", day: D(2), at: "", feel: 9, parts: "" };
  assert.deepEqual(c.cleanExam(ok, T), { subject: "Maths", day: D(2), at: null, feel: 2, parts: "", color: "orange" });
  for (const bad of [{ subject: " " }, { day: "2026-02-30" }, { day: "" }, { at: "25:00" }]) assert.equal(typeof c.cleanExam({ ...ok, ...bad }, T), "string");
  await exam(u, "Maths", 2); const [e] = await c.examsOf(q, u, T);
  assert.equal(await c.saveExam(q, other, T, e.id, { ...e, subject: "x" }), false); await c.removeExam(q, other, T, e.id); assert.equal((await c.examsOf(q, u, T)).length, 1);
  assert.equal(await c.addTodo(q, u, "Lab file", D(1), T), undefined); assert.match((await c.addTodo(q, u, " ", "", T))!, /Type/); assert.match((await c.addTodo(q, u, "x", "2026-13-01", T))!, /date/);
  const [t] = await c.todosOf(q, u, T); await c.tickTodo(q, other, T, t.id, true); await c.removeTodo(q, other, t.id); await c.moveTodo(q, other, t.id, null); await c.paintTodo(q, other, t.id, "pink");
  assert.deepEqual(await c.todosOf(q, u, T), [{ id: t.id, title: "Lab file", day: D(1), done: false, color: "grey" }]); assert.deepEqual(await c.todosOf(q, other, T), []);
  await c.tickTodo(q, u, T, t.id, true); assert.equal((await c.todosOf(q, u, T))[0].done, true); assert.deepEqual(await c.todosOf(q, u, D(1)), [], "gone the day after");
});
test("a month is whole weeks around it", () => {
  const m = c.monthOf("2026-12-26"); assert.deepEqual([m.days[0], m.days.at(-1), m.days.length % 7, m.before, m.after], ["2026-11-30", "2027-01-03", 0, "2026-11-01", "2027-01-01"]);
  assert.deepEqual([c.monthOf("2027-02-10").days.length, c.inDays("2026-12-27", "2026-12-26"), c.inDays("2027-01-02", "2026-12-26")], [28, "Tomorrow", "In 7 days"]);
});
