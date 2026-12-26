// A stand-in for Google's sign-in, Google Classroom, the web search and the AI, for trying the site without real accounts. Never used by the real site.
import { createServer } from "node:http";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url"), notes = new Map();
// One page has a title in Hindi that came out broken, as some PDFs do.
// Open localhost:4999/say?no=blocked (or off) to have Classroom refuse, and /say to let it work again.
let no = "";
const NO = { blocked: { message: "@ClassroomApiDisabled The user is not permitted to access the Classroom API.", status: "PERMISSION_DENIED" }, off: { message: "Google Classroom API has not been used in project 1 before or it is disabled.", status: "PERMISSION_DENIED", details: [{ reason: "SERVICE_DISABLED" }] } };
createServer((req, res) => {
  const u = new URL(req.url, "http://localhost:4999");
  if (u.pathname === "/auth") {
    const code = (u.searchParams.get("scope").includes("classroom") ? "class" : u.searchParams.get("scope").includes("drive") ? "drive" : "") + String(Math.random()).slice(2); notes.set(code, u.searchParams.get("nonce"));
    const back = new URL(u.searchParams.get("redirect_uri")); back.searchParams.set("code", code); back.searchParams.set("state", u.searchParams.get("state"));
    return res.writeHead(302, { location: back.href }).end();
  }
  let body = ""; req.on("data", (d) => (body += d)).on("end", () => {
    const json = (o) => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(o));
    const form = new URLSearchParams(body), at = (days) => { const d = new Date(Date.now() + days * 864e5); return { dueDate: { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() }, dueTime: { hours: 18, minutes: 29 } }; };
    if (form.get("code")?.startsWith("drive")) return json({ access_token: "tok", expires_in: 3599, scope: "https://www.googleapis.com/auth/drive.file" });
    if (form.get("code")?.startsWith("class") || form.get("grant_type") === "refresh_token") return json({ access_token: "a", refresh_token: form.has("code") ? "r" : undefined, scope: "https://www.googleapis.com/auth/classroom.courses.readonly https://www.googleapis.com/auth/classroom.student-submissions.me.readonly https://www.googleapis.com/auth/classroom.courseworkmaterials.readonly https://www.googleapis.com/auth/classroom.announcements.readonly" });
    if (u.pathname === "/revoke") return json({});
    if (u.pathname === "/say") { no = u.searchParams.get("no") ?? ""; return json({ no }); }
    if (no && u.pathname.startsWith("/v1/courses")) return res.writeHead(403, { "content-type": "application/json" }).end(JSON.stringify({ error: { code: 403, ...NO[no] } }));
    if (u.pathname === "/v1/courses") return json({ courses: [{ id: "1", name: "Data Structures (15B11CI311)" }, { id: "2", name: "Physics Lab" }] });
    if (u.pathname.endsWith("/studentSubmissions")) return json({ studentSubmissions: [{ courseWorkId: "a", state: "CREATED" }, { courseWorkId: "b", state: "TURNED_IN" }] });
    const file = (id, title, link = "https://drive.google.com/file/d/" + id) => ({ driveFile: { driveFile: { id, title, alternateLink: link } } }), when = (days) => new Date(Date.now() - days * 864e5).toISOString();
    if (u.pathname === "/v1/courses/1/courseWorkMaterials") return json({ courseWorkMaterial: [{ title: "Unit 3: Normalization", creationTime: when(4), materials: [file("pdf1", "Lecture 5 Normalization.pdf"), file("old", "Lecture 5.ppt")] }, { title: "Unit 2: SQL", creationTime: when(12), materials: [file("pp1", "Lecture 3 SQL.pptx"), file("s1", "Joins, with examples", "https://docs.google.com/presentation/d/s1/edit")] }, ...Array.from({ length: 14 }, (_, i) => ({ title: "Unit 1", creationTime: when(20 + i), materials: [file("u" + i, `Lecture ${i + 1} notes.pdf`)] }))] });
    if (u.pathname === "/v1/courses/1/announcements") return json({ announcements: [{ text: "Dear students, please find the slides from today's class attached. Go through them before Monday.", creationTime: when(1), materials: [file("locked", "DBMS_L6_final(2).pdf")] }] });
    if (/courseWorkMaterials|announcements/.test(u.pathname)) return json({});
    if (u.pathname === "/v1/courses/1/courseWork") return json({ courseWork: [{ id: "a", title: "Assignment 4: balanced trees", alternateLink: "https://classroom.google.com/c/1/a/a", ...at(1) }, { id: "b", title: "Already handed in", ...at(2) }, { id: "c", title: "Quiz 2 on hashing", alternateLink: "https://classroom.google.com/c/1/a/c", ...at(-2) }] });
    if (u.pathname === "/v1/courses/2/courseWork") return json({ courseWork: [{ id: "d", title: "Lab report: diffraction", alternateLink: "https://classroom.google.com/c/2/a/d", ...at(6) }, { id: "e", title: "No due date" }] });
    if (u.pathname === "/search") return json({ results: ["Syllabus and exam pattern", "A free course with exercises", "दिल्लीदिश्िदिद्यालय"].map((title, i) => ({ title, url: `https://example.com/${i + 1}`, content: title })) });
    if (u.pathname === "/v1/chat/completions") {
      const asked = JSON.parse(body).messages[1].content;
      if (Array.isArray(asked)) { // a photo of a timetable
        const slots = [["09:00", "09:50"], ["10:00", "10:50"], ["11:00", "12:50"], ["02:00", "02:50"]], what = [["Data Structures", "lecture", "ASK", "G1"], ["Physics", "tutorial", "RVM", "TS6"], ["Programming Lab", "lab", "ASK", "CL3"], ["Maths", "lecture", "PKS", "FF2"], ["Economics", "lecture", "", "G4"]];
        const classes = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].flatMap((day, d) => [...slots.slice(0, d === 5 ? 2 : 4).map(([from, to], i) => { const [name, kind, teacher, room] = what[(d + i) % 5]; return { day, from, to, name, kind, teacher, room }; }), ...(d < 5 ? [{ day, from: "13:00", to: "14:00", name: "Lunch", kind: "break" }] : [])]);
        return setTimeout(() => json({ choices: [{ message: { content: "```json\n" + JSON.stringify({ classes }) + "\n```" } }] }), 2500);
      }
      if (JSON.parse(body).messages[0].content.includes('"hard"')) return json({ choices: [{ message: { content: JSON.stringify({ lectures: [...asked.matchAll(/Lecture (\d+): .*?, (\d+) pages/g)].map(([, n, pages]) => ({ n: Number(n), hours: pages / 15, hard: pages > 40 ? 3 : pages > 15 ? 2 : 1 })) }) } }] });
      if (JSON.parse(body).messages[0].content.includes('"total_hours"')) return json({ choices: [{ message: { content: JSON.stringify({ total_hours: 60, minutes: 150, why: "The course is about 60 hours with practice." }) } }] });
      if (JSON.parse(body).messages[0].content.includes('"remove"')) return json({ choices: [{ message: { content: JSON.stringify(/Physics/.test(asked.split("They say:")[1]) ? { say: "Added Physics on Monday at 9.", remove: [], change: [], add: [{ day: "Monday", from: "09:00", to: "09:50", name: "Physics", kind: "lecture", teacher: "", room: "G1" }] } : { say: "Moved your first class to 3.", remove: [], change: [{ n: 1, from: "15:00" }], add: [] }) } }] }); // the chat about a timetable
      if (JSON.parse(body).messages[0].content.includes('"say"')) { // the chat about a plan
        const now = asked.split("What they say now:")[1], weeks = Number(/(\d+) weeks?/.exec(now)?.[1]) || null, more = /know|skip|sick|easier|harder/.test(now);
        return setTimeout(() => json({ choices: [{ message: { content: JSON.stringify({ say: weeks || more ? `Okay, I'll ${weeks ? `make it ${weeks} weeks` : "move things around"} and keep the rest.` : "Two hours is the most time a day, so there's room to catch up. Want less?", change: more ? now.trim() : "", calendar: /revision/i.test(now) ? [{ n: 3, as: "Revision" }] : /yes|calendar/i.test(now) ? "all" : null, length: weeks && `${weeks} weeks`, days: null, minutes: null, goal: null, search: null }) } }] }), 1500);
      }
      const ask = JSON.parse(body).messages[1].content, n = Number(/exactly (\d+) days/.exec(ask)[1]), exams = [...ask.matchAll(/Subject (\d+): .*?exactly (\d+) days/g)], about = ["Limits and continuity", "Derivatives from scratch", "Chain rule and practice", "Curve sketching", "Integrals", "Integration by parts", "Revision and a past paper"];
      const some = (n, subject) => Array.from({ length: n }, (_, i) => ({ subject, topic: about[i % 7] + (i < 7 ? "" : `, part ${Math.floor(i / 7) + 1}`), task: "Read the chapter, then solve ten problems without looking at the answers.", sources: [(i % 3) + 1] })), days = exams.length ? exams.flatMap(([, k, n]) => some(Number(n), Number(k))) : some(n);
      return setTimeout(() => json({ choices: [{ message: { content: JSON.stringify({ note: "This fits if you keep to the daily time. Check your exam date with your college.", days }) } }] }), 2500);
    }
    const nonce = notes.get(form.get("code"));
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ id_token: [b64({}), b64({ iss: "https://accounts.google.com", aud: "test-client", exp: Date.now() / 1000 + 600, nonce, sub: "g1", email: "googler@example.com", email_verified: true, name: "Googler" }), "x"].join(".") }));
  });
}).listen(4999, "127.0.0.1");
