// Fills a throwaway database with made-up people, to try the site with: Asha (asha@example.com), Ravi, Meera, Kabir, Zoya and Dev.
import * as a from "../lib/auth.ts";
import { addDays, dayFor, weekday } from "../lib/days.ts";
import { localDb } from "../lib/db.ts";
import * as aims from "../lib/aims.ts";
import * as c from "../lib/calendar.ts";
import * as plans from "../lib/plan.ts";
import * as f from "../lib/friends.ts";
import * as g from "../lib/goals.ts";
import * as groups from "../lib/groups.ts";
import * as p from "../lib/profile.ts";
import { MAIL } from "../lib/site.ts";

const q = await localDb(process.argv[2]), zone = "Asia/Kolkata", today = dayFor(zone), ago = (n: number) => addDays(today, -n);
const wave = (n: number) => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1; // the same "random" numbers every time
async function person(name: string) {
  const id = String(await a.register(q, { name, email: `${name.split(" ")[0].toLowerCase()}@example.com`, password: "test horse 42", timeZone: zone }));
  await a.confirmEmail(q, (await a.emailToken(q, id, "confirm", 48))!); await a.setUsername(q, id, name.split(" ")[0].toLowerCase() + "_t");
  return id;
}
const goal = async (id: string, from: number, title: string, targetMinutes: number | null, days = 127) => { await g.addGoal(q, id, ago(from), { title, days, targetMinutes }); return (await g.myGoals(q, id, ago(from))).find((x) => x.title === title)!.id; };
const round = (id: string, goalId: string, back: number, at: string, minutes: number, subject: string | null) => q(
  `insert into sessions (goal_id, user_id, day, subject, round, planned_minutes, started_at, ended_at) select $1, $2, $3::date, $4, 1, $5, t, t + make_interval(mins => $5) from (select ($3 || ' ' || $6)::timestamp at time zone '${zone}' as t) x`, [goalId, id, ago(back), subject, minutes, at]);
async function studyDays(id: string, goalId: string, from: number, to: number, base: number, subjects: string[]) {
  for (let d = from; d >= to; d--) { const rounds = Math.max(0, Math.round(base + wave(d + base * 7) * 4 - 1)); for (let r = 0; r < rounds; r++) await round(id, goalId, d, `${String(9 + r).padStart(2, "0")}:05`, 25, subjects[(d + r) % subjects.length]); }
}
const [asha, ravi, meera, kabir, zoya, dev] = [await person("Asha Test"), await person("Ravi Test"), await person("Meera Test"), await person("Kabir Test"), await person("Zoya Test"), await person("Dev Test")];
// The site's own account, which has the admin page.
const cat = (await a.googleSignIn(q, { sub: "site", email: MAIL, name: "Bong Cat" }, zone)) as { id: string }; await a.resetPassword(q, (await a.emailToken(q, cat.id, "reset", 1))!, "test horse 42");
const aStudy = await goal(asha, 40, "Study", 100), aGym = await goal(asha, 40, "Gym", null);
await studyDays(asha, aStudy, 40, 1, 4, ["Physics", "Chemistry", "Maths", "English", "Biology", "History", "Coding"]);
for (let d = 40; d >= 1; d--) if (wave(d) > 0.18 || d < 8) { await g.tick(q, asha, ago(d), ago(d), aGym, true); if (d < 8 || wave(d) > 0.5) { const i = (await g.dayItems(q, asha, ago(d)))[0]; if (!i.done) await g.addMinutes(q, asha, ago(d), ago(d), aStudy, 100 - i.minutes); } }
await round(asha, aStudy, 3, "05:30", 25, "Physics");
await goal(asha, 0, "Guitar", null);
const rStudy = await goal(ravi, 30, "Maths", 60); await studyDays(ravi, rStudy, 30, 1, 3, ["Maths", "Statistics"]);
await goal(ravi, 5, "Run", null); await g.addMinutes(q, ravi, today, today, rStudy, 30);
const mStudy = await goal(meera, 20, "French", 45); await studyDays(meera, mStudy, 20, 0, 3, ["French"]);
await goal(meera, 20, "Yoga", null, 21);
const kGym = await goal(kabir, 12, "Gym", null); for (let d = 12; d >= 0; d--) await g.tick(q, kabir, ago(d), ago(d), kGym, true);
await goal(zoya, 3, "Secret goal", null);
await g.addGoal(q, dev, ago(4), { title: "Learn Rust in public", days: 127, targetMinutes: 60, sees: "everyone" });
await aims.addAim(q, asha, ago(50), { title: "Semester 5: pass everything", endsOn: addDays(today, 76), hours: null, sees: "friends" });
await aims.addAim(q, asha, ago(40), { title: "Study 200 hours this semester", endsOn: addDays(today, 60), hours: 200, sees: "me" });
await aims.addAim(q, meera, ago(20), { title: "Speak French by summer", endsOn: addDays(today, 160), hours: 120, sees: "friends" });
const [semester] = (await aims.aimsOf(q, asha, asha)).filter((x) => !x.hours);
for (const s of ["Physics mid-term", "Chemistry lab file", "Maths assignment 3", "Final exams"]) await aims.addStep(q, asha, semester.id, s);
await aims.tickStep(q, asha, (await aims.aimsOf(q, asha, asha)).find((x) => x.id === semester.id)!.steps[0].id, true);
for (const x of [ravi, meera, kabir]) { await f.ask(q, x, asha); await f.accept(q, asha, x); }
// Asha runs a group whose other members don't know each other, and Ravi has asked her into one with Dev, a stranger.
const squad = (await groups.makeGroup(q, asha, "Exam squad", [ravi, meera, kabir]))!; for (const x of [ravi, meera, kabir]) await groups.join(q, x, squad);
await f.ask(q, ravi, dev); await f.accept(q, dev, ravi); await groups.join(q, dev, (await groups.makeGroup(q, ravi, "Maths club", [asha, dev]))!);
// Dev knows everyone: 25 friends, to see how long lists hold up.
await q(`with u as (insert into users (name, email, username, email_verified_at, time_zone) select n || ' Test', lower(n) || '.pal@example.com', lower(n) || '_pal', now(), '${zone}'
  from unnest(array['Aarav','Aditi','Anika','Arjun','Bela','Chetan','Diya','Esha','Farhan','Gauri','Harsh','Isha','Jai','Kavya','Leela','Mihir','Naina','Om','Priya','Rohan','Sana','Tara','Uday','Veer']) n returning id)
  insert into friendships (from_id, to_id, accepted_at) select $1, id, now() from u`, [dev]);
