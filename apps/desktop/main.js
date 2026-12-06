const path = require("path");
const {
  app,
  BrowserWindow,
  ipcMain,
  screen,
  desktopCapturer,
  dialog,
  shell,
  safeStorage,
  systemPreferences,
  powerSaveBlocker,
  Menu,
} = require("electron");

// Electron 45's Core Audio Tap path does not reliably connect loopback audio
// when the app supplies its own desktop source. Electron 44 still supports the
// ScreenCaptureKit route, which works with macOS's granted Screen & System
// Audio Recording permission and avoids a native picker on every start.
if (process.platform === "darwin") {
  app.commandLine.appendSwitch("disable-features", "MacCatapLoopbackAudioForScreenShare");
}
const { createSettingsStore } = require("./src/main/settings-store");
const { createSongPresetsStore } = require("./src/main/song-presets-store");
const { createSpotifyDesktop } = require("./src/main/spotify-desktop");
const { createLyricsService } = require("./src/main/lyrics-service");
const { createGenreService } = require("./src/main/genre-service");
const { createSpotifyLibrary } = require("./src/main/spotify-library");
const { createTrackerSync } = require("./src/main/tracker-sync");
const { createGlowManager } = require("./src/main/glow-manager");
const { createPlaybackPowerGuard } = require("./src/main/playback-power");
const { createVaultStore } = require("./src/main/vault-store");
const { TRACKER_URL } = require("./src/shared/config");
const { createEntityWindows } = require("./src/main/entity-windows");

const rootDir = __dirname;
const settingsStore = createSettingsStore(app);
const songPresets = createSongPresetsStore(app);
const lyrics = createLyricsService(settingsStore.get);
const genre = createGenreService(app);
const vaultStore = createVaultStore(app, { trashItem: (filePath) => shell.trashItem(filePath) });

let mainWindow = null;
let immersive = false;
const playbackPower = createPlaybackPowerGuard(powerSaveBlocker);

const spotifyDesktop = createSpotifyDesktop({ app, getWindow: () => mainWindow });
const spotifyLibrary = createSpotifyLibrary({
  app,
  safeStorage,
  shell,
  isSpotifyUri: spotifyDesktop.isSpotifyUri,
});
const glow = createGlowManager({
  app,
  BrowserWindow,
  screen,
  getSettings: settingsStore.get,
  rootDir,
});
// Floating windows are fed by Afterglow's own window, so it must not be throttled while they are showing
// (otherwise the ring freezes whenever another app is in front).
function syncEntities() {
  entities.sync();
  if (mainWindow && !mainWindow.isDestroyed()) {
    const s = settingsStore.get();
    mainWindow.webContents.setBackgroundThrottling(!(s.haloOutside || s.queueOutside || s.lyricsOutside));
  }
}
function updateSettingsFromMain(patch) {
  const { settings } = settingsStore.update(patch);
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("settings", settings);
  if (typeof entities !== "undefined") syncEntities();
}
const entities = createEntityWindows({
  BrowserWindow,
  Menu,
  screen,
  openPanel: (which) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show(); mainWindow.focus();
    mainWindow.webContents.send("open-panel", which);
  },
  getSettings: settingsStore.get,
  updateSettings: updateSettingsFromMain,
  getMainWindow: () => mainWindow,
  rootDir,
});
const trackerSync = createTrackerSync({ app, safeStorage, getWindow: () => mainWindow });

function windowIsImmersive() {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  return process.platform === "darwin" ? mainWindow.isSimpleFullScreen() : mainWindow.isFullScreen();
}

function broadcastImmersive(on = windowIsImmersive()) {
  immersive = !!on;
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("fullscreen", immersive);
}

function setImmersive(on) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (!!on === windowIsImmersive()) return broadcastImmersive(on);
  immersive = !!on;
  if (process.platform === "darwin") mainWindow.setSimpleFullScreen(on);
  else mainWindow.setFullScreen(on);
  broadcastImmersive(on);
}

