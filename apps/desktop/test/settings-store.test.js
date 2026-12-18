const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { createSettingsStore } = require("../src/main/settings-store");

test("the retired tape slot migrates to the dedicated CD player", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-settings-"));
  try {
    fs.writeFileSync(path.join(userData, "settings.json"), JSON.stringify({ homeMode: "tape" }));
    const store = createSettingsStore({ getPath: () => userData });
    assert.equal(store.load().homeMode, "cd");
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test("retired Midnight and Orbit modes migrate to supported experiences", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-settings-"));
  try {
    fs.writeFileSync(path.join(userData, "settings.json"), JSON.stringify({ homeMode: "midnight", lyricsLayout: "orbit" }));
    const settings = createSettingsStore({ getPath: () => userData }).load();
    assert.equal(settings.homeMode, "arcade");
    assert.equal(settings.lyricsLayout, "wordstack");
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test("the lyrics backdrop can persist a full blackout style", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-settings-"));
  try {
    const store = createSettingsStore({ getPath: () => userData });
    store.load();
    store.update({ backdropStyle: "black" });
    assert.equal(store.get().backdropStyle, "black");

    const reloaded = createSettingsStore({ getPath: () => userData });
    assert.equal(reloaded.load().backdropStyle, "black");
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test("a custom lyrics picture and its backdrop mode persist together", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-settings-"));
  try {
    const store = createSettingsStore({ getPath: () => userData });
    store.load();
    store.update({ backdropStyle: "custom", lyricsCustomBackground: "file:///private/afterglow/background.webp" });
    const settings = createSettingsStore({ getPath: () => userData }).load();
    assert.equal(settings.backdropStyle, "custom");
    assert.equal(settings.lyricsCustomBackground, "file:///private/afterglow/background.webp");
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test("creative lyric layouts and broken frame glow persist", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-settings-"));
  try {
    for (const lyricsLayout of ["kinetic", "morphstack", "prism", "buildstack", "constellation", "ribbon", "captioncards", "poster"]) {
      const store = createSettingsStore({ getPath: () => userData });
      store.load();
      store.update({ lyricsLayout, glowStyle: "frame" });
      const reloaded = createSettingsStore({ getPath: () => userData });
      assert.equal(reloaded.load().lyricsLayout, lyricsLayout);
      assert.equal(reloaded.get().glowStyle, "frame");
    }
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test("the retired line phrase builder migrates to the word stack version", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-settings-"));
  try {
    fs.writeFileSync(path.join(userData, "settings.json"), JSON.stringify({ lyricsLayout: "linebuilder" }));
    assert.equal(createSettingsStore({ getPath: () => userData }).load().lyricsLayout, "buildstack");
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test("phrase builder editorial accents and cinematic lyric sizes persist", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-settings-"));
  try {
    const store = createSettingsStore({ getPath: () => userData });
    store.load();
    store.update({ phraseAccents: "cards", lyricsSize: 148, glowThickness: 360 });
    const settings = createSettingsStore({ getPath: () => userData }).load();
    assert.equal(settings.phraseAccents, "cards");
    assert.equal(settings.lyricsSize, 148);
    assert.equal(settings.glowThickness, 360);
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test("visual automation features can be enabled and disabled independently", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-settings-"));
  try {
    const store = createSettingsStore({ getPath: () => userData });
    store.load();
    store.update({ songPresetsEnabled: false, cinematicTransitions: false, directorMode: true, automationNotifications: false });
    const settings = createSettingsStore({ getPath: () => userData }).load();
    assert.equal(settings.songPresetsEnabled, false);
    assert.equal(settings.cinematicTransitions, false);
    assert.equal(settings.directorMode, true);
    assert.equal(settings.automationNotifications, false);
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test("the tempo-driven flow streak persists", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-settings-"));
  try {
    const store = createSettingsStore({ getPath: () => userData });
    store.load();
    store.update({ glowStyle: "flowline" });
    assert.equal(createSettingsStore({ getPath: () => userData }).load().glowStyle, "flowline");
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test("the new cinematic glow styles persist", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-settings-"));
  try {
    const store = createSettingsStore({ getPath: () => userData });
    store.load();
    for (const glowStyle of ["aurora", "halo", "prism", "horizon", "eclipse", "nebula"]) {
      store.update({ glowStyle });
      assert.equal(store.get().glowStyle, glowStyle);
    }
    assert.equal(createSettingsStore({ getPath: () => userData }).load().glowStyle, "nebula");
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test("retired experimental edge lines migrate to the flow streak", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-settings-"));
  try {
    fs.writeFileSync(path.join(userData, "settings.json"), JSON.stringify({ glowStyle: "twinline" }));
    assert.equal(createSettingsStore({ getPath: () => userData }).load().glowStyle, "flowline");
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test("lyrics and glow dance settings persist independently", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-settings-"));
  try {
    const store = createSettingsStore({ getPath: () => userData });
    store.load();
    store.update({ lyricsDance: false, glowDance: true });

    const reloaded = createSettingsStore({ getPath: () => userData });
    const settings = reloaded.load();
    assert.equal(settings.lyricsDance, false);
    assert.equal(settings.glowDance, true);
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test("the old combined dance switch migrates to both new controls", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-settings-"));
  try {
    fs.writeFileSync(path.join(userData, "settings.json"), JSON.stringify({ musicMotion: false }));
    const store = createSettingsStore({ getPath: () => userData });
    const settings = store.load();
    assert.equal(settings.lyricsDance, false);
    assert.equal(settings.glowDance, false);
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test("Director style and glow allow-lists persist and discard unknown options", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-settings-"));
  try {
    const store = createSettingsStore({ getPath: () => userData });
    store.load();
    store.update({
      directorLyricsLayouts: ["constellation", "scroll", "constellation", "not-a-layout"],
      directorGlowStyles: ["aurora", "eclipse", "not-a-glow"],
    });
    assert.deepEqual(store.get().directorLyricsLayouts, ["constellation", "scroll"]);
    assert.deepEqual(store.get().directorGlowStyles, ["aurora", "eclipse"]);

    const settings = createSettingsStore({ getPath: () => userData }).load();
    assert.deepEqual(settings.directorLyricsLayouts, ["constellation", "scroll"]);
    assert.deepEqual(settings.directorGlowStyles, ["aurora", "eclipse"]);
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test("Director always keeps at least one available style and glow", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-settings-"));
  try {
    const store = createSettingsStore({ getPath: () => userData });
    store.load();
    store.update({ directorLyricsLayouts: [], directorGlowStyles: [] });
    assert.ok(store.get().directorLyricsLayouts.length > 1);
    assert.ok(store.get().directorGlowStyles.length > 1);
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test("non-numbers never reach numeric settings, and saves leave a complete file", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-settings-"));
  try {
    const store = createSettingsStore({ getPath: () => userData });
    store.load();
    store.update({ lyricsSize: Number.NaN, glowStrength: Infinity });
    assert.equal(store.get().lyricsSize, 30);
    assert.equal(store.get().glowStrength, 100);
    store.update({ lyricsSize: 64 });
    assert.equal(JSON.parse(fs.readFileSync(path.join(userData, "settings.json"), "utf8")).lyricsSize, 64);
    assert.equal(fs.existsSync(path.join(userData, "settings.json.tmp")), false);
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test("restoring defaults resets every setting but keeps the imported background picture", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-settings-"));
  try {
    const store = createSettingsStore({ getPath: () => userData });
    store.load();
    store.update({ lyricsSize: 90, lyricsScrim: "strong", trackTransitionStyle: "card", lyricsCustomBackground: "file:///me.png" });
    assert.equal(store.get().lyricsScrim, "strong");
    const { settings } = store.reset();
    assert.equal(settings.lyricsSize, 30);
    assert.equal(settings.lyricsScrim, "soft");
    assert.equal(settings.trackTransitionStyle, "bloom");
    assert.equal(settings.lyricsCustomBackground, "file:///me.png");
    assert.equal(JSON.parse(fs.readFileSync(path.join(userData, "settings.json"), "utf8")).lyricsSize, 30);
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test("new readability and transition settings only accept known values", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-settings-"));
  try {
    const store = createSettingsStore({ getPath: () => userData });
    store.load();
    store.update({ lyricsScrim: "nope", trackTransitionStyle: "spin" });
    assert.equal(store.get().lyricsScrim, "soft");
    assert.equal(store.get().trackTransitionStyle, "bloom");
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test("live backgrounds persist and their intensity is clamped", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-settings-"));
  try {
    const store = createSettingsStore({ getPath: () => userData });
    assert.equal(store.load().backdropLive, 70);
    assert.equal(store.get().waterTouch, true);
    assert.equal(store.get().waterRain, true);
    assert.equal(store.get().waterRipple, 60);
    assert.equal(store.get().waterLinger, 55);
    store.update({ backdropStyle: "water", waterRipple: 400, waterLinger: -3, waterTouch: false });
    assert.equal(store.get().backdropStyle, "water");
    assert.equal(store.get().waterRipple, 100);
    assert.equal(store.get().waterLinger, 0);
    assert.equal(store.get().waterTouch, false);
    assert.equal(store.get().visualiserColours, "mood");
    assert.equal(store.get().glitchAmount, 60);
    store.update({ backdropStyle: "visualiser", visualiserColours: "rainbow", glitchAmount: 250 });
    assert.equal(store.get().backdropStyle, "visualiser");
    assert.equal(store.get().visualiserColours, "mood");
    assert.equal(store.get().glitchAmount, 100);
    store.update({ backdropStyle: "glitch", visualiserColours: "album" });
    assert.equal(store.get().backdropStyle, "glitch");
    assert.equal(store.get().visualiserColours, "album");
    assert.equal(store.get().sceneryScene, "lake");
    assert.equal(store.get().sceneryLyricsSide, "left");
    assert.equal(store.get().homeRealism, true);
    assert.equal(store.get().momentNeedleDrop, true);
    assert.equal(store.get().momentCredits, true);
    assert.equal(store.get().lateNightStart, 0);
    assert.equal(store.get().lateNightEnd, 5);
    store.update({ lateNightStart: 30, lateNightEnd: -2, momentNeedleSound: false });
    assert.equal(store.get().lateNightStart, 23);
    assert.equal(store.get().lateNightEnd, 0);
    assert.equal(store.get().momentNeedleSound, false);
    store.update({ homeRealism: false });
    assert.equal(store.get().homeRealism, false);
    store.update({ sceneryScene: "forest", sceneryLyricsSide: "middle", sceneryMusic: 900, sceneryCustomPicture: "afterglow-media://background/x.jpg" });
    assert.equal(store.get().sceneryScene, "forest");
    assert.equal(store.get().sceneryLyricsSide, "left");
    assert.equal(store.get().sceneryMusic, 100);
    store.reset();
    assert.equal(store.get().sceneryScene, "lake");
    assert.equal(store.get().sceneryCustomPicture, "afterglow-media://background/x.jpg");
    for (const style of ["liquid", "warp"]) {
      store.update({ backdropStyle: style });
      assert.equal(store.get().backdropStyle, style);
    }
    store.update({ backdropLive: 400 });
    assert.equal(store.get().backdropLive, 100);
    store.update({ backdropLive: -5 });
    assert.equal(store.get().backdropLive, 0);
    assert.equal(createSettingsStore({ getPath: () => userData }).load().backdropStyle, "warp");
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test("Halo ring and mini queue are their own entities with clamped positions", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-settings-"));
  try {
    const store = createSettingsStore({ getPath: () => userData });
    const defaults = store.load();
    assert.equal(defaults.haloEnabled, false);
    assert.equal(defaults.queueEnabled, false);
    store.update({ haloEnabled: true, haloShape: "hexagon", haloX: 140, haloSize: 2, queueEnabled: true, queueOutside: true, lyricsOffsetY: -90 });
    const next = store.get();
    assert.equal(next.haloShape, "hexagon");
    assert.equal(next.haloX, 100);
    assert.equal(next.haloSize, 6);
    assert.equal(next.queueOutside, true);
    assert.equal(next.lyricsOffsetY, -40);
    store.update({ haloShape: "triangle" });
    assert.equal(store.get().haloShape, "hexagon");
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test("a saved Halo ring background style migrates to the Halo ring entity", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-settings-"));
  try {
    fs.writeFileSync(path.join(userData, "settings.json"), JSON.stringify({ backdropStyle: "halo" }));
    const settings = createSettingsStore({ getPath: () => userData }).load();
    assert.equal(settings.backdropStyle, "blur");
    assert.equal(settings.haloEnabled, true);
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test("floating lyrics settings validate colours, size and background", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-settings-"));
  try {
    const store = createSettingsStore({ getPath: () => userData });
    assert.equal(store.load().lyricsOutside, false);
    store.update({ lyricsOutside: true, lyricsOutsideBg: "frosted", lyricsOutsideTextColor: "#112233", lyricsOutsideWidth: 99999, lyricsOutsideAccentColor: "red" });
    const next = store.get();
    assert.equal(next.lyricsOutsideBg, "frosted");
    assert.equal(next.lyricsOutsideTextColor, "#112233");
    assert.equal(next.lyricsOutsideWidth, 1600);
    assert.equal(next.lyricsOutsideAccentColor, "#ff7a90");
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test("mini queue corner and the Pearl gel backdrop validate", () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "afterglow-settings-"));
  try {
    const store = createSettingsStore({ getPath: () => userData });
    store.load();
    store.update({ queueCorner: "top-left", backdropStyle: "pearl" });
    assert.equal(store.get().queueCorner, "top-left");
    assert.equal(store.get().backdropStyle, "pearl");
    assert.equal(store.get().lyricsOutsideAccentAuto, true);
    store.update({ lyricsOutsideAccentAuto: false });
    assert.equal(store.get().lyricsOutsideAccentAuto, false);
    store.update({ lyricsOutsideFamily: "futura" });
    assert.equal(store.get().lyricsOutsideFamily, "futura");
    store.update({ lyricsOutsideFamily: "comic-sans-9000" });
    assert.equal(store.get().lyricsOutsideFamily, "futura");
    store.update({ queueStyle: "circles" });
    assert.equal(store.get().queueStyle, "circles");
    store.update({ queueOutsideSide: "right" });
    assert.equal(store.get().queueOutsideSide, "right");
    store.update({ queueOutsideSide: "up" });
    assert.equal(store.get().queueOutsideSide, "right");
    store.update({ queueStyle: "sparkles" });
    assert.equal(store.get().queueStyle, "circles");
    store.update({ queueCorner: "middle", backdropStyle: "nonsense" });
    assert.equal(store.get().queueCorner, "top-left");
    assert.equal(store.get().backdropStyle, "pearl");
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});
