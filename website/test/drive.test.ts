import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { allowed, openFile } from "../lib/drive.ts";

const real = globalThis.fetch, says = console.error, PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
let asked: { url: string; headers: Record<string, string> }[] = [];
const drive = (about: object | number, file: string | number = "x") => { asked = []; console.error = () => {}; globalThis.fetch = (async (url: any, o: any) => { asked.push({ url: String(url), headers: o.headers }); const a = asked.length === 1 ? about : file; return typeof a === "number" ? new Response("no", { status: a }) : new Response(typeof a === "string" ? a : JSON.stringify(a)); }) as any; };
afterEach(() => { globalThis.fetch = real; console.error = says; });

test("a PDF or PowerPoint is downloaded, and Google's own slides come as a PDF", async () => {
  drive({ name: "Lecture 5.pptx", mimeType: PPTX, size: "900", capabilities: { canDownload: true } }, "slides");
  const f = (await openFile({ id: "a/b", resourceKey: "k1" }, "tok")) as File; assert.deepEqual([f.name, await f.text()], ["Lecture 5.pptx", "slides"]);
  assert.match(asked[1].url, /files\/a%2Fb\?alt=media/); assert.deepEqual(asked[1].headers, { Authorization: "Bearer tok", "X-Goog-Drive-Resource-Keys": "a/b/k1" });
  drive({ name: "Unit 1", mimeType: "application/vnd.google-apps.presentation" }); assert.equal(((await openFile({ id: "c" }, "tok")) as File).name, "Unit 1.pdf"); assert.match(asked[1].url, /files\/c\/export\?mimeType=application%2Fpdf$/);
});
test("a file that can't be opened says why, and isn't downloaded", async () => {
  drive({ name: "Notes", mimeType: "application/pdf", capabilities: { canDownload: false } }); assert.match(String(await openFile({ id: "a" }, "t")), /turned off downloading/); assert.equal(asked.length, 1);
  drive({ name: "Big", mimeType: "application/pdf", size: "200000000" }); assert.match(String(await openFile({ id: "a" }, "t")), /too big/); assert.equal(asked.length, 1);
  drive(404); assert.match(String(await openFile({ id: "a" }, "t")), /Download it and add it here/);
  drive({ name: "Unit 2", mimeType: "application/pdf" }, 403); assert.match(String(await openFile({ id: "a" }, "t")), /wouldn't open Unit 2/);
});
test("files allowed before aren't asked for again", async () => {
  globalThis.fetch = (async (url: any) => new Response("{}", { status: /files\/(a|c)\?/.test(String(url)) ? 200 : 404 })) as any; assert.deepEqual(await allowed(["a", "b", "c"], "t"), ["a", "c"]);
});
