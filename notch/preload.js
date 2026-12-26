const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("notch", {
  setShape: (rect) => ipcRenderer.send("notch-shape", rect),
  music: (word) => ipcRenderer.send("notch-music", String(word)),
  onMusic: (show) => ipcRenderer.on("music", (_e, info) => show(info)),
  listen: (on) => ipcRenderer.send("notch-listen", Boolean(on)),
  onSound: (hear) => ipcRenderer.on("sound", (_e, part) => hear(part)),
  timer: (word) => ipcRenderer.send("notch-timer", String(word)),
  onTimer: (show) => ipcRenderer.on("timer", (_e, now) => show(now)),
  onHits: (show) => ipcRenderer.on("hits", (_e, hits) => show(hits)),
  hitsOver: () => ipcRenderer.send("notch-hits-over"),
  onUpdate: (show) => ipcRenderer.on("update", (_e, version, done) => show(version, done)),
  update: () => ipcRenderer.send("notch-update"),
  close: () => ipcRenderer.send("notch-close"),
});
