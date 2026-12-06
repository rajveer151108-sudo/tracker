const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("entity", {
  onSignal: (cb) => ipcRenderer.on("entity-signal", (_e, s) => cb(s)),
  onQueue: (cb) => ipcRenderer.on("entity-queue", (_e, s) => cb(s)),
  onConfig: (cb) => ipcRenderer.on("entity-config", (_e, s) => cb(s)),
  action: (action, index) => ipcRenderer.send("entity-action", { action, index }),
});
