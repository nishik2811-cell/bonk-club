import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { deflateRawSync, gunzipSync } from "node:zlib";
import { test } from "node:test";
import { brief, cleanLectures, lectureDay, inOrder, lecturesAsk, orderOf, outline, readLecture, shareOut, type Lecture } from "../lib/lectures.ts";
import { readWeights } from "../lib/planner.ts";

// The smallest zip that works, with one packed file per name.
function zip(files: [string, string][]) {
  const parts: Buffer[] = [], list: Buffer[] = []; let at = 0;
  for (const [name, text] of files) {
    const n = Buffer.from(name), d = deflateRawSync(text), a = Buffer.alloc(30), c = Buffer.alloc(46);
    a.writeUInt32LE(0x04034b50); a.writeUInt16LE(8, 8); a.writeUInt32LE(d.length, 18); a.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50); c.writeUInt16LE(8, 10); c.writeUInt32LE(d.length, 20); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(a, n, d); list.push(c, n); at += 30 + n.length + d.length;
  }
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...parts, ...list, end]));
}
const slide = (t: string) => `<p:sld><a:t>${t}</a:t><a:t>more</a:t></p:sld>`;

test("a PowerPoint is read slide by slide, in order", async () => {
  const l = (await readLecture(new File([zip([["ppt/slides/slide10.xml", slide("Last")], ["ppt/slides/slide2.xml", slide("B &amp; C")], ["ppt/slides/slide1.xml", slide("Intro")], ["ppt/notes.xml", "x"]])], "Lecture 1.pptx"))) as Lecture;
  assert.deepEqual(l, { name: "Lecture 1", pages: 3, words: 8, text: "1: Intro more | 2: B & C more | 3: Last more" });
  assert.match(String(await readLecture(new File(["hello"], "bad.pptx"))), /couldn't be read/); assert.match(String(await readLecture(new File(["x"], "old.ppt"))), /couldn't be read/);
});
test("an old PowerPoint is read in the order it's shown, with what was typed in boxes", async () => {
  const l = (await readLecture(new File([gunzipSync(readFileSync(new URL("./old.ppt.gz", import.meta.url)))], "Unit 2.ppt"))) as Lecture;
  assert.deepEqual([l.name, l.pages], ["Unit 2", 3]); assert.match(l.text, /^1: .*Threaded trees.* \| 2: .*Leftist trees.*meld.* \| 3: .*Loser trees/);
});
test("what's on every slide doesn't use up the room", () => {
  const l = outline("A.pdf", 6, ["Trees", "Heaps", "Graphs", "Tries", "Sorting", "Hashing"].map((t, i) => `Dept of CS Data Structures 2026 ${t} by hand ${i}`)); assert.match(l.text, /^1: Trees by hand 0 \| 2: Heaps by hand 1/); assert.equal(l.words, 60);
  const all = Array.from({ length: 20 }, (_, i) => outline(`L${i}`, 60, Array.from({ length: 60 }, (_, n) => `Page${n} ${"abc ".repeat(200)}x${n}`))); assert.ok(brief(all[0], 20).length <= 3000 && /60: Page59/.test(brief(all[0], 20)) && lecturesAsk(all, 60, 40).length < 75000);
});
test("a long file still fits, start to end", () => {
  const l = outline("Big.pdf", 700, Array.from({ length: 400 }, (_, i) => `Heading ${i + 1} ${"word ".repeat(200)}`));
  assert.ok(l.text.length <= 12000 && /\b39\d: Heading/.test(l.text), l.text.slice(-60)); assert.equal(l.pages, 700);
});
test("only what a lecture should have is kept from what's sent", () => {
  assert.deepEqual(cleanLectures("{bad"), []); assert.deepEqual(cleanLectures('{"a":1}'), []);
  assert.deepEqual(cleanLectures(JSON.stringify([{ name: "A\u0000", pages: 10, words: -4, text: "x".repeat(20000), hours: 500, hard: 9 }, { name: "", pages: 3 }, { name: "B" }, null])), [{ name: "A", pages: 10, words: 0, text: "x".repeat(12000) }]);
  assert.equal(cleanLectures(JSON.stringify(Array(50).fill({ name: "A", pages: 1 }))).length, 40);
});
test("long and hard lectures get more of the plan, and short ones share", () => {
  const l = (name: string, hours: number, hard: 1 | 2 | 3): Lecture => ({ name, pages: 40, words: 900, text: "1: Intro", hours, hard }), all = [l("Joins", 1.5, 1), l("Normal forms", 6, 3), l("Intro", 0.5, 1)];
  assert.deepEqual(shareOut(all, 90, 14), [1, 4, 0.5]); const ask = lecturesAsk(all, 90, 14);
  assert.match(ask, /"Normal forms", 40 pages, hard, about 6 h: 4 entries/); assert.match(ask, /"Joins".*: 1 entry\b/); assert.match(ask, /"Intro", .*part of an entry/); assert.match(ask, /entries left over/);
  assert.ok(shareOut(all, 90, 3).reduce((a, b) => a + b) <= 3.5); assert.match(lecturesAsk(all, 90, 3), /isn't time for everything/); assert.equal(lecturesAsk([], 90, 3), "");
});
test("left empty, the time a day comes from the lectures", () => {
  const all = [{ name: "A", pages: 60, words: 900, text: "", hours: 16 }]; assert.deepEqual(lectureDay(all, 7), { minutes: 220, why: "Your lectures take about 16 hours to learn, plus some practice and revision." });
  assert.equal(lectureDay(all, 1).minutes, 600); assert.match(lectureDay(all, 1).why, /more than fits/); assert.equal(lectureDay(all, 300).minutes, 25);
});
test("what the planner thinks of each lecture is checked, and guessed where it says nothing", () => {
  const all = cleanLectures(JSON.stringify([{ name: "A", pages: 60, words: 100 }, { name: "B", pages: 60, words: 100 }, { name: "C", pages: 5, words: 10 }])), exams = [{ id: "7" }] as any;
  const got = readWeights('{"lectures":[{"n":1,"hours":99,"hard":3,"subject":1},{"n":3,"hours":"lots","hard":8,"subject":4}]}', all, exams).map((l) => [l.hours, l.hard, l.exam]);
  assert.deepEqual(got, [[12, 3, "7"], [2, 2, null], [0.25, 2, null]]); assert.throws(() => readWeights("{}", all));
});
test("lectures go by their number, whichever was added first", () => {
  const names = (...n: string[]) => inOrder(n.map((name) => ({ name, pages: 9, words: 90, text: "" }))).map((l) => l.name);
  assert.deepEqual(names("L30 Transaction-1", "L31 Transaction-2", "L27 FD-1", "L9 ER"), ["L9 ER", "L27 FD-1", "L30 Transaction-1", "L31 Transaction-2"]);
  assert.deepEqual(names("Unit 2 L1", "Unit 1 L5", "Unit 1"), ["Unit 1", "Unit 1 L5", "Unit 2 L1"]); assert.deepEqual(names("Joins", "L2", "Algebra"), ["Joins", "L2", "Algebra"]);
  const l = (name: string, at?: number, place?: number) => ({ name, pages: 9, words: 90, text: "", at, place }), to = (...all: Lecture[]) => orderOf(all)?.map((x) => x.name);
  assert.deepEqual(to(l("Joins", 300), l("L2", 100), l("Algebra", 200)), ["L2", "Algebra", "Joins"], "by the day they were uploaded"); assert.deepEqual(to(l("L2", 1), l("L1", 9)), ["L1", "L2"], "numbers come first");
  assert.equal(to(l("Joins", 300), l("Algebra")), undefined); assert.equal(to(l("Joins", 5), l("Algebra", 5)), undefined); assert.deepEqual(to(l("L1", 1), l("L2", 2, 2), l("L3", 3, 1)), ["L3", "L2", "L1"], "what they said wins");
  assert.equal(cleanLectures(JSON.stringify([{ ...l("A", 1766000000000), place: 3 }]))[0].at, 1766000000000); assert.ok(!("place" in cleanLectures(JSON.stringify([l("A", 1, 3)]))[0]));
  assert.match(lecturesAsk(["L30 B", "L27 A"].map((name) => ({ name, pages: 9, words: 90, text: "" })), 45, 9), /"L27 A"[^]*"L30 B"/);
});
