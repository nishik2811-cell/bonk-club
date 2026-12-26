// Tells the notch what's playing and passes on its buttons, through each system's own media controls. Whatever plays
// shows up there by itself, an app or a browser tab, so there's nothing to connect.
const { spawn } = require("node:child_process");
const path = require("node:path");
const readline = require("node:readline");

const powershell = (file, ...rest) => [path.join(process.env.SystemRoot || "C:\\Windows", "System32/WindowsPowerShell/v1.0/powershell.exe"),
  ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(__dirname, file), ...rest]];

module.exports = (show) => {
  const mac = process.platform === "darwin";
  const [program, args] = mac ? ["/usr/bin/osascript", ["-l", "JavaScript", path.join(__dirname, "music-mac.js")]]
    : process.platform === "win32" ? powershell("music.ps1") : ["python3", [path.join(__dirname, "music.py")]];
  const helper = spawn(program, args, { stdio: ["pipe", "pipe", process.env.CI ? "inherit" : "ignore"], windowsHide: true });
  helper.on("error", (e) => console.error("no music controls:", e.message));
  helper.stdin.on("error", () => {});
  readline.createInterface({ input: helper.stdout }).on("line", (l) => show(JSON.parse(l)));
  return {
    press(word) {
      if (!/^(prev|toggle|next|pause|play)$/.test(word)) return;
      if (mac) spawn(program, [...args, word], { stdio: "ignore" }).on("error", () => {}); // that kind of script can't listen while it runs
      else helper.stdin.write(word + "\n");
    },
    stop: () => helper.kill(),
  };
};
module.exports.powershell = powershell;
