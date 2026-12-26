// Plays a song in a real Chrome and checks the notch's helper sees it and can control it. It's for GitHub's machines and
// invisible desktops (./desk.sh node test-music.js), because on yours it would find your own music.
// With --keep=N it checks nothing and just plays for N seconds, for a picture.
const assert = require("node:assert"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { spawn } = require("node:child_process");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = { win32: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", linux: "google-chrome" }[process.platform];

(async () => {
  assert(process.env.CI || process.env.R, "this would touch your own music: use ./desk.sh");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "player-")), keep = Number(/--keep=(\d+)/.exec(process.argv.join())?.[1] ?? 0);
  const browser = spawn(chrome, [`--user-data-dir=${dir}`, "--no-first-run", "--no-default-browser-check", "--use-mock-keychain", "--password-store=basic", "--autoplay-policy=no-user-gesture-required", "--window-size=700,400", process.env.PAGE || "file://" + path.join(__dirname, "test-music.html").replaceAll("\\", "/").replace(/^(?=\w:)/, "/")], { stdio: "ignore" });
  if (keep) { await wait(keep * 1000); browser.kill(); return process.exit(0); }
  let now; const seen = [], music = require("./music.js")((m) => { now = m; seen.push(m); console.log(JSON.stringify(m)); });
  const until = async (what, check) => { for (let i = 0, most = seen.length ? 150 : 600; i < most; i++) { if (now !== undefined && check(now)) return; await wait(100); } assert.fail(`${what}: ${JSON.stringify(seen)}`); };
  let bad = 0;
  try {
    await until("it should see the song", (m) => m?.title === "Café del Mar ♫" && m.artist === "Tester" && m.playing);
    assert(now.next && now.prev);
    for (const [word, check] of [["toggle", (m) => m && !m.playing], ["play", (m) => m?.playing], ["pause", (m) => m && !m.playing], ["toggle", (m) => m?.playing], ["next", (m) => m?.title === "Second song"], ["prev", (m) => m?.title === "Café del Mar ♫"]]) { console.log(">", word); music.press(word); await until(word, check); }
    browser.kill(); await until("it should go when the player closes", (m) => m === null);
    console.log("real browser passed");
  } catch (e) { console.error("FAILED", e.message); bad = 1; }
  browser.kill(); music.stop(); process.exit(bad);
})();
