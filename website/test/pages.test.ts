import assert from "node:assert/strict";
import { existsSync, globSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

// Code that runs in the browser breaks the whole page if it reaches something only the server has, however far down.
test("nothing that runs in the browser pulls in server code", () => {
  const file = (from: string, to: string) => { const base = to.startsWith("@/") ? to.slice(2) : path.join(path.dirname(from), to); return ["", ".ts", ".tsx"].map((e) => base + e).find((f) => /\.tsx?$/.test(f) && existsSync(f)); };
  const follow = (f: string, way: string[]) => {
    if (way.includes(f)) return;
    const code = readFileSync(f, "utf8"); if (/^"use server"/.test(code)) return; // called over the network, so it stays there
    for (const [, what, to] of code.matchAll(/^(?:import|export) (?!type )([^;]*?)from "([^"]+)"/gm)) {
      if (/^\{(\s*type [^,}]+,?)+\s*\}\s*$/.test(what)) continue;
      assert.ok(!to.startsWith("node:"), [...way, f, to].join(" → "));
      const next = /^[.@]/.test(to) && file(f, to); if (next) follow(next, [...way, f]);
    }
  };
  for (const f of globSync("app/**/*.tsx")) if (/^"use client"/.test(readFileSync(f, "utf8"))) follow(f, []);
});
