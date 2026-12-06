const path = require("path");

// Floating windows that live outside Afterglow: the Halo ring and the mini queue.
const KINDS = {
  halo: { flag: "haloOutside", size: "haloOutsideSize", x: "haloWinX", y: "haloWinY", corner: "top-right" },
  queue: { flag: "queueOutside", size: "queueOutsideSize", x: "queueWinX", y: "queueWinY", corner: "bottom-right" },
};
const ACTIONS = new Set(["jump", "back", "next", "toggle", "refresh"]);

function createEntityWindows({ BrowserWindow, screen, getSettings, updateSettings, getMainWindow, rootDir }) {
  const wins = { halo: null, queue: null };
  const saveTimers = {};
  let lastQueue = null, lastSignal = null;

  function alive(kind) { return wins[kind] && !wins[kind].isDestroyed(); }

  function defaultPosition(kind, size) {
    const area = screen.getPrimaryDisplay().workArea;
    const margin = 36;
    const x = area.x + area.width - size - margin;
    const y = KINDS[kind].corner === "top-right" ? area.y + margin + 40 : area.y + area.height - size - margin;
    return { x: Math.round(x), y: Math.round(y) };
  }

  // Keep the window on a real display even if a monitor was unplugged since it was placed.
  function onScreen(bounds) {
    const display = screen.getDisplayMatching(bounds);
    const area = display.workArea;
    const x = Math.max(area.x - Math.round(bounds.width * .3), Math.min(area.x + area.width - Math.round(bounds.width * .7), bounds.x));
    const y = Math.max(area.y - Math.round(bounds.height * .3), Math.min(area.y + area.height - Math.round(bounds.height * .7), bounds.y));
    return { ...bounds, x, y };
  }

  function wantedBounds(kind) {
    const settings = getSettings();
    const def = KINDS[kind];
    const size = Math.round(settings[def.size]);
    const saved = settings[def.x] >= 0 && settings[def.y] >= 0 ? { x: settings[def.x], y: settings[def.y] } : defaultPosition(kind, size);
    return onScreen({ ...saved, width: size, height: size });
  }

  function config() {
    const settings = getSettings();
    return { haloShape: settings.haloShape, haloIntensity: settings.haloIntensity, haloCover: settings.haloCover };
  }

  function create(kind) {
    const bounds = wantedBounds(kind);
    const win = new BrowserWindow({
      ...bounds,
      type: process.platform === "darwin" ? "panel" : undefined,
      transparent: true,
      frame: false,
      hasShadow: false,
      resizable: false,
      skipTaskbar: true,
      show: false,
      backgroundColor: "#00000000",
      webPreferences: {
        preload: path.join(rootDir, "entity-preload.js"),
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false,
      },
    });
    win.setAlwaysOnTop(true, "floating");
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    win.loadFile(path.join(rootDir, "entity.html"), { query: { kind } });
    win.once("ready-to-show", () => win.showInactive());
    win.webContents.on("did-finish-load", () => {
      win.webContents.send("entity-config", config());
      if (kind === "queue" && lastQueue) win.webContents.send("entity-queue", lastQueue);
      const main = getMainWindow();
      if (main && !main.isDestroyed()) main.webContents.send("entity-needs-state");
    });
    const remember = () => {
      clearTimeout(saveTimers[kind]);
      saveTimers[kind] = setTimeout(() => {
        if (!alive(kind)) return;
        const [x, y] = win.getPosition();
        const def = KINDS[kind];
        const settings = getSettings();
        if (settings[def.x] !== x || settings[def.y] !== y) updateSettings({ [def.x]: x, [def.y]: y });
      }, 250);
    };
    win.on("moved", remember);
    win.on("move", remember);
    win.on("closed", () => { wins[kind] = null; });
    wins[kind] = win;
  }

  // Create, remove and resize the windows so they match the settings.
  function sync() {
    const settings = getSettings();
    for (const kind of Object.keys(KINDS)) {
      const wanted = !!settings[KINDS[kind].flag];
      if (wanted && !alive(kind)) create(kind);
      else if (!wanted && alive(kind)) { wins[kind].destroy(); wins[kind] = null; }
      else if (wanted && alive(kind)) {
        const size = Math.round(settings[KINDS[kind].size]);
        const [w] = wins[kind].getSize();
        const [px, py] = wins[kind].getPosition();
        const saved = { x: settings[KINDS[kind].x], y: settings[KINDS[kind].y] };
        if (w !== size) wins[kind].setBounds(onScreen({ x: px, y: py, width: size, height: size }));
        else if (saved.x >= 0 && saved.y >= 0 && (Math.abs(saved.x - px) > 1 || Math.abs(saved.y - py) > 1)) wins[kind].setPosition(saved.x, saved.y);
      }
    }
    if (alive("halo")) wins.halo.webContents.send("entity-config", config());
  }

  function signal(payload) {
    lastSignal = payload;
    if (alive("halo") && !wins.halo.webContents.isLoadingMainFrame()) wins.halo.webContents.send("entity-signal", payload);
  }

  function queue(payload) {
    lastQueue = payload;
    if (alive("queue") && !wins.queue.webContents.isLoadingMainFrame()) wins.queue.webContents.send("entity-queue", payload);
  }

  function action(message) {
    const main = getMainWindow();
    if (!main || main.isDestroyed() || !ACTIONS.has(message?.action)) return;
    const index = Number.isInteger(message.index) ? message.index : undefined;
    main.webContents.send("entity-action", { action: message.action, index });
  }

  function destroy() {
    for (const kind of Object.keys(KINDS)) if (alive(kind)) wins[kind].destroy();
    wins.halo = wins.queue = null;
  }

  return { sync, signal, queue, action, destroy, KINDS, _last: () => ({ lastSignal, lastQueue }) };
}

module.exports = { createEntityWindows };