await f.ask(q, zoya, asha); // waiting for Asha's answer; Dev is a stranger
await q("insert into sessions (goal_id, user_id, day, subject, round, planned_minutes, started_at, open) values ($1, $2, $3::date, 'French verbs', 2, 25, now() - interval '9 minutes', true)", [mStudy, meera, today]);
await q("insert into pokes (from_id, to_id, day, kind) values ($5, $3, $4::date, 'scratch'), ($1, $3, $4::date, 'bonk'), ($2, $3, $4::date, 'slipper')", [ravi, kabir, asha, today, meera]);
for (const x of [asha, ravi, meera, kabir]) await p.award(q, x, await p.facts(q, x, zone));
await q("update badges set earned_at = now() - interval '3 days' where not (user_id = $1 and badge = 'streak-7')", [asha]);
await p.share(q, kabir, { kind: "streak", title: "13-day streak" }, "legs are gone"); await p.share(q, meera, { kind: "early", title: "Earned “Early bird”" }, "5am. never again");
for (const [subject, day, at, feel, parts, color] of [["Maths", 9, "10:00", 3, "Integration, probability", "pink"], ["Physics", 13, "14:00", 2, "", "blue"], ["English", 16, null, 1, "", "yellow"]] as const) await c.saveExam(q, asha, today, null, { subject, day: addDays(today, day), at, feel, parts, color });
for (const [title, day] of [["Print the hall ticket", 6], ["Return the library books", -1], ["Ask Ravi for the Physics notes", null]] as const) await c.addTodo(q, asha, title, day === null ? "" : addDays(today, day), today);
console.log("ready", weekday(today), dev);
// Plans: Ravi missed two days and can still catch up; Zoya missed too many.
for (const [who, start, goal] of [[ravi, ago(4), "Algorithms exam"], [zoya, ago(9), "Learn the guitar"]] as const) {
  await q("insert into plans (user_id, goal, weeks, days, minutes, base_minutes, state, note) values ($1, $2, 2, 127, 120, 95, 'draft', 'Two weeks is enough for the main topics.')", [who, goal]);
  await q(`insert into plan_days (plan_id, n, topic, task, sources) select p.id, i, (array['Sorting', 'Binary search', 'Trees', 'Graphs', 'Dynamic programming', 'Greedy methods', 'A past paper'])[1 + (i - 1) % 7], 'Read the chapter, then solve five problems.', '[{"title": "A free course", "url": "https://example.com/1"}]' from plans p, generate_series(1, 14) i where p.user_id = $1`, [who]);
  await plans.usePlan(q, who, start, "friends");
  for (const n of [0, 1]) await q("insert into sessions (goal_id, day, added_minutes) select goal_id, $2::date, 95 from plans where user_id = $1", [who, addDays(start, n)]);
}
if (process.env.MORE_HITS) await q("insert into pokes (from_id, to_id, day, kind) values ($1, $2, $4::date, 'scratch'), ($1, $3, $4::date, 'bonk'), ($1, $5, $4::date, 'slipper')", [asha, kabir, meera, today, ravi]);
process.exit(0);
