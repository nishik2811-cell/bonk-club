// Lecture files someone adds to a plan. They're read in the browser: only the name, the length and a few words from each page are sent.
export type Lecture = { name: string; pages: number; words: number; text: string; hours?: number; hard?: 1 | 2 | 3; exam?: string | null }; // hours and hard: the planner's guess
export const MOST_LECTURES = 20, MOST_FILE = 100e6;
const OUTLINE = 2000, MOST_PAGES = 400;
const tidy = (s: unknown, most: number) => (typeof s === "string" ? s : "").normalize("NFC").replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, most).trim();

// The start of each page with its number, which is mostly the headings. A long file skips some.
export function outline(name: string, all: number, pages: string[]): Lecture {
  const every = Math.ceil(pages.length / 70), room = Math.max(18, Math.floor((OUTLINE * every) / Math.max(1, pages.length)) - 8);
  const text = pages.flatMap((t, i) => { const s = i % every ? "" : tidy(t, room); return s ? [`${i + 1}: ${s}`] : []; }).join(" | ");
  return { name: tidy(name.replace(/\.(pdf|pptx)$/i, ""), 80) || "Lecture", pages: all, words: pages.reduce((n, t) => n + (t.match(/\S+/g)?.length ?? 0), 0), text: text.slice(0, OUTLINE) };
}

// A .pptx is a zip with one small file per slide.
async function slides(file: Blob): Promise<string[]> {
  const b = new Uint8Array(await file.arrayBuffer()), v = new DataView(b.buffer), utf = new TextDecoder(), out: { n: number; text: string }[] = [];
  let end = b.length - 22; while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("not a zip");
  for (let i = v.getUint16(end + 10, true), at = v.getUint32(end + 16, true); i > 0; i--) {
    const how = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), name = v.getUint16(at + 28, true), from = v.getUint32(at + 42, true);
    const slide = /^ppt\/slides\/slide(\d+)\.xml$/.exec(utf.decode(b.subarray(at + 46, at + 46 + name)));
    if (slide) {
      const start = from + 30 + v.getUint16(from + 26, true) + v.getUint16(from + 28, true), part = new Blob([b.slice(start, start + size)]);
      const xml = await (how === 8 ? new Response(part.stream().pipeThrough(new DecompressionStream("deflate-raw"))) : part).text();
      out.push({ n: Number(slide[1]), text: [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join(" ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&") });
    }
    at += 46 + name + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  return out.sort((x, y) => x.n - y.n).map((s) => s.text); // ponytail: by file number, which is nearly always the order they're shown in
}
export async function readLecture(file: File): Promise<Lecture | string> {
  if (file.size > MOST_FILE) return `${file.name} is too big.`;
  try {
    if (/\.pptx$/i.test(file.name)) { const all = await slides(file); return all.length ? outline(file.name, all.length, all) : `${file.name} has no slides in it.`; }
    if (!/\.pdf$/i.test(file.name)) return `${file.name} isn't a PDF or a .pptx. Save it as one of those first.`;
    const pdf = await import("pdfjs-dist"); pdf.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
    const task = pdf.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }), doc = await task.promise, pages: string[] = [];
    for (let i = 1; i <= Math.min(doc.numPages, MOST_PAGES); i++) { const page = await doc.getPage(i); pages.push((await page.getTextContent()).items.map((x) => ("str" in x ? x.str : "")).join(" ")); page.cleanup(); }
    const n = doc.numPages; await task.destroy();
    return outline(file.name, n, pages);
  } catch { return `${file.name} couldn't be read. If it has a password, take that off first.`; }
}

// ---- on the server
export function cleanLectures(sent: string): Lecture[] {
  let all: unknown; try { all = JSON.parse(sent || "[]"); } catch { return []; }
  const whole = (n: unknown, most: number) => (Number.isInteger(n) ? Math.max(0, Math.min(most, n as number)) : 0);
  return (Array.isArray(all) ? all : []).slice(0, MOST_LECTURES).flatMap((l) => { const name = tidy(l?.name, 80), pages = whole(l?.pages, 5000); return name && pages ? [{ name, pages, words: whole(l.words, 2e6), text: tidy(l.text, OUTLINE) }] : []; });
}
// Without the planner's guess: a few minutes a page, more when there's a lot on it.
export const roughHours = (l: Lecture) => Math.max(0.25, Math.min(12, Math.round((Math.max(l.pages * 2, l.words / 60) / 60) * 4) / 4));
const HARD = { 1: "easy", 2: "medium", 3: "hard" };
export const lectureText = (l: Lecture) => `"${l.name}", ${l.pages} pages, ${HARD[l.hard ?? 2]}, about ${l.hours ?? roughHours(l)} h`;
// How many of the plan's topics each lecture gets: long and hard ones more, short ones share. Some room stays for practice and revision.
export function shareOut(all: Lecture[], base: number, count: number): number[] {
  const need = all.map((l) => ((l.hours ?? roughHours(l)) * 60) / base), room = count > 6 ? count * 0.85 : count, scale = Math.min(1, room / need.reduce((n, x) => n + x, 0));
  return need.map((n) => Math.round(n * scale * 2) / 2);
}
// How long to study each day to get through them, with a quarter on top for practice and revision. More than 8 hours a day helps nobody.
export function lectureDay(all: Lecture[], studyDays: number) {
  const hours = all.reduce((n, l) => n + (l.hours ?? roughHours(l)), 0), day = (hours * 60 * 1.25) / Math.max(1, studyDays), least = Math.max(20, Math.min(480, Math.ceil(day / 5) * 5));
  return { minutes: Math.ceil(least / 4) * 5, why: `Your lectures take about ${Math.round(hours)} ${Math.round(hours) === 1 ? "hour" : "hours"} to learn, plus some practice and revision.${day > 480 ? " That's more than fits, so this covers what matters most." : ""}` };
}
export function lecturesAsk(all: Lecture[], base: number, count: number) {
  if (!all.length) return "";
  const share = shareOut(all, base, count), tight = all.reduce((n, l) => n + ((l.hours ?? roughHours(l)) * 60) / base, 0) > count;
  return `\nTheir lectures. How many entries each one gets comes from how long and how hard it is, so keep to that unless they ask for something else:
${all.map((l, i) => `- ${lectureText(l)}: ${share[i] < 1 ? "part of an entry, joined with a lecture next to it" : `${Math.round(share[i])} ${Math.round(share[i]) === 1 ? "entry" : "entries"}`}. What's on its pages: ${l.text || "(no text could be read)"}`).join("\n")}
The topic says what it's about, like "BCNF and 3NF", never just a lecture and page numbers. The task names the lecture and its pages. Split a long one where its subject changes. Give the hardest parts more time than the easy ones. Skip what they've covered already. ${tight ? "There isn't time for everything, so cover what matters most in each." : "Use the entries left over for practice, revision and anything the goal needs that isn't in the lectures."}\n`;
}