function createWindow(loadContent = true) {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 520,
    minHeight: 680,
    title: "Afterglow",
    backgroundColor: "#0b0b0f",
    frame: false,
    webPreferences: {
      preload: path.join(rootDir, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      // Let Chromium sleep when Afterglow is minimized or fully covered. The
      // visible player and glow overlays still render at their configured rate.
      backgroundThrottling: true,
      webviewTag: true,
    },
  });
  mainWindow.webContents.on("will-attach-webview", (event, webPreferences, params) => {
    try {
      if (params.partition !== "persist:afterglow-tracker") throw new Error("Unexpected webview partition");
      webPreferences.preload = path.join(rootDir, "tracker-webview-preload.js");
      webPreferences.nodeIntegration = false;
      webPreferences.contextIsolation = true;
      webPreferences.sandbox = true;
    } catch {
      event.preventDefault();
    }
  });
  if (loadContent) mainWindow.loadFile(path.join(rootDir, "index.html"));
  for (const eventName of ["enter-full-screen", "leave-full-screen", "enter-html-full-screen", "leave-html-full-screen"]) {
    mainWindow.on(eventName, () => broadcastImmersive());
  }
  mainWindow.on("closed", playbackPower.dispose);
  mainWindow.webContents.on("render-process-gone", playbackPower.dispose);
  glow.setMainWindow(mainWindow);
  mainWindow.on("closed", entities.destroy);
}

