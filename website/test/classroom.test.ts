import assert from "node:assert/strict";
import { afterEach, before, beforeEach, test } from "node:test";
import { localDb, type Query } from "../lib/db.ts";
import * as c from "../lib/classroom.ts";

let q: Query, n = 0, reply: (url: URL, body: string) => Response, asked: URL[] = [];
const real = globalThis.fetch, says = console.error, NOW = Date.UTC(2026, 11, 25, 12), scope = "https://www.googleapis.com/auth/classroom.courses.readonly https://www.googleapis.com/auth/classroom.coursework.me.readonly";
before(async () => { q = await localDb(); Object.assign(process.env, { AUTH_SECRET: "x".repeat(40), GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "s", SITE_URL: "http://localhost:3000" }); });
beforeEach(() => { asked = []; console.error = () => {}; globalThis.fetch = (async (u: any, o: any) => { const url = new URL(String(u)); asked.push(url); return reply(url, String(o?.body ?? "")); }) as any; });
afterEach(() => { globalThis.fetch = real; console.error = says; });
const person = async () => String((await q("insert into users (name, email, email_verified_at) values ('T', $1, now()) returning id", [`c${++n}@example.com`]))[0].id);
const on = (day: number, dueTime?: object) => ({ dueDate: { year: 2026, month: 12, day }, ...(dueTime && { dueTime }) });
const work: Record<string, any[]> = { "1": [{ id: "a", title: " Trees\n", alternateLink: "https://classroom.google.com/x", ...on(27, { hours: 18, minutes: 29 }) }, { id: "b", title: "In", ...on(28) }, { id: "back", title: "Marked", ...on(28) }, { id: "un", title: "Taken back", alternateLink: "javascript:alert(1)", ...on(26) }, { id: "old", title: "Old", ...on(1) }, { id: "free", title: "No date" }], "2": [{ id: "a", title: "Lab", ...on(24) }] };
const google = (broken = "") => (url: URL) => {
  if (url.pathname === "/token") return Response.json({ access_token: "acc", refresh_token: "ref", scope });
  if (url.pathname === "/v1/courses") return Response.json(url.searchParams.get("pageToken") ? { courses: [{ id: "2", name: "Physics" }] } : { courses: [{ id: "1", name: "CS" }], nextPageToken: "p" });
  const id = url.pathname.split("/")[3];
  if (id === broken) return new Response("", { status: 403 });
  if (url.pathname.endsWith("/studentSubmissions")) return Response.json({ studentSubmissions: [{ courseWorkId: "b", state: "TURNED_IN" }, { courseWorkId: "back", state: "RETURNED" }, { courseWorkId: "un", state: "RECLAIMED_BY_STUDENT" }] });
  return Response.json({ courseWork: work[id] });
};

