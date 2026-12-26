// The Bonk Club notch: it takes the clock's place in Ubuntu's top bar, and starts just above the taskbar or Dock elsewhere.
// Usage: electron . --ozone-platform=x11 [--season=winter] [--seconds=N] [--length=820] [--site=http://localhost:3000] [--quiet] [--try-hits] [--shots=DIR]
const { app, BrowserWindow, ipcMain, screen } = require("electron");
const readline = require("node:readline");
const { execFileSync, spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const arg = (name, fallback) => app.commandLine.getSwitchValue(name) || fallback;
const linux = process.platform === "linux", mac = process.platform === "darwin", windows = process.platform === "win32";
const SEASONS = ["winter", "autumn", "rain", "summer", "spring", "music"];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// On Linux it has to run this way to reach into the top bar, and that can only be chosen before it starts.
const again = linux && arg("ozone-platform", "") !== "x11";
// Not app.relaunch: that waits inside the all-Linux file, which is gone once this copy closes.
if (again) { spawn(process.env.APPIMAGE || process.execPath, [...process.argv.slice(1), "--ozone-platform=x11"], { detached: true, stdio: "inherit" }).unref(); app.exit(); }
if (!again && !arg("shots", "") && !app.requestSingleInstanceLock()) app.exit(); // already open: that one shows itself

if (arg("shots", "")) app.commandLine.appendSwitch("force-prefers-no-reduced-motion"); // the tests are about the movement
app.whenReady().then(async () => {
  if (again) return;
  const W = Number(arg("length", "820"));
  const { bounds, workArea } = screen.getPrimaryDisplay();
  const hasTopBar = !windows && workArea.y > bounds.y; // on Windows that would be the taskbar, moved up
  const barH = hasTopBar ? Math.max(28, workArea.y - bounds.y) : 32;
  // The window covers the screen so the notch can glide round it, but only the notch itself is ever
  // really there: see setShape. One pixel short, or the desktop takes it for a full-screen app.
  const full = { ...bounds, height: bounds.height - 1 };
  const usable = [workArea.x - bounds.x, workArea.x + workArea.width - bounds.x, Math.min(full.height, workArea.y + workArea.height - bounds.y)];

  const win = new BrowserWindow({
    ...full, title: "Bonk Club", frame: false, transparent: true, resizable: false,
    skipTaskbar: true, alwaysOnTop: true, focusable: false, show: false, hasShadow: false,
    ...(mac && { type: "panel", enableLargerThanScreen: true, acceptFirstMouse: true }), // may sit over the menu bar, and never takes the keyboard
    webPreferences: { preload: path.join(__dirname, "preload.js") },
  });

  if (!linux) win.setAlwaysOnTop(true, "screen-saver"); // above the menu bar, Dock and taskbar
  if (mac) { app.dock?.hide(); win.setVisibleOnAllWorkspaces(true, { skipTransformProcessType: true }); } // but not over full-screen apps

  // Only the visible part exists for the mouse, so clicks beside it reach what's underneath.
  // A Mac can't cut a window down, so there it lets every click through until the mouse is on the notch.
  let part = null, touching = null;
  if (mac) setInterval(() => {
    if (win.isDestroyed() || !win.isVisible() || !part) return;
    const p = screen.getCursorScreenPoint(), b = win.getBounds(), x = p.x - b.x - part.x, y = p.y - b.y - part.y;
    const on = x >= 0 && y >= 0 && x < part.width && y < part.height;
    if (on !== touching) win.setIgnoreMouseEvents(!(touching = on), { forward: true });
  }, 40);
  ipcMain.on("notch-shape", (_e, r) => {
    const all = [r].flat().slice(0, 4).map((p) => ({ x: Math.round(p?.x), y: Math.round(p?.y), width: Math.round(p?.width), height: Math.round(p?.height) }));
    if (!all.length || !all.every((p) => Object.values(p).every(Number.isFinite) && p.width > 0 && p.height > 0)) return;
    const x = Math.min(...all.map((p) => p.x)), y = Math.min(...all.map((p) => p.y));
    part = { x, y, width: Math.max(...all.map((p) => p.x + p.width)) - x, height: Math.max(...all.map((p) => p.y + p.height)) - y };
    if (!mac) win.setShape(all);
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.on("console-message", (e) => { if (e.level === "error") console.error("PAGE ERROR", e.message, "line", e.lineNumber); });
  win.on("page-title-updated", (e) => e.preventDefault());

  await win.loadFile("notch.html", { query: { frame: usable.join(), middle: String(bounds.width / 2), bar: String(barH), len: String(W), edge: linux ? "top" : "bottom", season: arg("season", "winter"), alone: arg("shots", "") && "1" } });
  if (linux) {
    const xid = win.getNativeWindowHandle().readUInt32LE(0);
    try { execFileSync("python3", [path.join(__dirname, "over-bar.py"), String(xid)]); }
    catch (e) { console.error("it can't go over the top bar:", e.message); } // some kinds of Linux come without Python
  }
  // Full size *before* it is first shown. If it grows afterwards, the desktop keeps ignoring the mouse
  // outside the original area, and the notch can be seen but not touched along the right and bottom edges.
  win.setBounds(full);
  await wait(150);
  if (!app.commandLine.hasSwitch("quiet")) win.showInactive();
  await win.webContents.executeJavaScript("reach()");
  await wait(500);
  console.log(JSON.stringify({ barH, want: full, got: win.getBounds() }));

  const dir = arg("shots", "");
  if (!dir) { // tests never touch real music
    const music = require("./music.js")((m) => { if (!win.isDestroyed()) win.webContents.send("music", m); });
    ipcMain.on("notch-music", (_e, word) => music.press(word));
    app.on("quit", music.stop);
    const sound = require("./sound.js")(win);
    ipcMain.on("notch-listen", (_e, on) => sound.listen(on));
    app.on("quit", sound.stop);
  } else ipcMain.on("notch-music", (_e, word) => (win.sentMusic ||= []).push(word));
  if (!dir) { // tests of the look never go near the site
    const site = arg("site", require("./package.json").homepage), seen = [];
    const early = [];
    let parts, press = () => {};
    const follow = (now) => { if (win.isDestroyed()) return; win.webContents.send("timer", now); if (parts) parts.follow(now); else seen.push(now); };
    press = await require("./link.js")(site, follow, (hits) => { if (parts) parts.struck(hits); else early.push(...hits); });
    parts = require("./app-parts.js")(win, new URL(site).origin, press);
    seen.forEach(parts.follow); if (early.length) parts.struck(early);
    if (app.commandLine.hasSwitch("try-hits")) setTimeout(() => parts.struck(["bonk", "scratch", "slipper"].map((kind) => ({ kind, name: "A friend" }))), 1500);
    ipcMain.on("notch-timer", (_e, word) => press(word));
    ipcMain.on("notch-close", parts.close);
    ipcMain.on("notch-update", parts.update);
    ipcMain.on("notch-hits-over", parts.hitsOver);
    if (!mac) { // a Mac keeps other windows off full-screen apps by itself
      const [program, ...args] = linux ? ["python3", path.join(__dirname, "full-screen.py"), String(win.getNativeWindowHandle().readUInt32LE(0))]
        : require("./music.js").powershell("full-screen.ps1", String(process.pid)).flat();
      const watch = spawn(program, args, { stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
      watch.on("error", (e) => console.error("can't tell when an app is full screen:", e.message));
      readline.createInterface({ input: watch.stdout }).on("line", (l) => parts.fullScreen(l.trim() === "1"));
      app.on("quit", () => watch.kill());
    }
  }
  if (dir) await require("./shots.js")(win, dir, SEASONS).then(() => app.quit(), (e) => { console.error("FAILED", e.stack); app.exit(1); });
  const seconds = Number(arg("seconds", "0"));
  if (seconds) setTimeout(() => app.quit(), seconds * 1000);
});
app.on("window-all-closed", () => app.quit());
