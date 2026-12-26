// The parts that make the notch an app: when it shows itself and gets out of the way, its small menu, and opening at login.
const { app, Menu, nativeImage, screen, shell, Tray } = require("electron");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const LATEST = "https://github.com/nishik2811-cell/bonk-club-app/releases/latest"; // sends you on to the newest version's own page
const ABOUT = "https://api.github.com/repos/nishik2811-cell/bonk-club-app/releases/tags/v"; // and what's in it
const LINGER = 20e3; // how long it stays after a round that brought it up

module.exports = (win, site, press) => {
  let now = { linked: false }, was, hushed = false, leaving, settling, glancing;
  let newer = "", updating = false; // the number of a version newer than this one
  let wanted = win.isVisible(), full = false; // full: another app fills the screen
  let kept = wanted; // they opened it themselves, so it stays until they close it
  const briefly = new Set(); // what shows it for a moment even then: "hit", "round"

  // ---- it's there while a round, break or pause is going, or for as long as they want it; otherwise the desktop's own clock is back
  const page = (code) => win.webContents.executeJavaScript(code);
  function place() {
    if (win.isDestroyed()) return;
    const show = briefly.size > 0 || (wanted && !full);
    if (show === win.isVisible()) return;
    if (show) win.showInactive(); else win.hide();
    menu();
  }
  const up = () => { wanted = true; place(); };
  const awayIfIdle = () => {
    clearTimeout(leaving);
    leaving = setTimeout(async () => {
      if (win.isDestroyed() || was !== "none") return;
      if (!briefly.size && await page("(pinned ? mouseIn : open) || Boolean(slide)")) awayIfIdle(); else { wanted = false; place(); } // not from under the mouse
    }, LINGER);
  };
  function byHand() { hushed = full = false; kept = true; clearTimeout(leaving); up(); }
  // ✕ is only there while it's open, so fold it up first, or it would come back still open
  async function close() { hushed = true; kept = false; await page("stopHits(); setOpen(false)"); setTimeout(() => { if (hushed) { wanted = false; briefly.clear(); place(); } }, 360); }
  function follow(next) {
    const state = !next.linked ? "apart" : next.timer?.state ?? "none", first = was === undefined, joined = was === "apart" && next.linked;
    const newMenu = now.linked !== next.linked; now = next;
    if (first || newMenu) menu();
    if (state === was) return;
    if (was === "none" || joined) hushed = false; // starting to study again brings it back, even if it was closed before
    const over = (was === "studying" && state === "break") || (was === "break" && state === "ready");
    was = state;
    if (over && full && !hushed) glance();
    if (state === "none") return kept ? undefined : awayIfIdle();
    clearTimeout(leaving);
    if (!hushed && state !== "apart") up();
  }

  // ---- another app fills the screen: out of the way, except for a moment when a round or break ends or a hit lands
  function fullScreen(on) {
    clearTimeout(settling);
    settling = setTimeout(async () => { // some apps flicker on their way there
      if (on === full || win.isDestroyed()) return;
      full = on;
      if (on && !briefly.size) await page("drop(); setOpen(false)");
      place();
    }, 250);
  }
  function glance() {
    briefly.add("round"); place(); page("setOpen(true)");
    clearTimeout(glancing);
    glancing = setTimeout(async () => { if (win.isDestroyed() || !briefly.has("round")) return; await page("hitting || mouseIn || setOpen(false)"); setTimeout(() => { briefly.delete("round"); place(); }, 360); }, 6000);
  }
  function struck(hits) { briefly.add("hit"); place(); win.webContents.send("hits", hits); }
  function hitsOver() { briefly.delete("hit"); place(); }

  // ---- open at login: Windows and Mac keep their own list, Linux desktops look for a file
  const linux = process.platform === "linux", QUIETLY = ["--quiet"];
  const exe = process.env.APPIMAGE || process.execPath; // the file they saved, not the place it unpacks to
  const auto = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "autostart", "bonk-club.desktop");
  const atLogin = () => linux ? fs.existsSync(auto) : app.getLoginItemSettings({ args: QUIETLY }).openAtLogin;
  function setAtLogin(on) {
    if (!linux) app.setLoginItemSettings({ openAtLogin: on, args: QUIETLY });
    else if (!on) fs.rmSync(auto, { force: true });
    else {
      fs.mkdirSync(path.dirname(auto), { recursive: true });
      fs.writeFileSync(auto, `[Desktop Entry]\nType=Application\nName=Bonk Club\nTryExec=${exe}\nExec="${exe}" --ozone-platform=x11 --quiet\nIcon=bonk-club\nX-GNOME-Autostart-enabled=true\n`);
    }
    menu();
  }

  // ---- the small menu in the top bar, or by the clock on Windows
  const icon = nativeImage.createFromPath(path.join(__dirname, "tray.png"));
  const tray = new Tray(process.platform === "darwin" ? icon.resize({ height: 18 }) : icon);
  tray.setToolTip("Bonk Club");
  if (process.platform === "win32") tray.on("click", () => win.isVisible() ? close() : byHand()); // elsewhere a click opens the menu
  function menu() {
    tray.setContextMenu(Menu.buildFromTemplate([
      win.isVisible() ? { label: "Hide Desk Cat", click: close } : { label: "Show Desk Cat", click: byHand },
      ...(newer ? [{ label: updating ? `Updating to ${newer}…` : `Update to ${newer}`, enabled: !updating, click: update }] : []),
      { label: "Open Bonk Club", click: () => shell.openExternal(site) },
      { type: "separator" },
      now.linked ? { label: "Connected (change it on your profile)", click: () => shell.openExternal(site + "/profile") } : { label: "Connect to your account…", click: () => { byHand(); press("connect"); } },
      ...(app.isPackaged ? [{ label: "Open when I log in", type: "checkbox", checked: atLogin(), click: (item) => setAtLogin(item.checked) }] : []),
      { type: "separator" },
      { label: "Quit", click: () => app.quit() },
    ]));
  }

  // ---- a newer version: one press puts it in this one's place and opens it. If that doesn't work, the download page opens instead
  const work = path.join(app.getPath("userData"), "update"), test = app.commandLine.getSwitchValue("latest");
  fs.rm(work, { recursive: true, force: true }, () => {}); // what the last update left
  async function update() {
    if (updating || !newer) return;
    updating = true; menu();
    const show = (done) => { if (!win.isDestroyed()) win.webContents.send("update", newer, done); };
    show(0);
    try { await require("./update.js")({ api: test ? test + ".json" : ABOUT + newer, exe, dir: work, show }); return app.quit(); }
    catch (e) { console.error("the update didn't work:", e.message); if (!e.cancelled) shell.openExternal(site + "/notch"); }
    updating = false; show(); menu();
  }
  async function check() {
    const page = await fetch(test || LATEST, { redirect: "manual" }).catch(() => null);
    const found = /\/tag\/v?(\d+\.\d+\.\d+)$/.exec(page?.headers.get("location") ?? "")?.[1];
    if (!found || updating || win.isDestroyed()) return; // no internet, say: in an hour then
    newer = found.localeCompare(require("./package.json").version, "en", { numeric: true }) > 0 ? found : "";
    win.webContents.send("update", newer); menu();
  }
  if (app.isPackaged || app.commandLine.hasSwitch("latest")) { check(); setInterval(check, 3600e3); }

  // ---- a different screen: start again in the right place (growing a shown window leaves parts that can't be clicked)
  const shape = () => { const d = screen.getPrimaryDisplay(); return JSON.stringify([d.bounds, d.workArea, d.scaleFactor]); }, began = shape();
  let settle;
  for (const e of ["display-metrics-changed", "display-added", "display-removed"]) screen.on(e, () => {
    clearTimeout(settle);
    settle = setTimeout(() => { if (shape() === began) return; app.relaunch({ args: [...process.argv.slice(1).filter((a) => a !== "--quiet"), "--quiet"] }); app.quit(); }, 1500);
  });

  app.on("second-instance", byHand); // opened again from the apps menu
  return { follow, close, update, struck, hitsOver, fullScreen };
};
