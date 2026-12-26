import assert from "node:assert/strict";
import { test } from "node:test";
import { quiet, saveQuiet, stir } from "../lib/quiet.ts";

process.env.VERCEL = "1"; // here that means the stand-in cache Vercel's own package keeps in memory
test("a quiet answer is kept until something happens to that person", async () => {
  const t = Date.now() - 1000;
  await saveQuiet("a", "1", { focus: 25, before: "Physics" }, t); await saveQuiet("b", "2", { focus: 50, before: null }, t);
  assert.deepEqual([await quiet("a"), await quiet("b")], [{ focus: 25, before: "Physics" }, { focus: 50, before: null }]);
  await stir("1");
  assert.equal(await quiet("a") ?? null, null); assert.deepEqual(await quiet("b"), { focus: 50, before: null });
});
test("a round that starts while the notch is asking isn't missed", async () => {
  const asked = Date.now(); await stir("3");
  await saveQuiet("c", "3", { focus: 25, before: null }, asked);
  assert.equal(await quiet("c") ?? null, null);
});
