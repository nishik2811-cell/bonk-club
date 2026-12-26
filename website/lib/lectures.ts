// Lecture files someone adds to a plan. They're read in the browser: only the name, the length and words from their pages are sent.
export type Lecture = { name: string; pages: number; words: number; text: string; hours?: number; hard?: 1 | 2 | 3; exam?: string | null; about?: string; at?: number; place?: number }; // hours, hard and about: the planner's guess. at: when it was uploaded. place: where they said it goes
export const MOST_LECTURES = 40, MOST_FILE = 100e6;
const OUTLINE = 12000, MOST_PAGES = 400, FOR_ALL = 60000; // letters: from one lecture, and from all of them in one question to the AI
const tidy = (s: unknown, most: number) => (typeof s === "string" ? s : "").normalize("NFC").replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, most).trim();

// The department, course and teacher's name that sit on every slide would use up the room, so three words in a row that are on most pages are left out.
export function plainPages(pages: string[]): string[] {
  const split = pages.map((t) => t.match(/\S+/g) ?? []), key = (w: string[], i: number) => w.slice(i, i + 3).join(" "), on = new Map<string, number>();
  if (pages.length < 5) return pages;
  for (const w of split) for (const k of new Set(w.slice(2).map((_, i) => key(w, i)))) on.set(k, (on.get(k) ?? 0) + 1);
  const often = (w: string[], i: number) => i >= 0 && i + 3 <= w.length && on.get(key(w, i))! > pages.length * 0.6;
  return split.map((w) => w.filter((_, i) => !often(w, i) && !often(w, i - 1) && !often(w, i - 2)).join(" "));
}
export const nameOf = (file: string) => tidy(file.replace(/\.(pdf|pptx?)$/i, ""), 80) || "Lecture";
// The order they said, or else the numbers in the names (lecture 27 comes before lecture 30), or else the day each was uploaded.
// Nothing if there's no telling, and then the planner asks them.
export function orderOf(all: Lecture[]): Lecture[] | undefined {
  const sorted = (by: (a: Lecture, b: Lecture) => number) => [...all].sort(by);
  if (all.length < 2) return all;
  if (all.some((l) => l.place)) return sorted((a, b) => (a.place ?? 999) - (b.place ?? 999)); // ones added since go last
  const at = new Map(all.map((l) => [l, (l.name.match(/\d+/g) ?? []).map(Number)]));
  if ([...at.values()].every((n) => n.length)) return sorted((a, b) => { const x = at.get(a)!, y = at.get(b)!, i = x.findIndex((n, k) => n !== y[k]); return i < 0 ? x.length - y.length : x[i] - (y[i] ?? -1); });
  if (all.every((l) => l.at) && new Set(all.map((l) => l.at)).size > 1) return sorted((a, b) => a.at! - b.at!);
}
export const inOrder = (all: Lecture[]) => orderOf(all) ?? all;
export const askOrder = (all: Lecture[]) => `I can't tell which order your lectures go in: not all their names have a number, and I don't know when they were uploaded. For now it's ${all.map((l) => l.name).join(", then ")}. Is that right? If not, tell me the order.`.slice(0, 1500);
// What each page says, with its number. A long file gets the start of each page, and a very long one skips some.
export function outline(name: string, all: number, pages: string[]): Lecture {
  const every = Math.ceil(pages.length / 200), room = Math.max(18, Math.floor((OUTLINE * every) / Math.max(1, pages.length)) - 8);
  const text = plainPages(pages).flatMap((t, i) => { const s = i % every ? "" : tidy(t, room); return s ? [`${i + 1}: ${s}`] : []; }).join(" | ");
  return { name: nameOf(name), pages: all, words: pages.reduce((n, t) => n + (t.match(/\S+/g)?.length ?? 0), 0), text: text.slice(0, OUTLINE) };
}

// The same, shorter, when there are many: every page keeps its start, so the end of a lecture isn't lost.
export function brief(l: Lecture, many: number) {
  const most = Math.floor(FOR_ALL / many), pages = l.text.split(" | "), each = Math.max(18, Math.floor(most / pages.length) - 3);
  return (l.text.length > most ? pages.map((p) => p.slice(0, each)).join(" | ").slice(0, most) : l.text) || "(no text could be read)";
}

