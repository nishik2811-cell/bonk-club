// Runs the real app against a pretend site with no timer going: the notch must stay until it's hidden, and the menu must
// always offer the right one of Hide and Show. A newer version must show up as an update, and the same one must not. On Ubuntu: ./desk.sh electron test-menu.js --ozone-platform=x11 --password-store=basic
const { app, BrowserWindow, Menu, shell } = require("electron");
const assert = require("node:assert"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let timer = null, near = false, asked = [], items, version = "99.10.0", went;
shell.openExternal = async (to) => { went = to; };
const build = Menu.buildFromTemplate; Menu.buildFromTemplate = (t) => { items = t; return build.call(Menu, t); };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "notch-")); app.setPath("userData", dir);

const site = require("node:http").createServer((q, r) => { if (q.url === "/latest") { r.writeHead(302, { location: "/x/releases/tag/v" + version }); return r.end(); } let said = ""; q.on("data", (d) => (said += d)).on("end", () => { const word = JSON.parse(said || "{}"); asked.push([word.do, word.goal].filter(Boolean).join(":")); r.setHeader("content-type", "application/json"); r.end(JSON.stringify({ now: Date.now(), focus: 25, hits: [], timer: word.do === "start" ? { state: "studying", endsAt: Date.now() + 6e5 } : timer, near, before: "Physics", goals: word.do === "goals" ? [{ id: "7", title: "dbw" }] : undefined })); }); });
site.listen(3247, "127.0.0.1");
fs.writeFileSync(path.join(dir, "link.json"), JSON.stringify({ site: "http://127.0.0.1:3247", locked: false, key: "pretend" }));
app.commandLine.appendSwitch("site", "http://127.0.0.1:3247"); app.commandLine.appendSwitch("latest", "http://127.0.0.1:3247/latest");
let hourly; const every = setInterval; global.setInterval = (f, ms) => { if (ms === 3600e3) hourly = f; return every(f, ms); };
require("./main.js");

(async () => {
  await app.whenReady(); for (let i = 0; i < 600 && !(items && BrowserWindow.getAllWindows()[0]?.isVisible()); i++) await wait(100);
  await wait(2000); const [win] = BrowserWindow.getAllWindows(), offers = () => items[0].label.split(" ")[0];
  const is = (shown, when) => { assert.deepEqual([win.isVisible(), offers()], [shown, shown ? "Hide" : "Show"], when); console.log("ok", when); };
  is(true, "it's there when opened");
  const js = (code) => win.webContents.executeJavaScript(code), update = () => items.find((i) => i.label?.startsWith("Update"));
  assert.equal(update()?.label, "Update to 99.10.0"); await js("setOpen(true)"); await wait(700);
  assert(await js(`[...document.querySelectorAll("#keys button")].every((b) => b.hidden || b.scrollWidth <= b.clientWidth + 1) && (r => r.width > 20 && r.right < innerWidth)($("update").getBoundingClientRect())`));
  if (process.env.PICTURE) fs.writeFileSync(process.env.PICTURE, (await win.webContents.capturePage()).toPNG());
  await js(`$("update").click()`); await wait(300); assert.equal(went, "http://127.0.0.1:3247/notch"); assert.equal(update()?.enabled, true); assert(await js(`!$("update").disabled && $("update").textContent === "Update"`)); console.log("ok an update that doesn't work opens the download page");
  win.webContents.send("update", "99.10.0", 100); await wait(200); assert(await js(`(b => b.disabled && b.textContent === "Installing" && b.scrollWidth <= b.clientWidth + 1 && $("end").getBoundingClientRect().right < innerWidth)($("update"))`));
  if (process.env.PICTURE) fs.writeFileSync(process.env.PICTURE + ".2.png", (await win.webContents.capturePage()).toPNG());
  const mine = require("./package.json").version;
  for (const same of [mine, "1.1.9", "junk"]) { version = same; await hourly(); await wait(200); assert(!update(), same); }
  assert(await js(`$("update").hidden`)); await js("setOpen(false)"); console.log("ok the same or an older one doesn't");
  near = true; await wait(16000); let n = asked.length; await wait(10000); assert(asked.length - n >= 3, "asked " + (asked.length - n)); console.log("ok it asks every few seconds while the site is open");
  near = false; await wait(4000); n = asked.length; await wait(12000); assert(asked.length - n <= 1, "asked " + (asked.length - n)); is(true, "it stays, with no timer going");
  items[0].click(); await wait(900); is(false, "Hide the notch");
  items[0].click(); await wait(900); is(true, "Show the notch");
  await wait(22000); is(true, "it stays after that too");
  items[0].click(); await wait(900); timer = { state: "studying", endsAt: Date.now() + 6e5 }; for (let i = 0; i < 350 && !win.isVisible(); i++) await wait(100);
  is(true, "a round brings it back"); timer = null; for (let i = 0; i < 450 && win.isVisible(); i++) await wait(100);
  is(false, "and it leaves when the round is over");
  went = ""; await js(`$("pause").click()`); await wait(800); assert.deepEqual([asked.slice(-2), went], [["goals", "start:7"], ""]); console.log("ok Start new starts at once when there's one goal"); console.log("menu passed");
})().then(() => app.exit(0), (e) => { console.error("FAILED", e.message); app.exit(1); });