function registerIpc() {
  ipcMain.handle("now-playing", spotifyDesktop.readSpotify);
  ipcMain.handle("control", (_event, action) => spotifyDesktop.control(action));
  ipcMain.handle("seek", (_event, positionSec) => spotifyDesktop.seek(positionSec));
  ipcMain.handle("volume-set", (_event, volume) => spotifyDesktop.setVolume(volume));
  ipcMain.handle("play-uri", (_event, uri, context) => spotifyDesktop.playUri(uri, context));

  ipcMain.handle("lyrics", (_event, info) => lyrics.fetchLyrics(info || {}));
  ipcMain.handle("lyrics-diag", (_event, info) => lyrics.diagnose(info || {}));
  ipcMain.handle("genre", (_event, info) => genre.fetchGenre(info || {}));
  ipcMain.handle("screen-capture-status", () => process.platform === "darwin"
    ? systemPreferences.getMediaAccessStatus("screen")
    : "granted");
  ipcMain.handle("system-audio-source", async () => {
    const sources = await desktopCapturer.getSources({
      types: ["screen"],
      thumbnailSize: { width: 0, height: 0 },
      fetchWindowIcons: false,
    });
    if (!sources[0]) throw new Error("No screen source is available for system audio capture");
    return sources[0].id;
  });

  ipcMain.handle("history-get", spotifyLibrary.loadHistory);
  ipcMain.on("history-add", (_event, track) => spotifyLibrary.addHistory(track));
  ipcMain.handle("sp-login", spotifyLibrary.login);
  ipcMain.handle("sp-logout", spotifyLibrary.logout);
  ipcMain.handle("sp-status", spotifyLibrary.status);
  ipcMain.handle("sp-api", (_event, requestPath) => spotifyLibrary.api(requestPath));
  ipcMain.handle("spotify-public-playlist", (_event, playlistId) => spotifyLibrary.publicPlaylist(playlistId));
  ipcMain.handle("spotify-canvas", (_event, trackUri) => spotifyLibrary.canvas(trackUri));
  ipcMain.handle("tracker-connect", (_event, trackerSession) => trackerSync.connect(trackerSession));
  ipcMain.handle("tracker-disconnect", trackerSync.disconnect);
  ipcMain.handle("tracker-sync-status", trackerSync.status);
  ipcMain.on("tracker-observe", (_event, track) => trackerSync.observe(track));
  ipcMain.on("playback-active", (_event, active) => playbackPower.setActive(active === true));

  ipcMain.handle("vault-get", () => vaultStore.snapshot());
  ipcMain.handle("vault-import-audio", async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Add unreleased music to Vault",
      properties: ["openFile", "multiSelections"],
      filters: [
        { name: "Audio", extensions: ["mp3", "m4a", "wav", "aiff", "aif", "flac", "ogg", "opus"] },
        { name: "All files", extensions: ["*"] },
      ],
    });
    return result.canceled ? { ok: true, imported: [], library: vaultStore.snapshot() } : vaultStore.addFiles(result.filePaths);
  });
  ipcMain.handle("vault-update", (_event, id, patch) => vaultStore.update(id, patch));
  ipcMain.handle("vault-import-track-image", async (_event, id, kind) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: kind === "background" ? "Choose track background" : "Choose cover art",
      properties: ["openFile"],
      filters: [{ name: "Images", extensions: ["jpg", "jpeg", "png", "webp", "gif", "avif"] }],
    });
    return result.canceled ? { ok: false, canceled: true } : vaultStore.setTrackImage(id, result.filePaths[0], kind);
  });
  ipcMain.handle("vault-set-background", async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Choose a Vault background",
      properties: ["openFile"],
      filters: [{ name: "Images", extensions: ["jpg", "jpeg", "png", "webp", "gif", "avif"] }],
    });
    return result.canceled ? { ok: false, canceled: true } : vaultStore.setBackground(result.filePaths[0]);
  });
  ipcMain.handle("vault-clear-background", () => vaultStore.clearBackground());
  ipcMain.handle("vault-remove", (_event, id) => vaultStore.remove(id));
  ipcMain.handle("vault-reveal", (_event, id) => {
    const filePath = vaultStore.fileFor(id);
    if (!filePath) return { ok: false, error: "Track not found" };
    shell.showItemInFolder(filePath);
    return { ok: true };
  });
  ipcMain.handle("lyrics-custom-background", async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Choose a lyrics background",
      properties: ["openFile"],
      filters: [{ name: "Images", extensions: ["jpg", "jpeg", "png", "webp", "gif", "avif"] }],
    });
    return result.canceled ? { ok: false, canceled: true } : vaultStore.importImage(result.filePaths[0], "background");
  });

  ipcMain.handle("settings-get", settingsStore.get);
  ipcMain.handle("fullscreen-state", () => windowIsImmersive());
  ipcMain.handle("song-preset-get", (_event, key) => songPresets.get(key));
  ipcMain.handle("song-preset-set", (_event, payload) => songPresets.set(payload));
  ipcMain.handle("song-preset-remove", (_event, key) => songPresets.remove(key));
  ipcMain.on("settings-set", (_event, patch) => {
    const { before, settings } = settingsStore.update(patch);
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("settings", settings);
    if (settings.glowDisplays !== before.glowDisplays) glow.createOverlays();
    else glow.refresh();
    syncEntities();
  });

  ipcMain.handle("settings-reset", () => {
    const { before, settings } = settingsStore.reset();
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("settings", settings);
    if (settings.glowDisplays !== before.glowDisplays) glow.createOverlays();
    else glow.refresh();
    syncEntities();
    return settings;
  });

  ipcMain.on("entity-signal", (_event, payload) => { if (payload && typeof payload === "object") entities.signal(payload); });
  ipcMain.on("entity-queue", (_event, payload) => { if (payload && typeof payload === "object") entities.queue(payload); });
  ipcMain.on("entity-action", (_event, message) => entities.action(message));
  ipcMain.on("entity-lyrics", (_event, payload) => { if (payload && typeof payload === "object") entities.lyrics(payload); });
  ipcMain.on("entity-drag", (event, message) => entities.drag(event.sender, message));
  ipcMain.on("entity-resize", (event, message) => entities.resize(event.sender, message));
  ipcMain.on("entity-menu", (event) => entities.menu(event.sender));
  ipcMain.on("glow-update", (_event, patch) => glow.update(patch));
  ipcMain.on("glow-preview", (_event, patch) => glow.preview(patch));
  ipcMain.on("beat", (_event, value) => {
    if (typeof value === "number") glow.beat(value);
    else if (value && typeof value === "object") {
      const motion = {};
      for (const key of ["impact", "energy", "vocal", "lift", "word", "pace", "build", "duck", "drop", "emotion", "syllable", "phrase", "sibilance", "tempo", "pull"]) {
        if (typeof value[key] === "number" && Number.isFinite(value[key])) {
          motion[key] = Math.max(0, Math.min(1.5, value[key]));
        }
      }
      if (typeof value.sway === "number" && Number.isFinite(value.sway)) {
        motion.sway = Math.max(-1, Math.min(1, value.sway));
      }
      glow.beat(motion);
    }
  });
  ipcMain.on("fullscreen-toggle", () => setImmersive(!windowIsImmersive()));
  ipcMain.on("win-minimize", () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize();
  });
  ipcMain.on("win-close", () => {
    // Close the floating windows and glow overlays first so nothing is left to keep Afterglow open,
    // then quit. If macOS still has not let go a moment later, exit for real.
    entities.destroy();
    glow.destroy();
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
    app.quit();
    setTimeout(() => app.exit(0), 1500).unref();
  });
  ipcMain.on("tracker-open-external", () => shell.openExternal(TRACKER_URL));
}

app.whenReady().then(() => {
  settingsStore.load();
  songPresets.load();
  vaultStore.load();
  registerIpc();
  // Paint the full player before asking macOS Keychain to decrypt saved
  // sessions. A freshly rebuilt local app may need one approval; keeping the
  // renderer alive means Afterglow and that prompt remain visible meanwhile.
  createWindow();
  glow.createOverlays();
  glow.watchDisplays();
  syncEntities();
  mainWindow.webContents.once("did-finish-load", () => setTimeout(() => {
    spotifyLibrary.loadAuth();
    trackerSync.load();
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("auth-restored");
  }, 250));
});

app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => {
  playbackPower.dispose();
  entities.destroy();
  glow.destroy();
});
