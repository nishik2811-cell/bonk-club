import assert from "node:assert/strict";
import { test } from "node:test";
import { here, isHere, quiet, saveQuiet, stir } from "../lib/quiet.ts";

process.env.VERCEL = "1"; // here that means the stand-in cache Vercel's own package keeps in memory
test("a quiet answer is kept until something happens to that person", async () => {
  const t = Date.now() - 1000;
  await saveQuiet("a", "1", { focus: 25, before: "Physics" }, t); await saveQuiet("b", "2", { focus: 50, before: null }, t);
  assert.deepEqual([await quiet("a"), await quiet("b")], [{ focus: 25, before: "Physics", id: "1" }, { focus: 50, before: null, id: "2" }]);
  await stir("1");
  assert.equal(await quiet("a") ?? null, null); assert.deepEqual(await quiet("b"), { focus: 50, before: null, id: "2" });
});
test("a round that starts while the notch is asking isn't missed", async () => {
  const asked = Date.now(); await stir("3");
  await saveQuiet("c", "3", { focus: 25, before: null }, asked);
  assert.equal(await quiet("c") ?? null, null);
});
test("the notch hears when that person has the site open, and only theirs", async () => {
  await here("7");
  assert.deepEqual([await isHere("7"), await isHere("8"), await isHere(undefined)], [true, false, false]);
});
