import assert from "node:assert/strict";
import { afterEach, before, beforeEach, test } from "node:test";
import { localDb, type Query } from "../lib/db.ts";
import { addDays } from "../lib/days.ts";
import { saveExam } from "../lib/calendar.ts";
import * as p from "../lib/plan.ts";
import * as ai from "../lib/planner.ts";
import * as chat from "../lib/plan-chat.ts";

let q: Query, n = 0, asks: string[] = [], searched: string[] = [], reply: object | string, advice: object, weights: object = {};
const real = globalThis.fetch, says = console.error, D = (k: number) => addDays("2026-12-21", k); // a Monday
before(async () => { q = await localDb(); });
beforeEach(() => {
  asks = []; searched = []; process.env.NVIDIA_API_KEY = "nv"; process.env.TAVILY_API_KEY = "tv"; console.error = () => {};
  globalThis.fetch = (async (url: any, o: any) => {
    const body = JSON.parse(o.body);
    if (String(url).endsWith("/search")) { searched.push(body.query); return Response.json({ results: [{ title: "Syllabus", url: "https://uni.example/s", content: "Waves" }] }); }
    const ask = body.messages[1].content; asks.push(ask);
    const talk = body.messages[0].content.includes('"say"'), subjects = [...ask.matchAll(/Subject (\d+):.*?exactly (\d+) days/g)], some = (k: number, subject?: number) => Array.from({ length: k }, (_, i) => ({ subject, topic: `New ${Number(/number (\d+) to/.exec(ask)?.[1] ?? 1) + i}`, task: "Read", sources: [1] }));
    const a = body.messages[0].content.includes('"hard"') ? weights : body.messages[0].content.includes('"total_hours"') ? advice : talk ? reply : { note: "Changed.", days: subjects.length ? subjects.flatMap(([, s, k]) => some(+k, +s)) : some(Number(/exactly (\d+) days/.exec(ask)![1])) };
    return Response.json({ choices: [{ message: { content: typeof a === "string" ? a : JSON.stringify(a) } }] });
  }) as any;
});
afterEach(() => { globalThis.fetch = real; console.error = says; });
const person = async () => String((await q("insert into users (name, email, email_verified_at) values ('T', $1, now()) returning id", [`c${++n}@example.com`]))[0].id);
async function draft(over: Partial<p.PlanInput> = {}) {
  const u = await person(), d = { goal: "Physics finals", level: "", span: 14, days: 127, minutes: 120, ...over }, r = (await ai.askForPlan(q, u, d, D(0))) as { id: string };
  await ai.draftPlan(q, r.id, d, D(0)); asks = []; searched = [];
  return u;
}
async function tell(u: string, today: string, text: string, answer: object | string) {
  reply = answer; const r = await chat.startTalk(q, u, today, text); assert.equal(typeof r, "object", String(r));
  await chat.finishTalk(q, u, today, (r as { plan: string }).plan);
  const now = ((await p.activePlan(q, u, today)) ?? (await p.newPlan(q, u, today)))!;
  return { now, topics: (await p.topicsOf(q, now.id)).map((t) => t.topic), said: (await chat.chatOf(q, now.id)).map((s) => s.text) };
}
const study = (u: string, day: string, m: number) => q("insert into sessions (goal_id, day, added_minutes) select max(id), $2::date, $3 from goals where user_id = $1", [u, day, m]);