// An old .ppt is a small disk of its own, in sectors, with one long file of records in it. The document lists the slides in
// order; what's in the boxes someone drew is with each slide. ponytail: a presentation under 4 KB sits elsewhere and isn't read.
async function oldSlides(file: Blob): Promise<string[]> {
  const b = new Uint8Array(await file.arrayBuffer()), v = new DataView(b.buffer), u4 = (at: number) => v.getUint32(at, true), utf16 = new TextDecoder("utf-16le"), latin = new TextDecoder("latin1");
  if (u4(0) !== 0xe011cfd0) throw new Error("not a .ppt");
  const size = 1 << v.getUint16(30, true), at = (sector: number) => (sector + 1) * size, per = size / 4, table = Array.from({ length: 109 }, (_, i) => u4(76 + i * 4));
  for (let s = u4(68), n = u4(72); n > 0; n--) { for (let i = 0; i < per - 1; i++) table.push(u4(at(s) + i * 4)); s = u4(at(s) + (per - 1) * 4); }
  const chain = (s: number) => { const out: number[] = []; for (; s < 0xfffffffa && out.length <= b.length / size; s = u4(at(table[Math.floor(s / per)]) + (s % per) * 4)) out.push(s); return out; };
  const whole = (start: number) => { const all = chain(start), out = new Uint8Array(all.length * size); all.forEach((s, i) => out.set(b.subarray(at(s), at(s) + size), i * size)); return out; };
  const dir = whole(u4(48)), dv = new DataView(dir.buffer); let doc: Uint8Array | undefined;
  for (let e = 0; e < dir.length; e += 128) if (utf16.decode(dir.subarray(e, e + Math.max(0, dv.getUint16(e + 64, true) - 2))) === "PowerPoint Document") doc = whole(dv.getUint32(e + 116, true)).subarray(0, dv.getUint32(e + 120, true));
  if (!doc) throw new Error("no slides in it");
  const d = new DataView(doc.buffer, doc.byteOffset, doc.length), where = new Map<number, number>();
  const each = (from: number, to: number, on: (type: number, start: number, end: number, box: boolean, kind: number) => void) => { for (let p = from; p + 8 <= to;) { const first = d.getUint16(p, true), end = Math.min(to, p + 8 + d.getUint32(p + 4, true)); on(d.getUint16(p + 2, true), p + 8, end, (first & 15) === 15, first >> 4); p = end; } };
  const words = (from: number, to: number): string => { let out = ""; each(from, to, (type, s, e, box) => { out += type === 0xfa0 ? ` ${utf16.decode(doc!.subarray(s, e))}` : type === 0xfa8 ? ` ${latin.decode(doc!.subarray(s, e))}` : box ? words(s, e) : ""; }); return out; };
  let main: [number, number] | undefined;
  each(0, doc.length, (type, s, e) => {
    if (type === 0x3e8) main = [s, e]; // saved more than once: the last one counts
    if (type === 0x1772) for (let p = s; p + 4 <= e;) { const head = d.getUint32(p, true); p += 4; for (let i = 0; i < head >>> 20 && p + 4 <= e; i++, p += 4) where.set((head & 0xfffff) + i, d.getUint32(p, true)); }
  });
  const out: string[] = [];
  if (main) each(...main, (type, s, e, _, kind) => { if (type === 0xff0 && kind === 0) each(s, e, (t, a, z) => {
    if (t === 0x3f3) { const from = where.get(d.getUint32(a, true)); out.push(from !== undefined && from + 8 <= doc!.length && d.getUint16(from + 2, true) === 0x3ee ? words(from + 8, Math.min(doc!.length, from + 8 + d.getUint32(from + 4, true))) : ""); }
    else if (out.length && (t === 0xfa0 || t === 0xfa8)) out[out.length - 1] = `${(t === 0xfa0 ? utf16 : latin).decode(doc!.subarray(a, z))} ${out[out.length - 1]}`;
  }); });
  return out;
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
    if (/\.pptx?$/i.test(file.name)) { const all = await (/x$/i.test(file.name) ? slides : oldSlides)(file); return all.length ? outline(file.name, all.length, all) : `${file.name} has no slides in it.`; }
    if (!/\.pdf$/i.test(file.name)) return `${file.name} isn't a PDF or a PowerPoint. Save it as one of those first.`;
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
  return (Array.isArray(all) ? all : []).slice(0, MOST_LECTURES).flatMap((l) => { const name = tidy(l?.name, 80), pages = whole(l?.pages, 5000); return name && pages ? [{ name, pages, words: whole(l.words, 2e6), text: tidy(l.text, OUTLINE), ...(whole(l.at, 4e12) ? { at: l.at } : {}) }] : []; });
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
export function lecturesAsk(given: Lecture[], base: number, count: number) {
  const all = inOrder(given); if (!all.length) return "";
  const share = shareOut(all, base, count), tight = all.reduce((n, l) => n + ((l.hours ?? roughHours(l)) * 60) / base, 0) > count;
  return `\nTheir lectures. How many entries each one gets comes from how long and how hard it is, so keep to that unless they ask for something else:
${all.map((l, i) => `- ${lectureText(l)}: ${share[i] < 1 ? "part of an entry, joined with a lecture next to it" : `${Math.round(share[i])} ${Math.round(share[i]) === 1 ? "entry" : "entries"}`}. What's on its pages: ${brief(l, all.length)}`).join("\n")}
This plan is for learning these lectures. The goal is only what they call it: if that could mean something else, go by the lectures. Take the topics from what's on their pages, in their own words. Go through the lectures in the order they're listed here, the first one first, and each from its first page to its last. The search results are only for links that help with a topic: never take topics from them that aren't in the lectures.
The topic says what it's about, like "BCNF and 3NF", never just a lecture and page numbers. The task names the lecture and its pages, and what on them to learn or work through. Split a long one where its subject changes. Give the hardest parts more time than the easy ones. Skip what they've covered already. ${tight ? "There isn't time for everything, so cover what matters most in each." : "Use the entries left over to practise and revise what's in them."}\n`;
}
