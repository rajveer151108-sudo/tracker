# Afterglow

Afterglow is an enhanced Spotify desktop player for macOS. It wraps the Spotify desktop app with word-synced lyrics, kinetic Word stream mode, album-art atmosphere, screen-edge glow, beat reaction, and a lightweight Spotify library/search view.

Word stream offers Punch, Slide, and Glide transitions. Slide is the default balance between readable timing and smooth motion.

Fast passages use adaptive transition timing so motion cannot pile up between closely timed words. Optional Emoji accents and Highlight keywords settings add sparse, deterministic visual flourishes without modifying lyric text.

Word timing uses a tiered resolver across BetterLyrics, LyricsPlus, BiniLyrics, and lrc.red. Providers are tried in parallel pairs, with LRCLIB retained as the line-synced fallback.

## Project Layout

- `main.js` - Electron bootstrap and IPC wiring.
- `preload.js`, `overlay-preload.js`, `tracker-webview-preload.js` - safe bridges between the main process and each window.
- `index.html` / `overlay.html` - main player shell and transparent screen-edge glow shell.
- `lyricsparse.js` - parsers for every lyric provider format.
- `src/main/` - native services, one job each:
  - `settings-store.js` - validated, persistent settings (add new setting defaults here).
  - `song-presets-store.js` - saved per-song looks.
  - `spotify-desktop.js` - Spotify desktop playback state and controls via AppleScript.
  - `spotify-library.js` - Spotify OAuth, Web API library/search/queue, local play history.
  - `spotify-canvas.js` - Spotify Canvas (looping song video) backgrounds.
  - `lyrics-service.js` - word-timed and line-timed lyric lookup with bounded caches.
  - `genre-service.js` - genre lookup and caching.
  - `tracker-sync.js` - encrypted Tracker session, realtime play ingestion, offline retry queue.
  - `vault-store.js` - local, private Vault for unreleased audio.
  - `glow-manager.js` - screen-edge overlay windows.
  - `playback-power.js` - keeps the Mac awake while music plays.
- `src/shared/` - pure logic shared by the app and the tests:
  - `visual-scenes.js` - lyric styles, glow styles and Director scene decisions.
  - `audio-structure.js` - beat-switch, build and drop detection from audio features.
  - `lyric-box.js`, `lyric-timing.js`, `playback-clock.js` - lyric sizing, timing and clock smoothing.
  - `album-focus.js` - finds the interesting part of album art for the album tour.
  - `dialogue-speaker.js` - who is singing a line (features, duets).
- `src/renderer/components/` - player UI, one area per file:
  - `core.js` - shared helpers and state; `init.js` - startup.
  - `home.js` - Home with the Arcade, Vinyl and CD player themes.
  - `lyrics.js`, `lyric-effects.js` - lyric rendering, emoji accents and keyword highlights.
  - `visual-automation.js` - Director mode, per-song looks and track-change transitions.
  - `beat.js` - system-audio capture and beat/voice reaction.
  - `frame-loop.js` - per-frame animation loop.
  - `backdrop.js` - album-art backgrounds.
  - `controls.js` - playback controls, keyboard shortcuts, fullscreen.
  - `queue-panel.js`, `account-panel.js`, `settings-panel.js` - side panels.
  - `vault.js` - Vault screen; `tracker-panel.js` - embedded Tracker.
- `src/renderer/styles/` - CSS split by UI area, imported by `src/renderer/styles.css`.
- `src/overlay/` - screen-edge glow rendering.
- `test/` - `node --test` suites.

## Development

```sh
npm install
npm start
```

## Checks

```sh
npm run check
npm test
```

## Build

```sh
npm run build:mac
```

The build script packages the app as `Afterglow.app`, installs it into `/Applications`, and signs it ad hoc so macOS will run it locally.
