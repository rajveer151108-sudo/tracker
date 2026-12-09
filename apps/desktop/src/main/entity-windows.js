const path = require("path");
const LyricFonts = require("../shared/lyric-fonts");

// Floating windows that live outside Afterglow: the Halo ring, the mini queue and the lyrics box.
// They are dragged, resized and right-clicked through messages from the window itself (a native drag
// region would swallow right-clicks).
const QUEUE_RATIO = 1.75;
const KINDS = {
  halo: { flag: "haloOutside", x: "haloWinX", y: "haloWinY", corner: "top-right", label: "Halo ring" },
  queue: { flag: "queueOutside", x: "queueWinX", y: "queueWinY", corner: "bottom-right", label: "Mini queue" },
  lyrics: { flag: "lyricsOutside", x: "lyricsWinX", y: "lyricsWinY", corner: "bottom-center", label: "Lyrics" },
};
const ACTIONS = new Set(["jump", "back", "next", "toggle", "refresh"]);
const SIZE_LIMITS = { halo: [200, 700], queue: [200, 560], lyricsW: [320, 1600], lyricsH: [100, 700] };
const clamp = (v, [lo, hi]) => Math.max(lo, Math.min(hi, Math.round(v)));

// Window size from the saved settings.
function sizeOf(kind, settings) {
  if (kind === "halo") { const s = clamp(settings.haloOutsideSize, SIZE_LIMITS.halo); return { width: s, height: s }; }
  if (kind === "queue") {
    const h = clamp(settings.queueOutsideSize, SIZE_LIMITS.queue);
    // the rays style can point any way round the disc, so its window is square with the disc in the middle
    if ((settings.queueStyle || "rays") !== "circles") { const side = Math.round(h * QUEUE_RATIO); return { width: side, height: side }; }
    return { width: Math.round(h * QUEUE_RATIO), height: h };
  }
  return { width: clamp(settings.lyricsOutsideWidth, SIZE_LIMITS.lyricsW), height: clamp(settings.lyricsOutsideHeight, SIZE_LIMITS.lyricsH) };
}

// The settings that describe a window of this size.
function sizePatch(kind, width, height, settings = {}) {
  if (kind === "halo") return { haloOutsideSize: clamp(Math.max(width, height), SIZE_LIMITS.halo) };
  if (kind === "queue") {
    const rays = (settings.queueStyle || "rays") !== "circles";
    return { queueOutsideSize: clamp(rays ? Math.min(width, height) / QUEUE_RATIO : height, SIZE_LIMITS.queue) };
  }
  return { lyricsOutsideWidth: clamp(width, SIZE_LIMITS.lyricsW), lyricsOutsideHeight: clamp(height, SIZE_LIMITS.lyricsH) };
}

