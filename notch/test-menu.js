// Runs the real app against a pretend site with no timer going: the notch must stay until it's hidden, and the menu must
// always offer the right one of Hide and Show. On Ubuntu: ./desk.sh electron test-menu.js --ozone-platform=x11 --password-store=basic
const { app, BrowserWindow, Menu } = require("electron");
const assert = require("node:assert"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let timer = null, items;
const build = Menu.buildFromTemplate; Menu.buildFromTemplate = (t) => { items = t; return build.call(Menu, t); };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "notch-")); app.setPath("userData", dir);

const site = require("node:http").createServer((_q, r) => { r.setHeader("content-type", "application/json"); r.end(JSON.stringify({ now: Date.now(), focus: 25, hits: [], timer })); });
site.listen(3247, "127.0.0.1");
fs.writeFileSync(path.join(dir, "link.json"), JSON.stringify({ site: "http://127.0.0.1:3247", locked: false, key: "pretend" }));
app.commandLine.appendSwitch("site", "http://127.0.0.1:3247");
require("./main.js");

(async () => {
  await app.whenReady(); for (let i = 0; i < 100 && !(items && BrowserWindow.getAllWindows()[0]?.isVisible()); i++) await wait(100);
  await wait(2000); const [win] = BrowserWindow.getAllWindows(), offers = () => items[0].label.split(" ")[0];
  const is = (shown, when) => { assert.deepEqual([win.isVisible(), offers()], [shown, shown ? "Hide" : "Show"], when); console.log("ok", when); };
  is(true, "it's there when opened");
  await wait(25000); is(true, "it stays, with no timer going");
  items[0].click(); await wait(900); is(false, "Hide the notch");
  items[0].click(); await wait(900); is(true, "Show the notch");
  await wait(22000); is(true, "it stays after that too");
  items[0].click(); await wait(900); timer = { state: "studying", endsAt: Date.now() + 6e5 }; for (let i = 0; i < 350 && !win.isVisible(); i++) await wait(100);
  is(true, "a round brings it back"); timer = null; for (let i = 0; i < 450 && win.isVisible(); i++) await wait(100);
  is(false, "and it leaves when the round is over"); console.log("menu passed");
})().then(() => app.exit(0), (e) => { console.error("FAILED", e.message); app.exit(1); });