test("due dates are UTC, and a missing time means the end of the day", () => {
  assert.equal(c.dueAt(on(27, { hours: 18, minutes: 29 })), Date.UTC(2026, 11, 27, 18, 29));
  assert.equal(c.dueAt(on(27, {})), Date.UTC(2026, 11, 27)); assert.equal(c.dueAt(on(27)), Date.UTC(2026, 11, 27, 23, 59)); assert.equal(c.dueAt({}), null);
  const say = (t: number) => c.dueText(t, NOW, "Asia/Kolkata");
  assert.deepEqual([say(Date.UTC(2026, 11, 25, 18, 29)), say(Date.UTC(2026, 11, 25, 18, 31)), say(NOW - 60e3), say(NOW - 864e5), say(Date.UTC(2027, 0, 10, 4))], ["Today, 23:59", "Tomorrow, 00:01", "Was due at 17:29", "1 day late", "Jan 10, 09:30"]);
});
test("the key is stored encrypted", async () => {
  const s = c.seal("secret"); assert.notEqual(s, c.seal("secret")); assert.equal(c.unseal(s), "secret");
  assert.throws(() => c.unseal(s.slice(0, -2) + (s.endsWith("AA") ? "BB" : "AA")));
  reply = google(); const u = await person(); await c.connect(q, u, "code");
  assert.ok(!(await q("select token from classroom where user_id = $1", [u]))[0].token.includes("ref"));
});
test("only open work with a date, from every page, and only yours", async () => {
  reply = google(); const u = await person(), other = await person();
  assert.equal(await c.connect(q, u, "code"), "connected"); await c.sync(q, u, NOW);
  assert.deepEqual((await c.homeworkOf(q, u)).map((w) => [w.id, w.title, w.course, w.link]), [["2/a", "Lab", "Physics", null], ["1/un", "Taken back", "CS", null], ["1/a", "Trees", "CS", "https://classroom.google.com/x"]]);
  assert.deepEqual(await c.homeworkOf(q, other), []);
  assert.ok(asked.some((x) => x.searchParams.get("studentId") === "me" && x.searchParams.get("courseStates") === "ACTIVE"));
});
test("handing in clears it, and a class that can't be read keeps its list", async () => {
  reply = google(); const u = await person(); await c.connect(q, u, "code"); await c.sync(q, u, NOW);
  const had = work["1"]; work["1"] = [];
  reply = google("2"); await c.sync(q, u, NOW); work["1"] = had;
  assert.deepEqual((await c.homeworkOf(q, u)).map((w) => w.id), ["2/a"]);
  reply = () => new Response("", { status: 503 }); await c.sync(q, u, NOW);
  assert.equal((await c.homeworkOf(q, u)).length, 1); assert.equal((await c.linkOf(q, u))!.expired, false);
});
test("it says why Classroom said no, and forgets it once it works", async () => {
  reply = google(); const u = await person(); await c.connect(q, u, "code"); const no = (error: object) => (url: URL) => (url.pathname === "/token" ? Response.json({ access_token: "a", scope: `${scope} https://www.googleapis.com/auth/classroom.announcements.readonly https://www.googleapis.com/auth/classroom.courseworkmaterials.readonly` }) : Response.json({ error }, { status: 403 }));
  for (const [error, why] of [[{ message: "@ClassroomApiDisabled The user is not permitted to access the Classroom API.", status: "PERMISSION_DENIED" }, "blocked"], [{ message: "@ClassroomDisabled The user is not permitted to access Classroom.", status: "PERMISSION_DENIED" }, "blocked"],
    [{ message: "Google Classroom API has not been used in project 1 before or it is disabled.", status: "PERMISSION_DENIED", details: [{ "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "SERVICE_DISABLED" }] }, "off"], [{ message: "No", status: "PERMISSION_DENIED" }, "failed"]] as const) {
    reply = no(error); await c.sync(q, u, NOW); assert.equal((await c.linkOf(q, u))!.problem, why); assert.equal(await c.posted(q, u), why);
  }
  reply = google(); await c.sync(q, u, NOW); assert.equal((await c.linkOf(q, u))!.problem, null);
});
test("a connection Google has ended says so, and unticked boxes aren't saved", async () => {
  reply = google(); const u = await person(); await c.connect(q, u, "code");
  reply = () => Response.json({ error: "invalid_grant" }, { status: 400 }); await c.sync(q, u);
  assert.equal((await c.linkOf(q, u))!.expired, true); assert.equal(await c.isStale(q, u), false);
  reply = google(); await c.connect(q, u, "code"); assert.equal((await c.linkOf(q, u))!.expired, false);
  const v = await person(); reply = () => Response.json({ access_token: "a", refresh_token: "r", scope: scope.split(" ")[0] });
  assert.equal(await c.connect(q, v, "code"), "unticked"); assert.equal(await c.linkOf(q, v), undefined);
});
test("disconnecting removes everything, also when Google can't be reached", async () => {
  reply = google(); const u = await person(); await c.connect(q, u, "code");
  reply = () => { throw new Error("offline"); }; await c.disconnect(q, u);
  assert.equal(asked.at(-1)!.pathname, "/revoke"); assert.deepEqual([await c.linkOf(q, u), await c.homeworkOf(q, u)], [undefined, []]);
});

test("the coursework permission counts under Google's other name for it too", async () => {
  const v = await person(); reply = () => Response.json({ access_token: "a", refresh_token: "r", scope: scope.replace("coursework.me", "student-submissions.me") });
  assert.equal(await c.connect(q, v, "code"), "connected");
});

test("lectures come by class, newest first, without what can't be read, and only with permission", async () => {
  const more = ["courseworkmaterials", "announcements"].map((s) => `https://www.googleapis.com/auth/classroom.${s}.readonly`), file = (id: string, title: string, alternateLink = "https://drive.google.com/x") => ({ driveFile: { driveFile: { id, title, alternateLink } } });
  const lists: Record<string, object> = { "1/courseWorkMaterials": { courseWorkMaterial: [{ title: "Unit 1", creationTime: "2026-11-01T00:00:00Z", materials: [file("a", "L1.pdf"), file("b", "L1.mp4"), file("p", "L2.ppt"), { link: { url: "https://x" } }] }] }, "1/announcements": { announcements: [{ text: " Slides\nfor today", creationTime: "2026-12-01T00:00:00Z", materials: [file("c", "Joins v1.2", "https://docs.google.com/presentation/d/c"), file("a", "L1.pdf")] }] } };
  let given = scope; const classes = (url: URL) => url.pathname === "/token" ? Response.json({ access_token: "acc", refresh_token: "ref", scope: given }) : url.pathname === "/v1/courses" ? google()(url) : /Materials|announcements/.test(url.pathname) ? (url.pathname.includes("/2/ann") ? new Response("", { status: 403 }) : Response.json(lists[url.pathname.slice("/v1/courses/".length)] ?? {})) : google()(url);
  const u = await person(); assert.equal(await c.posted(q, u), "connect");
  reply = classes; await c.connect(q, u, "code"); assert.equal(await c.posted(q, u), "again"); // connected before this existed
  given = `${scope} ${more.join(" ")}`; const got = await c.posted(q, u); assert.ok(Array.isArray(got));
  assert.deepEqual(got.map((x) => [x.name, x.files.map((f) => [f.id, f.post]), x.other, x.failed]), [["CS", [["a", "Slides for today"], ["c", "Slides for today"], ["p", "Unit 1"]], 1, false], ["Physics", [], 0, true]]);
  given = `${scope} ${more[0]}`; asked = []; await c.posted(q, u); assert.ok(!asked.some((x) => x.pathname.endsWith("/announcements"))); // only what was allowed
  reply = () => Response.json({ error: "invalid_grant" }, { status: 400 }); assert.equal(await c.posted(q, u), "again"); assert.equal((await c.linkOf(q, u))!.expired, true);
  assert.deepEqual(new URL(c.classroomUrl("s")).searchParams.get("scope")!.split(" ").filter((s) => more.includes(s)), more);
});

test("homework can be hidden here, and stays hidden after the next check", async () => {
  const me = String((await q("insert into users (name, email) values ('H', 'hide@secret.example') returning id"))[0].id), other = String((await q("insert into users (name, email) values ('O', 'other@secret.example') returning id"))[0].id);
  for (const u of [me, other]) { await q("insert into classroom (user_id, token) values ($1, 'x')", [u]); await q("insert into homework (user_id, course_id, id, course, title, due_at) values ($1, '7', '1', 'DBMS', 'Sheet 1', now()), ($1, '7', '2', 'DBMS', 'Sheet 2', now())", [u]); }
  await c.hideWork(q, me, "7/1"); assert.deepEqual([(await c.homeworkOf(q, me)).map((w) => w.title), (await c.homeworkOf(q, other)).length, await c.hiddenWork(q, me)], [["Sheet 2"], 2, 1]);
  await q("insert into homework (user_id, course_id, id, course, title, due_at) values ($1, '7', '1', 'DBMS', 'Sheet 1', now()) on conflict (user_id, course_id, id) do update set title = excluded.title", [me]); assert.equal((await c.homeworkOf(q, me)).length, 1);
  await c.showWork(q, me); assert.equal((await c.homeworkOf(q, me)).length, 2);
});
test("the key for picked Drive files is only taken when Google gave that permission", async () => {
  const drive = "https://www.googleapis.com/auth/drive.file"; assert.equal(new URL(c.driveUrl("s")).searchParams.get("scope"), drive);
  reply = () => Response.json({ access_token: "k", expires_in: 3600, scope: drive }); const k = await c.driveKey("code"); assert.equal(k!.value, "k"); assert.ok(k!.until > Date.now() + 50 * 60e3 && k!.until < Date.now() + 60 * 60e3);
  reply = () => Response.json({ access_token: "k", scope: "openid" }); assert.equal(await c.driveKey("code"), null);
  reply = () => new Response("", { status: 500 }); await assert.rejects(c.driveKey("code"));
});
