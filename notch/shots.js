// Runs the notch through every season and pose, checks the basics and saves pictures.
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Moves and clicks the computer's real mouse. Only for GitHub's Windows and Mac machines, never someone's own computer.
const MOVE = {
  win32: (steps) => ["powershell", ["-NoProfile", "-Command", `Add-Type -Name M -Namespace W -MemberDefinition '[DllImport("user32.dll")] public static extern void mouse_event(int f, int x, int y, int d, int e); [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);'; ` +
    steps.map(([x, y, click]) => `[void][W.M]::SetCursorPos(${x}, ${y}); Start-Sleep -Milliseconds 25; ` + (click ? "[W.M]::mouse_event(2,0,0,0,0); Start-Sleep -Milliseconds 60; [W.M]::mouse_event(4,0,0,0,0); " : "")).join("")]],
  darwin: (steps) => ["osascript", ["-l", "JavaScript", "-e", `ObjC.import("CoreGraphics"); const go = (type, x, y) => { $.CGEventPost(0, $.CGEventCreateMouseEvent($(), type, { x, y }, 0)); delay(0.03); };` +
    steps.map(([x, y, click]) => `go(5, ${x}, ${y});` + (click ? `delay(0.1); go(1, ${x}, ${y}); go(2, ${x}, ${y});` : "")).join("")]],
};

