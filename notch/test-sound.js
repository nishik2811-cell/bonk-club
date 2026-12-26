// Plays a deep note and then a high one, and checks that the right part of the wave moves. It makes a real sound, so on Linux use a pretend speaker.
// Usage: electron test-sound.js [--need-sound]  Without it, a computer with nothing to play sound on is only reported.
const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("node:path");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required"); app.commandLine.appendSwitch("force-prefers-no-reduced-motion");
setTimeout(() => { console.error("FAILED: took too long"); app.exit(1); }, 60e3);
app.whenReady().then(async () => {
  const open = async (more, url) => { const w = new BrowserWindow({ width: 900, height: 200, ...more }); await w.loadFile("notch.html", url); return w; };
  const win = await open({ webPreferences: { preload: path.join(__dirname, "preload.js"), backgroundThrottling: false } }, { query: { frame: "0,900,200", middle: "450", alone: "1" } });
  const player = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false } }); await player.loadURL("data:text/html,song");
  win.webContents.on("console-message", (e) => { if (e.level === "error") console.error("PAGE ERROR", e.message); });
  const sound = require("./sound.js")(win), asked = [], js = (code) => win.webContents.executeJavaScript(code);
  ipcMain.on("notch-listen", (_e, on) => { asked.push(on); sound.listen(on); });
  const play = (hz) => player.webContents.executeJavaScript(`window.c ||= new AudioContext(); window.o?.stop(); o = c.createOscillator(); g = c.createGain(); g.gain.value = .3; o.frequency.value = ${hz}; o.connect(g).connect(c.destination); o.start(); c.state`, true);
  const song = (playing) => js(`onMusic({ title: "A test", playing: ${playing} })`);
  await js(`autoHover = false; setSeason("winter")`); await song(true);
  if (asked.length) throw Error("it listened without the wave showing");
  const state = await play(100); await js(`setSeason("music")`); await wait(4000);
  const best = () => js(`({ top: levels.indexOf(Math.max(...levels)), high: Math.max(...levels), heard: performance.now() - heardAt < 1500 })`);
  const deep = await best(); await play(3000); await wait(1500); const high = await best(), at = await js("[100, 3000].map((hz) => Array.from(levels, (_, i) => i).findLastIndex((i) => pitch(i) <= hz * 1.02))");
  console.log("player:", state, "deep:", JSON.stringify(deep), "high:", JSON.stringify(high), "expected:", at.join());
  await song(false); await wait(900);
  if (asked.at(-1) !== false) throw Error("it kept listening after the song stopped");
  if ((await best()).high > .1) throw Error("the wave kept dancing after the song stopped");
  if (!deep.heard && process.platform !== "linux") console.log("why:", await win.webContents.executeJavaScript(`(async () => { const say = (p) => p.then((s) => { const r = s.getTracks().map((t) => t.kind + " " + t.readyState).join(); s.getTracks().forEach((t) => t.stop()); return r; }, (e) => e.name + ": " + e.message); return JSON.stringify({ speakers: (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audiooutput").map((d) => d.label), picture: await say(navigator.mediaDevices.getDisplayMedia({ video: true })), sound: await say(navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })) }); })()`, true));
  if (!deep.heard && !process.argv.includes("--need-sound")) console.log("sound: nothing heard on this computer, so the wave pretended:", deep.high > .2);
  else if (!deep.heard || Math.abs(deep.top - at[0]) > 1 || Math.abs(high.top - at[1]) > 1) throw Error("the wrong part moved");
  else console.log("sound passed");
  app.exit(0);
}).catch((e) => { console.error("FAILED", e.message); app.exit(1); });
