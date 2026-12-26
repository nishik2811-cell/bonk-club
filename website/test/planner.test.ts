import assert from "node:assert/strict";
import { afterEach, before, beforeEach, test } from "node:test";
import { localDb, type Query } from "../lib/db.ts";
import { addDays } from "../lib/days.ts";
import * as p from "../lib/plan.ts";
import * as ai from "../lib/planner.ts";

let q: Query, n = 0, calls: { url: string; body: any }[] = [], answer: (body: any) => unknown;
const real = globalThis.fetch, D = (k: number) => addDays("2026-12-21", k), says = console.error;
before(async () => { q = await localDb(); });
const days = (k: number, sources: unknown = [1]) => ({ note: "It fits.", days: Array.from({ length: k }, (_, i) => ({ topic: `T${i + 1}`, task: "Read", sources })) });
beforeEach(() => {
  calls = []; process.env.NVIDIA_API_KEY = "nv"; process.env.TAVILY_API_KEY = "tv"; console.error = () => {};
  globalThis.fetch = (async (url: any, o: any) => {
    const body = JSON.parse(o.body); calls.push({ url: String(url), body });
    if (String(url).endsWith("/search")) return Response.json({ results: [{ title: "Syllabus", url: "https://uni.example/s", content: "Waves" }, { title: "x", url: "javascript:alert(1)" }] });
    const a = answer(body); return a instanceof Response ? a : Response.json({ choices: [{ message: { content: typeof a === "string" ? a : JSON.stringify(a) } }] });
  }) as any;
});
afterEach(() => { globalThis.fetch = real; console.error = says; });
const person = async () => String((await q("insert into users (name, email, email_verified_at) values ('T', $1, now()) returning id", [`a${++n}@example.com`]))[0].id);
const want: p.PlanInput = { goal: "Physics finals", level: "", span: 7, days: 127, minutes: 120 };
async function make(u: string, d = want) { const r = await ai.askForPlan(q, u, d, D(0)); if (typeof r === "string") return r; await ai.draftPlan(q, r.id, d, D(0)); return p.newPlan(q, u, D(0)); }

