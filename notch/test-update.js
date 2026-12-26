// Updates for real, from a pretend GitHub. On Linux with small pretend files; on Windows and Mac it installs the built app from dist, updates it and finds it open again.
const assert = require("node:assert"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { execFileSync, spawn } = require("node:child_process"), { createHash } = require("node:crypto");
const update = require("./update.js"), dir = fs.mkdtempSync(path.join(os.tmpdir(), "update test-")), at = (...f) => path.join(dir, ...f), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (is, what) => { for (let i = 0; i < 300; i++) { if (is()) return console.log("ok", what); await wait(200); } throw new Error("never: " + what); };
let file, bad = false;
const github = require("node:http").createServer((q, r) => {
  if (q.url === "/file") return fs.createReadStream(file).pipe(r);
  const sum = createHash("sha256").update(bad ? "x" : fs.readFileSync(file)).digest("hex"), url = `http://127.0.0.1:${github.address().port}/file`;
  r.end(JSON.stringify({ assets: ["exe", "dmg", "deb", "AppImage"].map((e) => ({ name: `Bonk-Club.${e}`, size: fs.statSync(file).size, digest: `sha256:${sum}`, browser_download_url: url })) }));
});
const go = (exe, pid, show) => update({ api: `http://127.0.0.1:${github.address().port}/`, exe, dir: at("work"), pid, show });
const script = (to, text) => fs.writeFileSync(to, `#!/bin/sh\n${text}\n`, { mode: 0o755 });
const TESTS = {
  async linux() {
    const app = at("Bonk Club.AppImage"), old = spawn("sleep", ["2"]); let most = 0;
    script(app, "exit"); script(file = at("next"), `echo "$@" > "${at("opened")}"`); process.env.APPIMAGE = app;
    bad = true; await assert.rejects(go(app, old.pid), /isn't the one/); assert.match(fs.readFileSync(app, "utf8"), /exit/); assert(!fs.existsSync(app + ".new")); console.log("ok a wrong file is thrown away"); bad = false;
    await go(app, old.pid, (n) => { most = n; }); assert.equal(most, 99); assert.equal(fs.readFileSync(app, "utf8"), fs.readFileSync(file, "utf8")); assert(!fs.existsSync(at("opened")), "it waits for the old one");
    await until(() => fs.existsSync(at("opened")), "the all-Linux file is swapped and opens"); assert.equal(old.exitCode ?? 0, 0); delete process.env.APPIMAGE;
    fs.mkdirSync(at("bin")); process.env.PATH = `${at("bin")}:${process.env.PATH}`; const exe = at("bonk-club"); script(exe, `echo > "${at("again")}"`);
    script(at("bin/pkexec"), "exit 126"); await assert.rejects(go(exe, old.pid), (e) => e.cancelled === true); console.log("ok closing the password box changes nothing");
    script(at("bin/pkexec"), `for a; do echo "$a"; done > "${at("asked")}"`); await go(exe, old.pid); assert.equal(fs.readFileSync(at("asked"), "utf8").trim().split("\n").at(-1), at("work", "Bonk-Club.deb"));
    await until(() => fs.existsSync(at("again")), "Ubuntu's is installed and opens");
  },
  async darwin() {
    const app = at("Bonk Club.app"), exe = path.join(app, "Contents/MacOS/Bonk Club"); file = path.resolve("dist/Bonk-Club.dmg");
    execFileSync("ditto", ["dist/mac-universal/Bonk Club.app", app]); fs.writeFileSync(path.join(app, "Contents/Resources/old"), ""); const old = spawn(exe, ["--quiet"]); await wait(6000);
    await go(exe, old.pid); assert(!fs.existsSync(path.join(app, "Contents/Resources/old"))); assert(!fs.existsSync(app + ".old")); old.kill(); await new Promise((r) => old.on("exit", r));
    const open = () => { try { return execFileSync("pgrep", ["-f", exe]).length > 0; } catch { return false; } }; await until(open, "the Mac app is swapped and opens"); execFileSync("pkill", ["-f", exe]);
  },
  async win32() {
    file = path.resolve("dist/Bonk-Club.exe"); execFileSync(file, ["/S"]); const home = path.join(process.env.LOCALAPPDATA, "Programs"), folder = fs.readdirSync(home).map((f) => path.join(home, f)).find((f) => fs.existsSync(path.join(f, "Bonk Club.exe"))), exe = path.join(folder, "Bonk Club.exe");
    const was = fs.statSync(exe).birthtimeMs, open = () => execFileSync("tasklist", ["/fi", "imagename eq Bonk Club.exe"], { encoding: "utf8" }).includes("Bonk Club.exe"), old = spawn(exe, ["--quiet"]); await wait(6000);
    await go(exe, old.pid); old.kill(); await until(() => fs.existsSync(exe) && fs.statSync(exe).birthtimeMs !== was || !open(), "the installer has the app"); await wait(3000);
    await until(open, "the Windows app is installed again and opens"); assert(fs.existsSync(exe)); execFileSync("taskkill", ["/f", "/im", "Bonk Club.exe"]);
  },
};
github.listen(0, "127.0.0.1", () => TESTS[process.platform]().then(() => { console.log("update passed"); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); process.exit(); }, (e) => { console.error("FAILED", e.stack); process.exit(1); }));
