// Lets the colourful bars hear what the computer is playing. The sound only ever becomes the height of the bars: it isn't
// kept or sent anywhere. The page asks for it only while the bars are showing and a song plays.
const { spawn } = require("node:child_process");

module.exports = (win) => {
  const linux = process.platform === "linux";
  // Before 14.2 a Mac would ask to record the whole screen for this, so there the bars only pretend.
  const [major, minor] = process.getSystemVersion().split(".").map(Number), can = process.platform !== "darwin" || major > 14 || (major === 14 && minor >= 2);
  let ear = null;
  const stop = () => { ear?.kill(); ear = null; };
  // It has to come with a picture, so the picture is the notch itself and never your screen.
  if (!linux) win.webContents.session.setDisplayMediaRequestHandler((asked, answer) => answer({ video: asked.frame, audio: "loopback" }));
  const listen = (on) => {
    stop();
    if (!on || !can || win.isDestroyed()) return;
    if (!linux) return win.webContents.executeJavaScript("hear()", true).catch((e) => console.error("can't hear the song:", e.message));
    // stream.monitor: it's the speakers' sound, not a microphone, so Bluetooth headphones shouldn't switch to call quality.
    // On its own that also sends only the loudness, so peaks=false asks for the real wave.
    const mine = ear = spawn("parec", ["--raw", "-d", "@DEFAULT_MONITOR@", "--format=s16le", "--rate=24000", "--channels=1", "--latency-msec=30",
      "--client-name=Bonk Club", "--stream-name=Colourful bars", "--property=application.id=club.bonk.notch", "--property=stream.monitor=true", "--property=resample.peaks=false"], { stdio: ["ignore", "pipe", "ignore"] });
    mine.on("error", (e) => console.error("can't hear the song:", e.message)); // the bars pretend instead
    let rest = Buffer.alloc(0);
    mine.stdout.on("data", (b) => {
      b = Buffer.concat([rest, b]); const whole = b.length & ~1; rest = b.subarray(whole);
      if (mine === ear && !win.isDestroyed()) win.webContents.send("sound", b.subarray(0, whole));
    });
  };
  return { listen, stop };
};