function createEntityWindows({ BrowserWindow, Menu, screen, getSettings, updateSettings, getMainWindow, openPanel, rootDir }) {
  const wins = { halo: null, queue: null, lyrics: null };
  const saveTimers = {};
  const drags = {};
  const resizing = {};
  let lastQueue = null, lastSignal = null, lastLyrics = null;
  let closing = false; // once Afterglow is shutting down, never open the floating windows again

  const alive = (kind) => wins[kind] && !wins[kind].isDestroyed();
  const kindOf = (sender) => Object.keys(wins).find((kind) => alive(kind) && wins[kind].webContents === sender) || null;

  function defaultPosition(kind, size) {
    const area = screen.getPrimaryDisplay().workArea;
    const margin = 36;
    const def = KINDS[kind];
    if (def.corner === "bottom-center") return { x: Math.round(area.x + (area.width - size.width) / 2), y: Math.round(area.y + area.height - size.height - 90) };
    const x = area.x + area.width - size.width - margin;
    const y = def.corner === "top-right" ? area.y + margin + 40 : area.y + area.height - size.height - margin;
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
    const size = sizeOf(kind, settings);
    const saved = settings[def.x] >= 0 && settings[def.y] >= 0 ? { x: settings[def.x], y: settings[def.y] } : defaultPosition(kind, size);
    return onScreen({ ...saved, ...size });
  }

  // Which way the floating queue's songs fan out, as an angle in degrees (0 = to the right, 90 = down, 180 = to the left).
  // "auto" points them from the disc towards the middle of the screen, so they turn all the way round as the window is
  // dragged and never run off an edge. The other choices fix it to the left or right.
  let lastAngle = 0;
  function queueAngle(settings) {
    const choice = settings.queueOutsideSide || "auto";
    if (choice === "left") return 0;
    if (choice === "right") return 180;
    try {
      const bounds = alive("queue") ? wins.queue.getBounds() : wantedBounds("queue");
      const area = screen.getDisplayMatching(bounds).workArea;
      const dx = area.x + area.width / 2 - (bounds.x + bounds.width / 2);
      const dy = area.y + area.height / 2 - (bounds.y + bounds.height / 2);
      if (Math.hypot(dx, dy) > Math.min(area.width, area.height) * .06) lastAngle = Math.round(Math.atan2(dy, dx) * 1800 / Math.PI) / 10;
    } catch { /* keep the last angle */ }
    return lastAngle;
  }

  function config(kind) {
    const s = getSettings();
    if (kind === "halo") return { haloShape: s.haloShape, haloIntensity: s.haloIntensity, haloCover: s.haloCover };
    if (kind === "lyrics") {
      return {
        bg: s.lyricsOutsideBg, bgOpacity: s.lyricsOutsideBgOpacity, font: s.lyricsOutsideFont, align: s.lyricsOutsideAlign,
        textColor: s.lyricsOutsideTextColor, accentColor: s.lyricsOutsideAccentColor, accentAuto: s.lyricsOutsideAccentAuto !== false, bgColor: s.lyricsOutsideBgColor,
        fontFamily: s.lyricsFont, fontChoice: s.lyricsOutsideFamily || "follow",
      };
    }
    if (kind === "queue") {
      const angle = queueAngle(s);
      return { angle, side: Math.cos(angle * Math.PI / 180) >= 0 ? "left" : "right", style: s.queueStyle || "rays" };
    }
    return {};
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
        acceptFirstMouse: true,
      },
    });
    win.setAlwaysOnTop(true, "floating");
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    win.loadFile(path.join(rootDir, "entity.html"), { query: { kind } });
    win.once("ready-to-show", () => win.showInactive());
    win.webContents.on("did-finish-load", () => {
      win.webContents.send("entity-config", config(kind));
      if (kind === "queue" && lastQueue) win.webContents.send("entity-queue", lastQueue);
      if (kind === "lyrics" && lastLyrics) win.webContents.send("entity-lyrics", lastLyrics);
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
    let shownAngle = null;
    const followSide = () => {
      if (kind !== "queue" || !alive(kind) || win.webContents.isLoadingMainFrame()) return;
      const cfg = config(kind);
      if (shownAngle === null || Math.abs(cfg.angle - shownAngle) >= .5) { shownAngle = cfg.angle; win.webContents.send("entity-config", cfg); }
    };
    win.on("moved", () => { remember(); followSide(); });
    win.on("move", () => { remember(); followSide(); });
    win.on("closed", () => { wins[kind] = null; });
    wins[kind] = win;
  }

  // Create, remove and resize the windows so they match the settings.
  function sync() {
    if (closing) return;
    const settings = getSettings();
    for (const kind of Object.keys(KINDS)) {
      const wanted = !!settings[KINDS[kind].flag];
      if (wanted && !alive(kind)) create(kind);
      else if (!wanted && alive(kind)) { wins[kind].destroy(); wins[kind] = null; }
      else if (wanted && alive(kind) && !resizing[kind] && !drags[kind]) {
        const size = sizeOf(kind, settings);
        const [w, h] = wins[kind].getSize();
        const [px, py] = wins[kind].getPosition();
        const saved = { x: settings[KINDS[kind].x], y: settings[KINDS[kind].y] };
        if (w !== size.width || h !== size.height) wins[kind].setBounds(onScreen({ x: px, y: py, ...size }));
        else if (saved.x >= 0 && saved.y >= 0 && (Math.abs(saved.x - px) > 1 || Math.abs(saved.y - py) > 1)) wins[kind].setPosition(saved.x, saved.y);
      }
      if (alive(kind)) wins[kind].webContents.send("entity-config", config(kind));
    }
  }

  function signal(payload) {
    lastSignal = payload;
    if (alive("halo") && !wins.halo.webContents.isLoadingMainFrame()) wins.halo.webContents.send("entity-signal", payload);
  }

  function queue(payload) {
    lastQueue = payload;
    if (alive("queue") && !wins.queue.webContents.isLoadingMainFrame()) wins.queue.webContents.send("entity-queue", payload);
  }

  function lyrics(payload) {
    lastLyrics = payload;
    if (alive("lyrics") && !wins.lyrics.webContents.isLoadingMainFrame()) wins.lyrics.webContents.send("entity-lyrics", payload);
  }

  function action(message) {
    const main = getMainWindow();
    if (!main || main.isDestroyed() || !ACTIONS.has(message?.action)) return;
    const index = Number.isInteger(message.index) ? message.index : undefined;
    main.webContents.send("entity-action", { action: message.action, index });
  }

  // Dragging a window by hand. The pointer position is in screen coordinates, so the window cannot run away from it.
  function drag(sender, message) {
    const kind = kindOf(sender);
    if (!kind || !message) return;
    const win = wins[kind];
    if (message.phase === "start") {
      drags[kind] = { x: Number(message.x) || 0, y: Number(message.y) || 0, bounds: win.getBounds() };
    } else if (message.phase === "move" && drags[kind]) {
      const d = drags[kind];
      win.setBounds({ x: Math.round(d.bounds.x + (Number(message.x) || 0) - d.x), y: Math.round(d.bounds.y + (Number(message.y) || 0) - d.y), width: d.bounds.width, height: d.bounds.height });
    } else if (message.phase === "end") {
      delete drags[kind];
      const [x, y] = win.getPosition();
      updateSettings({ [KINDS[kind].x]: x, [KINDS[kind].y]: y });
    }
  }

  // Resizing from the bottom-right grip; the top-left corner stays where it is.
  function resize(sender, message) {
    const kind = kindOf(sender);
    if (!kind || !message) return;
    const win = wins[kind];
    if (message.phase === "start") {
      resizing[kind] = { x: Number(message.x) || 0, y: Number(message.y) || 0, bounds: win.getBounds() };
    } else if (message.phase === "move" && resizing[kind]) {
      const r = resizing[kind];
      const dx = (Number(message.x) || 0) - r.x, dy = (Number(message.y) || 0) - r.y;
      let width = r.bounds.width + dx, height = r.bounds.height + dy;
      if (kind === "halo") width = height = clamp(Math.max(width, height), SIZE_LIMITS.halo);
      else if (kind === "queue") {
        if ((getSettings().queueStyle || "rays") !== "circles") {
          const side = Math.round(clamp((r.bounds.width + (dx + dy) / 2) / QUEUE_RATIO, SIZE_LIMITS.queue) * QUEUE_RATIO);
          width = height = side;
        } else { height = clamp(r.bounds.height + (dx / QUEUE_RATIO + dy) / 2, SIZE_LIMITS.queue); width = Math.round(height * QUEUE_RATIO); }
      }
      else { width = clamp(width, SIZE_LIMITS.lyricsW); height = clamp(height, SIZE_LIMITS.lyricsH); }
      win.setBounds({ x: r.bounds.x, y: r.bounds.y, width, height });
    } else if (message.phase === "end" && resizing[kind]) {
      delete resizing[kind];
      const [width, height] = win.getSize();
      updateSettings(sizePatch(kind, width, height, getSettings()));
    }
  }

  // Grow or shrink by a factor (used by the right-click menu and the mouse wheel).
  function scale(kind, factor) {
    const settings = getSettings();
    const size = sizeOf(kind, settings);
    updateSettings(sizePatch(kind, size.width * factor, size.height * factor, settings));
  }

  function menu(sender) {
    const kind = kindOf(sender);
    if (!kind || !Menu) return;
    const settings = getSettings();
    const def = KINDS[kind];
    const presets = {
      halo: [["Small", 240], ["Medium", 340], ["Large", 480]],
      queue: [["Small", 260], ["Medium", 340], ["Large", 460]],
      lyrics: [["Small", [520, 160]], ["Medium", [760, 220]], ["Large", [1100, 300]]],
    }[kind];
    const setPreset = (value) => updateSettings(kind === "queue" ? { queueOutsideSize: value } : Array.isArray(value) ? sizePatch(kind, value[0], value[1], settings) : sizePatch(kind, value, value, settings));
    const template = [
      { label: def.label, enabled: false },
      { type: "separator" },
      { label: "Afterglow settings…", click: () => openPanel("settings") },
      { label: "Preview window…", click: () => openPanel("preview") },
      { type: "separator" },
      { label: "Bigger", click: () => scale(kind, 1.15) },
      { label: "Smaller", click: () => scale(kind, 1 / 1.15) },
      { label: "Size", submenu: presets.map(([label, value]) => ({ label, click: () => setPreset(value) })) },
    ];
    if (kind === "queue") {
      template.push({
        label: "Style",
        submenu: [["rays", "Rays"], ["circles", "Cover circles"]].map(([value, label]) => ({
          label, type: "radio", checked: (settings.queueStyle || "rays") === value, click: () => updateSettings({ queueStyle: value }),
        })),
      });
      template.push({
        label: "Side",
        submenu: [["auto", "Automatic (towards the screen's middle)"], ["left", "Always point right"], ["right", "Always point left"]].map(([value, label]) => ({
          label, type: "radio", checked: (settings.queueOutsideSide || "auto") === value, click: () => updateSettings({ queueOutsideSide: value }),
        })),
      });
    }
    if (kind === "halo") {
      template.push({
        label: "Shape",
        submenu: [["circle", "Circle"], ["squircle", "Rounded square"], ["hexagon", "Hexagon"], ["diamond", "Diamond"], ["flower", "Flower"]]
          .map(([value, label]) => ({ label, type: "radio", checked: settings.haloShape === value, click: () => updateSettings({ haloShape: value }) })),
      });
    }
    if (kind === "lyrics") {
      template.push(
        {
          label: "Background",
          submenu: [["transparent", "Transparent (just lyrics)"], ["solid", "Solid colour"], ["frosted", "Frosted glass"], ["album", "Album art"], ["aurora", "Aurora glow"]]
            .map(([value, label]) => ({ label, type: "radio", checked: settings.lyricsOutsideBg === value, click: () => updateSettings({ lyricsOutsideBg: value }) })),
        },
        {
          label: "Font",
          submenu: [["follow", "Same as Afterglow"], ...LyricFonts.FONTS.map((f) => [f.key, f.label])].map(([value, label]) => ({
            label, type: "radio", checked: (settings.lyricsOutsideFamily || "follow") === value, click: () => updateSettings({ lyricsOutsideFamily: value }),
          })),
        },
        { label: "Larger text", click: () => updateSettings({ lyricsOutsideFont: Math.min(110, settings.lyricsOutsideFont + 4) }) },
        { label: "Smaller text", click: () => updateSettings({ lyricsOutsideFont: Math.max(16, settings.lyricsOutsideFont - 4) }) },
      );
    }
    template.push(
      { label: "Reset position", click: () => {
        const size = sizeOf(kind, getSettings());
        const next = defaultPosition(kind, size);
        updateSettings({ [def.x]: next.x, [def.y]: next.y });
      } },
      { type: "separator" },
      { label: "Close this window", click: () => updateSettings({ [def.flag]: false }) },
    );
    Menu.buildFromTemplate(template).popup({ window: wins[kind] });
  }

  function destroy() {
    closing = true;
    for (const kind of Object.keys(saveTimers)) clearTimeout(saveTimers[kind]);
    for (const kind of Object.keys(KINDS)) if (alive(kind)) wins[kind].destroy();
    wins.halo = wins.queue = wins.lyrics = null;
  }

  return { sync, signal, queue, lyrics, action, drag, resize, menu, destroy, KINDS, sizeOf, sizePatch, _last: () => ({ lastSignal, lastQueue, lastLyrics }) };
}

module.exports = { createEntityWindows, sizeOf, sizePatch, QUEUE_RATIO };
