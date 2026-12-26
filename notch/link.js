// Keeps the notch in step with the site. The key it gets stays in here: the notch's page never sees it,
// and it is only ever sent to the site that gave it.
const { app, safeStorage, shell } = require("electron");
const { createHash, randomBytes } = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

// The site runs on free plans, so ask gently: often only when something is about to happen.
const QUIET = 15e3, NEAR = 3e3, SOON = 5e3, GIVE_UP = 5 * 60e3; // near: the site is open somewhere, so something may be pressed there

module.exports = async (address, show, struck) => {
  const url = new URL(address), site = url.origin, file = path.join(app.getPath("userData"), "link.json");
  if (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname)) throw new Error("the site must use https");
  let key = null, last = null, door = null, again, turn = 0, eager = 0;

  // ---- the key, locked with the computer's own password store when it has one
  const canLock = await safeStorage.isAsyncEncryptionAvailable().catch(() => false) && safeStorage.getSelectedStorageBackend?.() !== "basic_text";
  try {
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    if (saved.site === site) key = saved.locked ? (await safeStorage.decryptStringAsync(Buffer.from(saved.key, "base64"))).result : saved.key;
  } catch {} // not connected yet, or the password store has changed: connect again
  async function keep(k) {
    key = k;
    if (!k) return fs.rmSync(file, { force: true });
    fs.writeFileSync(file, JSON.stringify({ site, locked: canLock, key: canLock ? (await safeStorage.encryptStringAsync(k)).toString("base64") : k }), { mode: 0o600 });
  }
  const post = (where, body, headers = {}) => fetch(site + where, { method: "POST", redirect: "error", signal: AbortSignal.timeout(8000), headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

  const study = () => { shell.openExternal(site + "/study"); eager = Date.now() + 2 * 60e3; };
  // ---- the timer: ask what it says now, or press one of its buttons
  async function ask(word = "look") {
    clearTimeout(again);
    if (!key) return show({ linked: false, waiting: Boolean(door) });
    const mine = ++turn, used = key, [what, goal] = word.split(":"); // "start:12" starts that goal
    try {
      const r = await post("/api/notch", { do: what, goal }, { authorization: `Bearer ${used}` });
      const d = r.ok && (await r.json());
      if (Array.isArray(d.hits) && d.hits.length) struck(d.hits.slice(0, 3).map((h) => ({ kind: ["bonk", "scratch", "slipper"].find((k) => k === h.kind) ?? "bonk", name: String(h.name).slice(0, 40) }))); // told only once, so never dropped
      if (mine !== turn) return; // a later press has already asked
      if (r.status === 401) { await keep(null); return show({ linked: false }); } // disconnected on the site
      if (!r.ok) throw new Error("site: " + r.status);
      last = { linked: true, timer: d.timer, focus: d.focus, before: d.before, near: d.near, ahead: d.now - Date.now() };
      const goals = what === "goals" && !d.timer ? d.goals ?? [] : null;
      if (goals?.length === 1) return ask("start:" + goals[0].id); // nothing to choose between
      show(goals?.length ? { ...last, goals } : last);
      if (!d.timer && (what === "start" || goals?.length === 0)) study(); // no study goal yet: name one there
    } catch {
      if (mine !== turn) return;
      if (last) last.near = false; // no hurrying a site that isn't answering
      show({ linked: true, timer: null, focus: 25, ahead: 0, ...last, away: true }); // the countdown keeps going
    }
    const t = last?.timer, ends = t && (t.state === "studying" || t.state === "break") ? t.endsAt - Date.now() - last.ahead + 400 : Infinity;
    again = setTimeout(ask, Math.max(1000, Math.min(last?.near ? NEAR : Date.now() < eager ? SOON : QUIET, ends)));
  }

  // ---- connecting: the browser is sent to the site, and comes back to a door only this computer can reach
  function connect() {
    door?.close();
    const secret = randomBytes(32).toString("base64url"), mine = http.createServer(async (req, res) => {
      const code = new URLSearchParams(req.url.split("?")[1]).get("code");
      if (req.method !== "GET" || !code) return res.writeHead(404).end();
      try { // any page can knock here, so a wrong code changes nothing and the door stays open
        const r = await post("/api/notch/token", { code, secret });
        if (!r.ok) throw new Error("refused");
        await keep((await r.json()).key);
      } catch { return res.writeHead(400, { "content-type": "text/plain" }).end("That didn't work. Press Connect on Desk Cat again."); }
      res.writeHead(302, { location: site + "/connect?done=1", connection: "close" }).end();
      shut(); ask();
    });
    const shut = () => { clearTimeout(late); mine.close(); if (door === mine) door = null; };
    const late = setTimeout(() => { shut(); ask(); }, GIVE_UP);
    door = mine;
    mine.listen(0, "127.0.0.1", () => shell.openExternal(`${site}/connect?port=${mine.address().port}&challenge=${createHash("sha256").update(secret).digest("hex")}`));
    ask();
  }

  ask();
  return (word) => {
    if (word === "connect") { if (!key) connect(); }
    else if (word === "study") { study(); ask(); }
    else if (/^(goals|start(:\d{1,18})?|pause|resume|end|next|stop)$/.test(word)) ask(word);
  };
};