module.exports = async (win, dir, seasons) => {
  const js = (code) => win.webContents.executeJavaScript(code);
  const snap = async (name, rect) => fs.writeFileSync(path.join(dir, name + ".png"), (await win.webContents.capturePage(rect || await js("area(true)"))).toPNG());
  const until = async (pose) => { for (let i = 0; i < 1600; i++) { if ((await js("kitty.state()")).pose === pose) return; await wait(50); } assert.fail("never reached " + pose); };

  const note = () => js(`window.noted = []; for (const t of ["pointermove", "pointerdown", "mouseleave"]) box.addEventListener(t, (e) => noted.push([t, Math.round(e.clientX), Math.round(e.clientY), e.movementX, e.movementY])); 0`);
  const realMouse = async () => {
    assert(process.env.CI && MOVE[process.platform], "this moves the real mouse");
    const { screen } = require("electron"), b = win.getBounds(), mid = [b.width / 2, b.height / 2];
    const move = async (...steps) => { const [cmd, args] = MOVE[process.platform](steps.map(([x, y, c]) => [Math.round(b.x + x), Math.round(b.y + y), c])); await require("node:util").promisify(require("node:child_process").execFile)(cmd, args); await wait(900); }; // not the Sync one: that freezes the app, and it sees one jump
    const line = (from, to, n = 12) => Array.from({ length: n }, (_, i) => from.map((v, k) => v + (to[k] - v) * (i + 1) / n));
    const at = (sel) => js(`(() => { const r = document.querySelector('${sel}').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    const say = async (what) => console.log(what, JSON.stringify(screen.getCursorScreenPoint()), "open:", await js("open"), await js("JSON.stringify(noted.splice(0).slice(-6))"));
    await note(); await js("kitty.setIdle(false)");
    for (const edge of ["bottom", "top"]) {
      await js(`setSpot("${edge}", ${mid[0]} - L); setSeason("winter")`); await move(mid); await say(edge + " away:"); assert.equal(await js("open"), false, "it should wait for the mouse");
      const small = await at("#notch"); await move(...line(mid, small), ...[4, 9, 15, 22].map((n) => [small[0] + n, small[1]])); await say(edge + " over it:"); assert.equal(await js("open"), true, "the real mouse should open it");
      const button = await at("#season"); await move(...line(small, button), [...button, true]); await say(edge + " clicked:"); assert.equal(await js("season"), "autumn", "a real click should change the season");
      await move(...line(button, mid)); await say(edge + " left:"); assert.equal(await js("open"), false, "it should close when the real mouse leaves");
    }
    console.log("real mouse passed");
  };

  const W = await win.webContents.executeJavaScript("LEN");
  if (process.env.ONLY === "hits") return hits();
  if (process.env.ONLY === "mouse") return realMouse();
  win.setIgnoreMouseEvents(true); // it is on a real screen: a real mouse must not join in
  await js("autoHover = false; kitty.setIdle(false); setOpen(false)"); await wait(600);
  // the real space it takes on the screen: centred, and no taller than the top bar while small
  const { screen: display } = require("electron"), size = display.getPrimaryDisplay().bounds;
  await js(`localStorage.removeItem("spot"); setSpot("top", ${size.width / 2} - L)`); await wait(200);
  if (process.platform === "linux") {
    const out = require("node:child_process").execSync(`xwininfo -shape -id ${win.getNativeWindowHandle().readUInt32LE(0)}`).toString();
    assert.equal(/Window shape extents:\s+(\S+)/.exec(out)[1], `${W}x${await js("BAR")}+${(size.width - W) / 2}+0`, "it takes up the wrong space");
  } // so a passing mouse can't spoil the pictures
  for (const s of seasons) for (const open of [false, true]) {
    await js(`setSeason("${s}"); setOpen(${open})`); await wait(700); await snap(`1-${s}-${open ? "open" : "rest"}`);
  }
  for (const open of [true, false]) {
    const tag = open ? "open" : "rest";
    await js(`setSeason("winter"); setOpen(${open})`); await until("sit"); await wait(500);
    await js("kitty.act('walk')"); await wait(900); await snap(`2-walk-${tag}`); await until("sit"); await wait(500);
    await js(`kitty.act("groom")`); await wait(1500); await snap(`4-groom-${tag}`); await until("sit");
    await js(`kitty.act("stretch")`); await wait(900); await snap(`5-stretch-${tag}`); await until("sit");
    await js("kitty.pet()"); await wait(400); await js("kitty.pet()"); await wait(300); await snap(`6-pet-${tag}`); await until("sit");
  }
  for (const open of [true, false]) {
    await js(`setSeason("rain"); setOpen(${open})`); await wait(6000);
    const n = await js("beads.length"); console.log("raindrops", open ? "open" : "at rest", n);
    assert(n > 8 && n <= W / 9, "rain should collect, up to a limit"); await snap(`c-beads-${open ? "open" : "rest"}`);
  }

  await js(`setSeason("rain"); kitty.act("shake")`); await wait(450); await snap("h-shake-open"); await until("sit");
  await js(`setSeason("spring"); kitty.act("sniff")`); await wait(700); await snap("h-sniff-open"); await until("sit");
  // left alone while small, it should keep busy
  await js(`setSeason("rain"); setOpen(false); kitty.setIdle(true)`); let was = "", acts = 0;
  const began = Date.now(); // 20 seconds is too few: two long walks in a row fill it
  for (let i = 0; i < 225 && acts < 3; i++) { await wait(200); const { pose } = await js("kitty.state()"); if (pose !== was && pose !== "sit") acts++; was = pose; }
  await js("kitty.setIdle(false)"); await until("sit"); console.log("things done:", acts, "in", Math.round((Date.now() - began) / 1000), "seconds"); assert(acts >= 3, "the cat should keep busy, did " + acts);
  await js("setOpen(true)"); await wait(500);

  // music: a pretend song, long enough to need cutting short
  const song = { title: "A pretend song with a really quite long name", artist: "Test Artist", playing: true, next: true, prev: false };
  for (const s of seasons) {
    await js(`setSeason("${s}"); setOpen(true); onMusic(${JSON.stringify(song)})`); await wait(300); await until("sit"); await wait(1500); await snap(`d-music-${s}-open`);
  }
  assert((await js("kitty.state()")).x <= W / 2 - 111, "the cat should make room for the song");
  assert(await js(`document.querySelector("[data-do=prev]").disabled && !document.querySelector("[data-do=next]").disabled`));
  await js(`document.querySelector("[data-do=next]").click(); document.getElementById("play").click()`);
  await wait(100); assert.deepEqual(win.sentMusic, ["next", "toggle"], "the music buttons should send their commands");
  await js(`onMusic(${JSON.stringify({ ...song, title: "Short one", playing: false })})`); await wait(300); await snap("d-music-short-open");
  await js(`setOpen(false); onMusic(${JSON.stringify(song)})`); await wait(900); await snap("d-music-rest");
  await js(`kitty.act("walk")`); await wait(1800); await snap("d-music-walk-rest"); await js("onMusic(null)"); await until("sit");

  // dragging: all the way round, through every corner, without ever jumping
  const [L, R, B] = await js("[L, R, B]"), mid = (L + R) / 2;
  await js(`setSeason("rain"); setOpen(false); worst = 0; pickUp(); slide.keep = true`); // keep: no pause-to-drop while the pictures are taken
  // speed by the notch's own clock; it is capped at 5.2 pixels a millisecond
  await js(`(() => { let was = slide.s, t = slide.last; (function watch() { if (!slide) return;
    const d = Math.abs(((slide.s - was) % LOOP + LOOP * 1.5) % LOOP - LOOP / 2), ms = slide.last - t;
    if (ms > 0) { worst = Math.max(worst, d / ms); was = slide.s; t = slide.last; } requestAnimationFrame(watch); })(); })()`);
  await wait(350);
  for (const [name, x, y] of [["top-right", R, 0], ["bottom-right", R, B], ["bottom-left", L, B], ["top-left", L, 0]]) {
    await js(`dragTo(${x}, ${y})`); await wait(900);
    await snap("g-corner-" + name, { x: Math.min(R - 260, Math.max(0, x - 130)), y: Math.min(B - 260, Math.max(0, y - 130)), width: 260, height: 260 });
  }
  assert(await js("worst < 5.3"), "the notch should glide, not jump: " + await js("worst"));
  await js("drop()");
  const landed = async (edge) => {
    for (let i = 0; i < 60 && await js("Boolean(slide)"); i++) await wait(50);
    const r = await js("(() => { const { x, y, right, bottom } = box.getBoundingClientRect(); return { x, y, right, bottom, edge }; })()");
    assert.equal(r.edge, edge);
    assert({ top: r.y === 0, left: r.x === L, right: r.right === R, bottom: r.bottom === B }[edge], "not touching the " + edge + ": " + JSON.stringify(r));
    assert(r.x >= L && r.right <= R && r.y >= 0 && r.bottom <= B, "off the screen: " + JSON.stringify(r));
  };
  await js(`$("update").hidden = false`); // the most buttons there can be
  for (const [edge, x, y, s] of [["right", R, B * .45, "winter"], ["bottom", mid, B, "autumn"], ["left", L, B * .6, "rain"], ["bottom", R - 160, B, "spring"], ["top", mid, 0, "winter"]]) {
    for (let i = 0; i < 60 && await js("Boolean(slide)"); i++) await wait(50);
    await js(`pickUp(); slide.keep = true; dragTo(${x}, ${y})`); await wait(700); await js("drop()"); await wait(100); await landed(edge);
    await js(`setSeason("${s}"); onMusic(${JSON.stringify(song)})`); await wait(700); await snap(`f-${edge}-rest`);
    await js("setOpen(true)"); await wait(900); await snap(`f-${edge}-open`); await landed(edge);
    const cut = () => js(`(() => { const b = box.getBoundingClientRect(), f = (r) => [r.left, r.top, r.right, r.bottom].map(Math.round).join(); return [...document.querySelectorAll("#keys button, #music button, #title")].filter((el) => { if (!el.getClientRects().length) return false; const r = el.getBoundingClientRect(); return !(r.left >= b.left && r.right <= b.right && r.top >= b.top && r.bottom <= b.bottom); }).map((el) => (el.id || el.dataset.do || el.textContent) + " " + f(el.getBoundingClientRect()) + " in " + f(b)).join("; "); })()`);
    const fits = async (what) => {
      for (let i = 0; i < 40 && await cut(); i++) await wait(50); // a slow computer may still be opening it
      const bad = await cut(); if (bad) assert.fail(`${edge}, ${what}: cut off: ${bad}. Frames in a second: ${await js("new Promise((r) => { let n = 0; const f = () => { n++; requestAnimationFrame(f); }; f(); setTimeout(() => r(n), 1000); })")}, ${await js("document.visibilityState + ' ' + box.className")}`);
    };
    await fits("studying");
    const idle = { linked: true, timer: null, focus: 25, ahead: 0, before: "Organic chemistry" }, goals = ["Algorithms exam", "Learn the guitar properly", "Organic chemistry"].map((title, i) => ({ id: String(i), title }));
    for (const [what, now] of [["two", idle], ["pick", { ...idle, goals }]]) { await js(`onTimer(${JSON.stringify(now)})`); await wait(150); await fits(what); await snap(`f-${edge}-${what}`); }
    await js(`onTimer({ linked: false, alone: true }); $("pause").hidden = false; $("pause").textContent = "Break"; $("link").textContent = "Connect"`);
    await js("onMusic(null); setOpen(false)"); await wait(450);
  }
  await js(`$("update").hidden = true`);
  assert.deepEqual(JSON.parse(await js(`localStorage.getItem("spot")`))[0], "top");
  await js("setOpen(true)"); await wait(500);

  // the mouse itself: hover, click, drag and let go, sent through the browser like a real one
  const mouse = async (type, x, y, more = {}) => { win.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: "left", clickCount: 1, ...more }); await wait(16); };
  const centre = (sel) => js(`(() => { const r = document.querySelector('${sel}').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  await js(`onMusic(null); setOpen(false); setSeason("winter"); setSpot("top", ${size.width / 2} - L); autoHover = true`); await wait(600);
  assert.equal(await js("open"), false, "it should not open by itself");
  const [nx, ny] = [size.width / 2 + 200, 12];
  await note();
  for (let i = 0; i < 6; i++) await mouse("mouseMove", nx + i * 3, ny, { movementX: 3 });
  await wait(700); assert.equal(await js("open"), true, "hovering should open it: " + await js("JSON.stringify(noted)"));
  const button = await centre("#season");
  await mouse("mouseMove", ...button, { movementX: 5 }); await mouse("mouseDown", ...button); await mouse("mouseUp", ...button); await wait(100);
  assert.equal(await js("season"), "autumn", "clicking the season should change it");
  const pull = async (from, to, steps = 40) => {
    await mouse("mouseMove", ...from, { movementX: 1 }); await mouse("mouseDown", ...from);
    for (let i = 1; i <= steps; i++) await mouse("mouseMove", from[0] + (to[0] - from[0]) * i / steps, from[1] + (to[1] - from[1]) * i / steps, { movementX: 4, movementY: 4, modifiers: ["leftButtonDown"] });
    await wait(500); await mouse("mouseUp", ...to);
  };
  await pull([size.width / 2 + 200, 60], [R - 5, B / 2]); await wait(100); await landed("right");
  await wait(300); await pull([R - 30, B / 2 - 30], [mid, B - 5]); await wait(100); await landed("bottom");
  await wait(300); await pull([mid + 150, B - 12], [mid, 5]); await wait(100); await landed("top");
  await mouse("mouseLeave", mid, 500); await wait(900); assert.equal(await js("open"), false, "it should close when the mouse leaves");
  await js("autoHover = false"); await js(`setSpot("top", ${size.width / 2} - L); setSeason("winter"); setOpen(true)`); await wait(500);

  // snowballs: roll one bigger, let the cat bat it, then hit the cat with one
  await js(`setSeason("winter"); setOpen(true)`); await until("sit"); await wait(500);
  const cat = await js("kitty.state()"), away = cat.x < W / 2 ? 1 : -1;
  await js(`grab(${cat.x + away * 90}, 95)`);
  for (let i = 1; i <= 24; i++) { await js(`drag(${cat.x + away * (90 + (i % 12) * 6)}, 95)`); await wait(16); }
  assert(await js("held.r > 7"), "rolling in snow should grow the ball");
  await snap("7-roll-open"); await wait(150); await js("toss()");
  await until("walk"); await wait(300); await snap("8-chase-open"); await until("stretch"); await wait(330);
  assert(await js("balls.some((b) => Math.abs(b.vx) > 30)"), "the cat should push the ball");
  await snap("9-bat-open"); await until("sit");
  assert(await js("(() => { const x = kitty.state().x; return x <= W / 2 - 111 || x >= W / 2 + 111; })()"), "the cat should not stop behind the buttons");
  const now = await js("kitty.state()"), from = now.x < W / 2 ? 1 : -1;
  await js(`grab(${now.x + from * 110}, 60); Object.assign(held, { r: 9, vx: ${-from * 600}, vy: -60, at: performance.now() }); toss()`);
  await wait(330); assert((await js("kitty.state()")).snowy, "a thrown ball should leave snow on the cat"); await snap("a-bonk-open");

  await js(`$("pin").click(); setOpen(false)`); assert.equal(await js("open"), true, "pinned, it should stay open");
  await js(`$("pin").click(); setOpen(false)`); assert.equal(await js("open"), false, "unpinned, it should fold up again"); await wait(500);
  await js(`setOpen(true); document.getElementById("pause").click()`);
  const time = () => js(`document.getElementById("time").textContent`);
  const frozen = await time(); await wait(2500);
  assert.equal(await time(), frozen, "study time should freeze on a break");
  assert.equal((await js("kitty.state()")).pose, "sleep", "the cat should nap on a break");
  await snap("b-break-open");
  await hits();
  console.log("checks passed");

  // a friend's hit: each kind, on every edge, one after another, and skipped with a tap
  async function hits() {
    const shot = async (name) => { const a = await js("area(true)"); await snap(name, { x: Math.max(0, Math.round(a.x)), y: Math.max(0, Math.round(a.y)), width: Math.round(a.width), height: Math.round(a.height) }); };
    win.setIgnoreMouseEvents(true);
    const calm = async () => { for (let i = 0; i < 200 && await js("hitting"); i++) await wait(50); assert.equal(await js("hitting || open"), false, "it should fold up again after a hit"); };
    await js(`autoHover = false; resting = false; kitty.setAsleep(false); kitty.setIdle(false); setOpen(false); setSpot("top", FW / 2)`); await wait(600);
    for (const [kind, season, asleep] of [["bonk", "winter", false], ["scratch", "spring", false], ["slipper", "summer", true]]) {
      await js(`setSeason("${season}"); kitty.setAsleep(${asleep}); strike([{ kind: "${kind}", name: "Ravi" }]); 1`);
      await wait(200); let from = -1e3;
      for (const [i, ms] of [-300, -60, 60, 220, 450, 1500].entries()) { while ((from = await js("act ? performance.now() - act.at : 1e6")) < ms) await wait(8); await shot(`k-${kind}-${i}`); }
      assert.equal(await js(`$("struck").innerText.replace(/\\s+/g, " ").trim()`), `Ravi ${{ bonk: "bonked you", scratch: "scratched you", slipper: "threw a slipper at you" }[kind]}. Go study!`);
      await calm(); assert.equal((await js("kitty.state()")).pose, asleep ? "sleep" : "sit", "the cat should go back to what it was doing");
    }
    for (const [edge, along] of [["right", "B / 2"], ["left", "B / 2"], ["bottom", "FW / 2"]]) {
      await js(`setSeason("autumn"); setSpot("${edge}", ${along}); strike([{ kind: "bonk", name: "A friend with a really quite long name indeed" }]); 1`);
      await wait(1500); await shot(`k-${edge}`);
      await js("skip(); 1"); await calm();
    }
    await js(`setSpot("top", FW / 2); strike([{ kind: "bonk", name: "One" }, { kind: "slipper", name: "Two" }]); 1`); await wait(1300);
    assert.match(await js(`$("struck").innerText`), /One/); await js("skip(); 1"); await wait(1000); assert.match(await js(`$("struck").innerText`), /Two/);
    await js("stopHits()"); await calm(); console.log("hits passed");
  }
};