test("a goal becomes a draft with real sources", async () => {
  answer = () => "Sure!\n```json\n" + JSON.stringify(days(7, [1, 9, "2", 1])) + "\n```";
  const u = await person(), plan = (await make(u)) as p.Plan, topics = await p.topicsOf(q, plan.id);
  assert.deepEqual([plan.state, plan.count, plan.base, plan.note], ["draft", 7, 95, "It fits."]);
  assert.deepEqual([topics[0], plan.sources], [{ topic: "T1", task: "Read", sources: [{ title: "Syllabus", url: "https://uni.example/s" }], exam: null, done: false }, [{ title: "Syllabus", url: "https://uni.example/s" }]]);
  assert.equal(calls.filter((c) => c.url.endsWith("/search")).length, 3);
  assert.equal(await p.usePlan(q, u, D(0), "friends"), true);
  assert.equal((await make(u) as p.Plan).goal, want.goal, "another one next to it"); await p.dropDraft(q, u);
  await q("update plans set exams = true where state = 'active' and user_id = $1", [u]); assert.match(String(await ai.askForPlan(q, u, { ...want, exams: true }, D(0))), /already have a plan/);
  await q("insert into plans (user_id, goal, weeks, days, minutes, state, created_at) select $1, 'More', 1, 127, 60, 'active', now() - interval '40 days' from generate_series(1, 4)", [u]); assert.match(String(await ai.askForPlan(q, u, want, D(0))), /5 plans going/);
});
test("a few missing days are filled, a bad answer is asked for once more, then it says so", async () => {
  answer = () => days(6);
  assert.equal((await p.topicsOf(q, ((await make(await person())) as p.Plan).id)).at(-1)!.topic, "Catch up and revise");
  let k = 0; answer = () => (k++ ? days(7) : "sorry");
  assert.equal(((await make(await person())) as p.Plan).state, "draft"); assert.equal(k, 2);
  answer = () => days(3);
  const u = await person(), bad = (await make(u)) as p.Plan;
  assert.deepEqual([bad.state, bad.count], ["failed", 0]); assert.match(bad.problem!, /Try again/);
  answer = () => days(9);
  const again = (await make(u)) as p.Plan; assert.deepEqual([again.state, again.count], ["draft", 7]);
});
test("ten new plans in 30 days, failed ones don't use them up, and whoever runs the site gets more", async () => {
  const u = await person();
  answer = () => new Response("no", { status: 500 }); await make(u);
  answer = () => days(7); assert.equal(typeof (await make(u)), "object"); assert.deepEqual(await p.plansLeft(q, u), { most: 10, left: 9, why: "20 tries" });
  await q("insert into plans (user_id, goal, level, weeks, days, minutes, state) select $1, 'x', '', 1, 127, 60, 'ended' from generate_series(1, 9)", [u]);
  assert.match(String(await make(u)), /10 new plans/); assert.equal((await p.plansLeft(q, await person())).left, 10);
  await q("update users set runs_group = true where id = $1", [u]); assert.equal((await p.plansLeft(q, u)).left, 40); assert.equal(typeof (await make(u)), "object"); await q("update users set runs_group = false where id = $1", [u]);
});
test("only one is written at a time, and one that never came back can be tried again", async () => {
  const u = await person(); await ai.askForPlan(q, u, want, D(0));
  assert.match(String(await ai.askForPlan(q, u, want, D(0))), /already being written/);
  await q("update plans set created_at = now() - interval '7 minutes' where user_id = $1", [u]);
  assert.equal((await p.newPlan(q, u, D(0)))!.state, "failed");
  answer = () => days(7); assert.equal(((await make(u)) as p.Plan).state, "draft");
});
test("fewer topics keeps what's done and makes the rest fit", async () => {
  answer = (b) => days(Number(/exactly (\d+) days/.exec(b.messages[1].content)![1]));
  const u = await person(); await make(u, { ...want, span: 14 }); await p.usePlan(q, u, D(0), "friends");
  assert.equal(await ai.startTrim(q, u, D(0)), false, "it still fits");
  await q("insert into sessions (goal_id, day, added_minutes) select id, $2::date, 100 from goals where user_id = $1", [u, D(0)]);
  await p.settle(q, u, D(8));
  assert.equal(await ai.startTrim(q, u, D(8)), true); assert.equal(await ai.startTrim(q, u, D(8)), false, "already on it");
  await ai.trimPlan(q, u, D(8));
  const now = (await p.activePlan(q, u, D(8)))!;
  assert.deepEqual([now.trimming, now.count, p.pace(now, D(8)).fits], [false, 8, true]); // 2 kept, 6 for the 6 days left
  await q("delete from sessions"); answer = () => "no"; await p.settle(q, u, D(12));
  assert.equal(await ai.startTrim(q, u, D(12)), true); await ai.trimPlan(q, u, D(12));
  const same = (await p.activePlan(q, u, D(12)))!; assert.deepEqual([same.count, same.trimming], [8, false]); assert.match(same.problem!, /as it was/);
});
test("with lectures it looks for practice, not a syllabus, and lists no pages it didn't use", async () => {
  answer = (b) => (b.messages[0].content.includes('"hard"') ? { lectures: [{ n: 1, hard: 2, hours: 5 }] } : days(Number(/exactly (\d+) days/.exec(b.messages[1].content)![1]), []));
  const lectures = [{ name: "Recovery", pages: 30, words: 900, text: "Log-based recovery" }], plan = (await make(await person(), { ...want, lectures })) as p.Plan, asked = calls.filter((c) => c.url.endsWith("/search")).map((c) => c.body.query);
  assert.equal(plan.state, "draft"); assert.deepEqual(asked, ["Physics finals explained with examples", "Physics finals practice problems with solutions"]); assert.deepEqual(plan.sources, []);
  assert.deepEqual(ai.extras("dbw", [{ ...lectures[0], about: "database recovery" }, { ...lectures[0], about: "database recovery" }, { ...lectures[0], about: "SQL joins" }])[0], "database recovery, SQL joins explained with examples");
  assert.equal(ai.readWeights('{"lectures":[{"n":1,"hours":2,"hard":1,"about":"  log recovery "}]}', lectures)[0].about, "log recovery");
  assert.ok(((await make(await person())) as p.Plan).sources.length, "without lectures the pages are still listed");
});
test("an answer written twice, or with braces in its words, is still read", () => {
  const one = '{"lectures":[{"n":1,"hours":5,"hard":3,"about":"sets {a, b} and \\"trees\\""}]}', all = [{ name: "A", pages: 9, words: 90, text: "" }];
  for (const a of [one, `${one}\n\n${one}`, `Here you go:\n${one}\nDone }`]) assert.equal(ai.readWeights(a, all)[0].hours, 5); assert.throws(() => ai.firstJson('{"a": 1')); assert.throws(() => ai.firstJson("no"));
});
