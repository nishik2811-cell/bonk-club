// Puts the newer version in this one's place, and opens it once this one has closed. If anything goes wrong before that, this
// one is still whole. The file comes from the app's own page on GitHub, and has to match the fingerprint GitHub gives for it.
const { execFile, spawn } = require("node:child_process");
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const run = require("node:util").promisify(execFile);

const FILES = { win32: "Bonk-Club.exe", darwin: "Bonk-Club.dmg", linux: "Bonk-Club.deb" };

// api: what GitHub says about the version. exe: this app. dir: a folder of its own to work in. show: how far it is, 0 to 100.
module.exports = async ({ api, exe, dir, pid = process.pid, show = () => {} }) => {
  const one = process.platform === "linux" && process.env.APPIMAGE, name = one ? "Bonk-Club.AppImage" : FILES[process.platform]; // the all-Linux app is one file
  const about = await (await get(api, 15e3)).json(), asset = about.assets?.find((a) => a.name === name);
  const sum = /^sha256:([0-9a-f]{64})$/.exec(asset?.digest ?? "")?.[1];
  if (!sum) throw new Error(`no ${name} to check it against`);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = one ? `${one}.new` : path.join(dir, name); // beside the old one, so it can take its place in one go
  try {
    await download(asset, file, sum, show);
    if (one) { fs.chmodSync(file, 0o755); fs.renameSync(file, one); return after(pid, one, "--ozone-platform=x11"); }
    if (process.platform === "linux") {
      await run("pkexec", ["apt-get", "install", "-y", "-o", "DPkg::Lock::Timeout=60", file]).catch((e) => { throw Object.assign(new Error("it wasn't installed"), { cancelled: e.code === 126 }); }); // 126: they closed the password box
      return after(pid, exe, "--ozone-platform=x11");
    }
    if (process.platform === "win32") return spawn(file, ["--updated", "/S", "--force-run"], { detached: true, stdio: "ignore" }).unref(); // it waits for this one to close by itself
    return await swapMac(file, path.resolve(exe, "../../.."), path.join(dir, "disk"), pid);
  } catch (e) { if (one) fs.rmSync(file, { force: true }); throw e; }
};

async function get(url, ms) {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
  return r;
}
async function download(asset, file, sum, show) {
  const hash = createHash("sha256"), out = fs.createWriteStream(file); let had = 0;
  await require("node:stream/promises").pipeline((await get(asset.browser_download_url, 20 * 60e3)).body, async function* (parts) {
    for await (const part of parts) { hash.update(part); had += part.length; show(Math.min(99, Math.floor((had / asset.size) * 100))); yield part; }
  }, out);
  if (hash.digest("hex") !== sum) throw new Error("the file isn't the one GitHub has");
}
const after = (pid, ...open) => spawn("/bin/sh", ["-c", 'while kill -0 "$0" 2>/dev/null; do sleep 0.2; done; exec "$@"', String(pid), ...open], { detached: true, stdio: "ignore", cwd: "/" }).unref();
async function swapMac(file, app, disk, pid) {
  const next = `${app}.new`, old = `${app}.old`;
  for (const f of [next, old]) fs.rmSync(f, { recursive: true, force: true });
  await run("hdiutil", ["attach", "-nobrowse", "-readonly", "-noautoopen", "-mountpoint", disk, file]);
  try { await run("ditto", [path.join(disk, "Bonk Club.app"), next]); } finally { await run("hdiutil", ["detach", "-force", disk]).catch(() => {}); }
  try { await run("codesign", ["--verify", "--deep", "--strict", next]); fs.renameSync(app, old); } catch (e) { fs.rmSync(next, { recursive: true, force: true }); throw e; }
  try { fs.renameSync(next, app); } catch (e) { fs.renameSync(old, app); throw e; }
  fs.rmSync(old, { recursive: true, force: true });
  after(pid, "/usr/bin/open", app);
}
