import assert from "node:assert/strict";
import { before, test } from "node:test";
import * as a from "../lib/auth.ts";
import { localDb, type Query } from "../lib/db.ts";
import * as f from "../lib/friends.ts";
import * as p from "../lib/picture.ts";

let q: Query;
before(async () => { q = await localDb(); });
// The start of a JPEG: an APP0 part, then the part that says how big it is.
const jpeg = (w = p.SIDE, h = p.SIDE, extra = 40) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 1, 0xff, 0xc0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, 3, ...Array(extra).fill(7)]);
async function person(name: string) {
  const id = String(await a.register(q, { name, email: `${name}@secret.example`, password: "test horse 42", timeZone: "UTC" }));
  await q("update users set email_verified_at = now() where id = $1", [id]);
  return id;
}

test("only a small square JPEG counts as a picture", () => {
  assert.equal(p.isPicture(jpeg()), true);
  for (const bad of [jpeg(65000, 65000), jpeg(320, 321), jpeg(320, 320, p.MOST_BYTES), new Uint8Array(), new Uint8Array([0xff, 0xd8]), new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]), new TextEncoder().encode("<svg onload=alert(1)>")]) assert.equal(p.isPicture(bad), false);
});
test("a picture shows with its owner, gets a new address when it changes, and goes away with them", async () => {
  const x = await person("xena"), y = await person("yuri");
  const seen = async () => (await f.search(q, y, "xena"))[0].picture;
  assert.equal(await seen(), null);
  assert.equal(await p.savePicture(q, x, new TextEncoder().encode("nope")), false);
  assert.equal(await p.savePicture(q, x, jpeg()), true);
  const first = (await seen())!;
  assert.deepEqual(new Uint8Array((await p.pictureBy(q, first))!), jpeg());
  await p.savePicture(q, x, jpeg(320, 320, 50));
  const second = (await seen())!;
  assert.notEqual(second, first);
  assert.equal(await p.pictureBy(q, first), undefined);
  await p.removePicture(q, y); // someone else's stays
  assert.equal(await seen(), second);
  await p.removePicture(q, x);
  assert.equal(await seen(), null);
  await p.savePicture(q, x, jpeg());
  await q("delete from users where id = $1", [x]);
  assert.equal((await q("select 1 from pictures")).length, 0);
});
