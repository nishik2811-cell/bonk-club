import assert from "node:assert/strict";
import { before, test } from "node:test";
import { personFor, sha256, startLogin } from "../lib/auth.ts";
import { localDb, type Query } from "../lib/db.ts";
import * as n from "../lib/notch.ts";

let q: Query, u: string;
before(async () => { q = await localDb(); u = String((await q("insert into users (name, email, email_verified_at) values ('T', 't@example.com', now()) returning id"))[0].id); });

test("a code works once, only with the notch's own secret, and not for long", async () => {
  const code = await n.offerNotch(q, u, sha256("secret"));
  assert.equal(await n.redeemNotch(q, code, "a guess"), null);
  assert.equal(await n.redeemNotch(q, "a guess", "secret"), null);
  assert.ok(await n.redeemNotch(q, code, "secret"));
  assert.equal(await n.redeemNotch(q, code, "secret"), null);
  const old = await n.offerNotch(q, u, sha256("secret"));
  await q("update email_tokens set expires_at = now() - interval '1 second' where purpose = 'notch'");
  assert.equal(await n.redeemNotch(q, old, "secret"), null);
});
test("the notch's key isn't a sign-in, and a sign-in isn't a notch's key", async () => {
  const site = await startLogin(q, u), key = (await n.redeemNotch(q, await n.offerNotch(q, u, sha256("s")), "s"))!;
  assert.equal((await personFor(q, key, "notch"))?.id, u);
  assert.equal(await personFor(q, key), null);
  assert.equal(await personFor(q, site, "notch"), null);
  assert.equal(await n.hasNotch(q, u), true);
  await n.dropNotch(q, u);
  assert.equal(await n.hasNotch(q, u), false);
  assert.equal(await personFor(q, key, "notch"), null);
  assert.equal((await personFor(q, site))?.id, u, "disconnecting must not sign them out of the site");
});
test("only a port on this computer and a real challenge are accepted", () => {
  const c = sha256("x");
  assert.equal(n.goodAsk("45678", c), true);
  for (const port of ["80", "70000", "45678@evil.com", "45678/x", "", undefined, ["45678"]]) assert.equal(n.goodAsk(port, c), false, String(port));
  assert.equal(n.goodAsk("45678", "short"), false);
});