test("a question is answered and changes nothing", async () => {
  const u = await draft(), { now, said } = await tell(u, D(0), "why two hours?", { say: "It's your limit.", change: "", length: "2 weeks", days: null, minutes: 120 });
  assert.deepEqual([said, now.trimming, now.count, asks.length], [["why two hours?", "It's your limit."], false, 14, 1]);
});
test("a plan that hasn't started can get another length, days, time and name", async () => {
  const u = await draft(), { now, topics } = await tell(u, D(0), "3 weeks, only Mon and Wed, 1 hour", { say: "Sure.", change: "", length: "3 weeks", days: ["Mon", "Wednesday"], minutes: 60, goal: "Physics", search: "physics syllabus" });
  assert.deepEqual([now.span, now.days, now.minutes, now.base, now.count, now.goal, now.note, topics.length], [21, 0b101, 60, 45, 6, "Physics", "Changed.", 6]);
  assert.deepEqual(searched, ["physics syllabus"]); assert.match(asks[1], /3 weeks, only Mon and Wed/);
});
test("in a plan that's going, what's done stays, today's time stays, and the rest fits", async () => {
  const u = await draft(); await p.usePlan(q, u, D(0), "friends"); await study(u, D(0), 95); await study(u, D(1), 95);
  await p.settle(q, u, D(2));
  const { now, topics } = await tell(u, D(2), "an hour a day and no Sundays, and a week more", { say: "Okay.", change: "", length: "3 weeks", days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], minutes: 60 });
  assert.deepEqual([topics.slice(0, 3), now.ends_on, now.base, p.pace(now, D(2)).fits], [["New 1", "New 2", "New 1"], D(20), 95, true]);
  assert.equal(now.count, 2 + Math.floor((16 * 45) / 95));
  const g = await q("select days, target_minutes as t, starts_on::text as s from goals where user_id = $1 order by starts_on", [u]);
  assert.deepEqual([g[0].days, g.at(-1)!.days, g.at(-1)!.t, g.at(-1)!.s], [127, 63, 95, D(2)]); // the days before keep the ones they had
  await p.settle(q, u, D(3)); assert.ok((await p.activePlan(q, u, D(3)))!.minutes === 60);
  assert.ok((await q("select target_minutes as t from goals where user_id = $1 order by starts_on desc limit 1", [u]))[0].t <= 60);
});
test("an exam plan is shared out again without moving an exam", async () => {
  const u = await person(); for (const [s, d] of [["Maths", 8], ["Physics", 12]] as const) await saveExam(q, u, D(0), null, { subject: s, day: D(d), at: null, feel: 2, parts: "", color: "orange" });
  const d = { goal: "Study for my exams", level: "", span: 12, days: 127, minutes: 120, exams: true }, r = (await ai.askForPlan(q, u, d, D(0))) as { id: string };
  await ai.draftPlan(q, r.id, d, D(0), await ai.examsAhead(q, u, D(0))); await p.usePlan(q, u, D(0), "me"); await study(u, D(0), 95);
  const { now } = await tell(u, D(1), "no weekends", { say: "Okay.", change: "", days: ["Mon", "Tue", "Wed", "Thu", "Fri"], length: "9 weeks" });
  assert.deepEqual([now.days, now.ends_on, now.span, p.pace(now, D(1)).fits, now.count], [31, D(11), 12, true, 1 + 9]);
  const less = await tell(u, D(1), "one hour", { say: "Okay.", change: "", minutes: 60 }); assert.equal(p.pace(less.now, D(1)).fits, true); assert.equal(less.now.count, 1 + Math.floor((9 * 45) / 95));
});
test("a bad answer or no days left leaves the plan alone, and it says so", async () => {
  const u = await draft(); let r = await tell(u, D(0), "hi", "sorry, no"); assert.match(r.said.at(-1)!, /couldn't answer/); assert.equal(r.now.trimming, false);
  await p.usePlan(q, u, D(0), "friends"); r = await tell(u, D(9), "one week", { say: "Okay.", length: "1 weeks" });
  assert.match(r.said.at(-1)!, /no days left/); assert.deepEqual([r.now.count, r.now.ends_on, r.now.trimming], [14, D(13), false]);
});
test("one message at a time, only your own plan, forty in 30 days, and no starting it halfway", async () => {
  const u = await draft(), other = await person();
  assert.match(String(await chat.startTalk(q, other, D(0), "hi")), /isn't there/); assert.match(String(await chat.startTalk(q, u, D(0), "  ")), /Type/);
  const r = (await chat.startTalk(q, u, D(0), "longer")) as { plan: string }; assert.match(String(await chat.startTalk(q, u, D(0), "hey")), /still working/);
  assert.equal(await p.usePlan(q, u, D(0), "friends"), false); await chat.finishTalk(q, other, D(0), r.plan); assert.equal((await chat.chatOf(q, r.plan)).length, 1);
  await p.dropDraft(q, u); reply = { say: "Okay.", length: "4 weeks" }; await chat.finishTalk(q, u, D(0), r.plan); assert.equal((await chat.chatOf(q, r.plan)).length, 1);
  await q("insert into plan_chat (plan_id, mine, text) select $1, true, 'x' from generate_series(1, 39)", [r.plan]);
  const again = await ai.askForPlan(q, u, { goal: "Physics", level: "", span: 7, days: 127, minutes: 60 }, D(0)) as { id: string }; await q("update plans set state = 'draft' where id = $1", [again.id]);
  assert.match(String(await chat.startTalk(q, u, D(0), "hi")), /limit/);
});
test("a year-long plan is written in parts, and each part knows the ones before", async () => {
  const u = await person(), d = { goal: "Learn Japanese", level: "", span: 364, days: 127, minutes: 60 }, r = (await ai.askForPlan(q, u, d, D(0))) as { id: string };
  await ai.draftPlan(q, r.id, d, D(0)); const now = (await p.newPlan(q, u, D(0)))!;
  assert.deepEqual([now.state, now.count, asks.length], ["draft", 364, 7]); assert.match(asks[1], /60\. New 60\nNow write exactly 60 days: number 61 to 120/); assert.match(asks[6], /exactly 4 days: number 361 to 364.*finishes it/);
});

test("two days left: each day gets several short sittings, and the page doesn't call that ahead or behind", async () => {
  const u = await draft({ span: 2, minutes: 480 }), now = (await p.newPlan(q, u, D(0)))!; assert.deepEqual([now.base, now.daily, now.count], [45, 360, 16]);
  await p.usePlan(q, u, D(0), "me"); let a = (await p.activePlan(q, u, D(0)))!; assert.deepEqual([a.ends_on, p.pace(a, D(0)).fits, p.paceText(a, D(0)), p.place(a, D(0)).filter((x) => x.state === "today").length], [D(1), true, "", 8]);
  await study(u, D(0), 180); await p.settle(q, u, D(1)); a = (await p.activePlan(q, u, D(1)))!; assert.match(p.paceText(a, D(1)) || (p.pace(a, D(1)).fits ? "" : "no room"), /no room|behind/);
  const { now: less } = await tell(await draft({ span: 2, minutes: 480 }), D(0), "only today, 2 hours", { say: "Okay.", length: "1 day", minutes: 120 }); assert.deepEqual([less.span, less.base, less.daily, less.count], [1, 45, 90, 2]);
});
test("it knows which day each topic is on and what else they have, but nothing from Classroom", async () => {
  const u = await draft(); await q("insert into todos (user_id, title, day) values ($1, 'Dentist', $2::date)", [u, D(1)]); await q("insert into goals (user_id, title, days, target_minutes, starts_on) values ($1, 'Guitar', 127, 30, $2::date)", [u, D(0)]);
  await q("insert into timetables (user_id, classes) values ($1, $2::text::jsonb)", [u, JSON.stringify([{ day: 0, from: 540, to: 600, name: "DBMS", kind: "lecture", teacher: "", room: "" }])]);
  await q("insert into classroom (user_id, token) values ($1, 'x')", [u]); await q("insert into homework (user_id, course_id, id, course, title, due_at) values ($1, '1', '1', 'Secret course', 'Secret work', now())", [u]);
  await tell(u, D(0), "what's on tomorrow?", { say: "New 2." }); assert.match(asks[0], /2\. \[Tue 2026-12-22\] New 2/); assert.match(asks[0], /Goal: Guitar.*30\smin a day[^]*To do on 2026-12-22: Dentist[^]*Classes: Monday 1h/); assert.doesNotMatch(asks[0], /Secret/);
});
test("asked for a lecture tomorrow, whoever rewrites the plan knows which entry tomorrow is", async () => {
  const u = await draft(); await tell(u, D(0), "DBMS lecture 5 tomorrow", { say: "Okay.", change: "Put DBMS lecture 5 on 2026-12-22." });
  assert.match(asks[1], /Entry by date: 1 is Mon 2026-12-21, 2 is Tue 2026-12-22,/); assert.match(asks[1], /Put DBMS lecture 5 on 2026-12-22/);
});
test("a lecture added in the chat is weighed once, and goes into the plan with its share", async () => {
  const u = await draft({ minutes: 120 }), file = { name: "Normal forms", pages: 62, words: 4000, text: "1: 1NF | 30: BCNF" }; weights = { lectures: [{ n: 1, hours: 4, hard: 3 }] }; reply = { say: "It's long and hard, so it gets three days.", change: "" };
  const r = (await chat.startTalk(q, u, D(0), "", [file])) as { plan: string }; await chat.finishTalk(q, u, D(0), r.plan);
  assert.match(asks[1], /1\. "Normal forms", 62 pages, hard, about 4 h \(new\)/); assert.match(asks[2], /- "Normal forms", .*3 entries\. What's on its pages: 1: 1NF \| 30: BCNF/); assert.match(asks[2], /Put these new lectures in: Normal forms/);
  const now = (await p.newPlan(q, u, D(0)))!; assert.deepEqual(now.lectures, [{ ...file, hours: 4, hard: 3, exam: null }]); assert.match((await chat.chatOf(q, now.id))[0].text, /^Add these to my plan\.\s+Lectures: Normal forms/);
  asks = []; await tell(u, D(0), "why so long?", { say: "It's dense." }); assert.equal(asks.length, 1); assert.doesNotMatch(asks[0], /\(new\)/);
  assert.match(String(await chat.startTalk(q, u, D(0), "more", Array.from({ length: 40 }, (_, i) => ({ ...file, name: `L${i}` })))), /can have 40 lectures/);
});
test("for exams, a subject with more to learn gets more days", async () => {
  const u = await person(); for (const s of ["Maths", "Physics"]) await saveExam(q, u, D(0), null, { subject: s, day: D(12), at: null, feel: 2, parts: "", color: "orange" });
  const l = (name: string) => ({ name, pages: 30, words: 900, text: "" }), d = { goal: "Study for my exams", level: "", span: 12, days: 127, minutes: 120, exams: true, lectures: [l("Sets"), l("Optics")] }; weights = { lectures: [{ n: 1, hours: 2, hard: 1, subject: 1 }, { n: 2, hours: 6, hard: 3, subject: 2 }] };
  const r = (await ai.askForPlan(q, u, d, D(0))) as { id: string }; await ai.draftPlan(q, r.id, d, D(0), await ai.examsAhead(q, u, D(0)));
  const by = (await p.topicsOf(q, r.id)).map((t) => t.exam); assert.deepEqual([by.filter((x) => x === "Maths").length, by.filter((x) => x === "Physics").length], [3, 9]);
});
test("with no time given, it says how long to study each day and plans with that", async () => {
  const u = await person(), d = { goal: "Physics finals", level: "", span: 14, days: 127, minutes: 0 }, r = (await ai.askForPlan(q, u, d, D(0))) as { id: string }; advice = { minutes: 148, why: "It's about 35 hours." };
  await ai.draftPlan(q, r.id, d, D(0)); const now = (await p.newPlan(q, u, D(0)))!;
  assert.deepEqual([now.state, now.daily, now.count], ["draft", 150, 14]); assert.match(now.note!, /^I'd give this about 2h\s30\smin a day\. It's about 35 hours\./);
  assert.equal(ai.readAdvice('{"minutes": 5000}').minutes, 750); assert.throws(() => ai.readAdvice('{"minutes": "lots"}'));
});
test("an exam in two days gives every subject time, the next one's last", async () => {
  const u = await person(); for (const [s, d] of [["Maths", 2], ["Physics", 3]] as const) await saveExam(q, u, D(0), null, { subject: s, day: D(d), at: null, feel: 2, parts: "", color: "orange" });
  const d = { goal: "Study for my exams", level: "", span: 3, days: 127, minutes: 240, exams: true }, r = (await ai.askForPlan(q, u, d, D(0))) as { id: string }; await ai.draftPlan(q, r.id, d, D(0), await ai.examsAhead(q, u, D(0)));
  let now = (await p.newPlan(q, u, D(0)))!; const by = async () => (await p.topicsOf(q, now.id)).map((t) => t.exam![0]).join(""); assert.equal(now.count, 3 * (now.daily / now.base)); assert.match(await by(), /M.*P+$/); assert.ok(now.due[0].n <= 2 * (now.daily / now.base));
  await p.usePlan(q, u, D(0), "me"); now = (await p.activePlan(q, u, D(0)))!; assert.deepEqual([now.count, now.ends_on, p.pace(now, D(0)).fits], [3 * (now.daily / now.base), D(2), true]); assert.match(await by(), /M.*P+$/);
});
test("across 4 days means all four, and the lectures take less time a day", async () => {
  weights = { lectures: [{ n: 1, hard: 2, hours: 10 }] };
  const u = await draft({ span: 4, days: 64, minutes: 0, lectures: [{ name: "L27", pages: 60, words: 900, text: "1: Keys" }] }), was = (await p.newPlan(q, u, D(0)))!; // it's Monday, and only Sunday was ticked
  const { now } = await tell(u, D(0), "across 4 days", { say: "Okay.", change: "Spread it over all four days.", length: "4 days" });
  assert.equal(now.days, 127); assert.ok(now.minutes < was.minutes && now.minutes >= 60, `${was.minutes} → ${now.minutes}`); assert.ok(now.count * now.base >= 4 * 0.75 * now.minutes);
  assert.equal((await tell(u, D(0), "only two of them", { say: "Okay.", change: "", length: "4 days", days: ["Mon", "Tue"] })).now.days, 3);
  assert.equal((await tell(u, D(2), "four days", { say: "Okay.", change: "Use four days.", length: null, days: ["Sun", "Mon", "Tue", "Wed"] })).now.days, 127, "as many days as it's long means all of them");
  const v = await draft({ span: 4, days: 64, minutes: 0 }), say = { say: "Okay, four Sundays.", change: "Spread it out.", length: null, days: ["Sun"] };
  assert.equal((await tell(v, D(0), "make it easier", say)).now.days, 64); assert.equal((await tell(v, D(0), "i want it across 4 days", say)).now.days, 127, "whatever the answer says");
});
test("a ticked topic counts as done, only for its owner, and keeps its tick when the plan changes", async () => {
  const u = await draft(), other = await person(), at = async () => (await p.activePlan(q, u, D(1)))!; await p.usePlan(q, u, D(0), "friends"); const { id, base } = (await p.activePlan(q, u, D(0)))!;
  await p.tickTopic(q, other, D(0), id, 1, true); assert.equal((await at()).now, 0);
  await p.tickTopic(q, u, D(0), id, 3, true); assert.equal((await at()).now, 0, "one out of order is ticked, but the first ones are still to do");
  await p.tickTopic(q, u, D(0), id, 1, true); await p.tickTopic(q, u, D(0), id, 1, true); assert.equal((await at()).now, base); assert.equal((await at()).before, base); assert.equal((await p.activePlan(q, u, D(0)))!.before, 0, "today's ticks don't make today shorter");
  assert.deepEqual((await p.topicsOf(q, id)).map((t) => t.done).slice(0, 4), [true, false, true, false]);
  const all = await p.topicsOf(q, id); await p.saveDays(q, id, 1, [all[2], all[1]].map((t, i) => ({ n: i + 2, topic: t.topic, task: "x", sources: [] })), null);
  assert.deepEqual((await p.topicsOf(q, id)).map((t) => [t.topic, t.done]), [[all[0].topic, true], [all[2].topic, true], [all[1].topic, false]]);
  await p.tickTopic(q, u, D(0), id, 1, false); assert.equal((await at()).now, 0);
});
test("a deleted topic goes, the ones after it move up with their ticks, and the last one stays", async () => {
  const u = await draft(), other = await person(); await p.usePlan(q, u, D(0), "friends"); const { id } = (await p.activePlan(q, u, D(0)))!, names = async () => (await p.topicsOf(q, id)).map((t) => [t.topic, t.done]), was = await names();
  await p.tickTopic(q, u, D(0), id, 4, true); assert.equal(await p.dropTopic(q, other, D(0), id, 2), false); assert.equal(await p.dropTopic(q, u, D(0), id, 99), false);
  assert.equal(await p.dropTopic(q, u, D(0), id, 2), true); const now = await names(); assert.equal(now.length, was.length - 1); assert.deepEqual(now.slice(0, 4), [was[0], was[2], [was[3][0], true], was[4]]);
  assert.equal(await p.dropTopic(q, u, D(0), id, now.length), true); assert.deepEqual((await names()).at(-1), was.at(-2));
  while ((await names()).length > 1) await p.dropTopic(q, u, D(0), id, 1); assert.equal(await p.dropTopic(q, u, D(0), id, 1), false);
});
test("when nothing says which lecture comes first it asks in the chat, and goes by the answer", async () => {
  weights = { lectures: [{ n: 1, hard: 2, hours: 2 }, { n: 2, hard: 2, hours: 2 }] }; const l = (name: string, at?: number) => ({ name, pages: 20, words: 900, text: "1: x", ...(at ? { at } : {}) });
  const u = await draft({ lectures: [l("Joins"), l("Algebra")] }), plan = (await p.newPlan(q, u, D(0)))!; assert.match((await chat.chatOf(q, plan.id)).at(-1)!.text, /Joins, then Algebra\. Is that right/);
  const { now } = await tell(u, D(0), "algebra first", { say: "Okay.", change: "", order: [2, 1] }); assert.deepEqual(now.lectures.map((x) => [x.name, x.place]), [["Algebra", 1], ["Joins", 2]]); assert.match(asks.at(-1)!, /this order: Algebra, Joins/);
  const v = await draft({ lectures: [l("Joins", 9), l("Algebra", 5)] }); assert.deepEqual(await chat.chatOf(q, (await p.newPlan(q, v, D(0)))!.id), [], "with upload days there's nothing to ask");
});
test("one tick does a plan's whole day, the goal counts as done, and a day done early stays until tomorrow", async () => {
  const { dayItems } = await import("../lib/goals.ts"), { progress } = await import("../lib/progress.ts");
  const u = await draft({ span: 4, days: 127, minutes: 0 }), other = await person(); await p.usePlan(q, u, D(0), "friends"); const { id, goal_id } = (await p.activePlan(q, u, D(0)))!;
  const at = async (day = D(0)) => p.place((await p.activePlan(q, u, day))!, day), on = async (day: string) => (await at()).filter((x) => x.day === day).map((x) => x.i + 1), done = async () => (await dayItems(q, u, D(0))).find((i) => i.line === goal_id)!.done;
  const today = await on(D(0)), next = await on(D(1)); assert.ok(today.length && next.length);
  await p.tickTopic(q, other, D(0), id, today, true); assert.equal(await done(), false);
  await p.tickTopic(q, u, D(0), id, today.slice(1), true); assert.equal(await done(), today.length === 1);
  await p.tickTopic(q, u, D(0), id, today, true); assert.equal(await done(), true); assert.deepEqual(await on(D(0)), today); assert.deepEqual((await progress(q, u, [u], "UTC", new Date(D(0) + "T12:00:00Z")))[0].today, { done: 1, total: 1 });
  await p.tickTopic(q, u, D(0), id, next, true); assert.deepEqual(await on(D(1)), next, "tomorrow's stay where they are, ticked"); assert.equal(await done(), true);
  assert.ok((await at(D(1))).filter((x) => x.day === D(1)).every((x) => !next.includes(x.i + 1)), "and tomorrow moves on to what's left");
  await p.tickTopic(q, u, D(0), id, today, false); assert.equal(await done(), false);
});
test("a plan asks once about the calendar, and only what they want goes on it", async () => {
  const { entriesOf } = await import("../lib/calendar.ts"), u = await draft({ span: 6, days: 127, minutes: 0 }); await p.usePlan(q, u, D(0), "friends");
  const on = async () => (await entriesOf(q, u, "UTC", D(0), D(0), D(20))).filter((e) => e.kind === "plan").map((e) => e.title), none = { change: "", length: null };
  assert.equal((await p.activePlan(q, u, D(0)))!.calendar, null); assert.deepEqual(await on(), []);
  const first = await tell(u, D(0), "yes", { say: "It's on there.", ...none, calendar: "all" }); assert.deepEqual(first.said.slice(-3), [chat.ASK_CALENDAR, "yes", "It's on there."]); assert.match(asks.at(-1)!, /On their calendar: nothing/); assert.deepEqual(await on(), first.topics);
  const some = await tell(u, D(0), "just the third", { say: "Done.", ...none, calendar: [{ n: 3, as: "Revision" }, { n: 99 }] }); assert.equal(some.said.filter((s) => s === chat.ASK_CALENDAR).length, 1, "asked once"); assert.deepEqual(await on(), ["Revision"]);
  await tell(u, D(0), "how is it going?", { say: "Well.", ...none }); assert.match(asks.at(-1)!, /topic 3 as "Revision"/); assert.deepEqual(await on(), ["Revision"]);
  await tell(u, D(0), "take it off", { say: "Done.", ...none, calendar: [] }); assert.deepEqual(await on(), []); assert.deepEqual((await tell(u, D(0), "ok", { say: "Good.", ...none })).now.calendar, []);
});
