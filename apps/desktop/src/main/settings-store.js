const fs = require("fs");
const path = require("path");
const LyricFonts = require("../shared/lyric-fonts");

const LYRIC_LAYOUTS = Object.freeze([
  "scroll", "stack", "wordstack", "flash", "wordstream", "kinetic", "morphstack",
  "prism", "buildstack", "constellation", "ribbon", "captioncards", "poster",
]);
const GLOW_STYLES = Object.freeze([
  "steady", "rotate", "comet", "frame", "flowline", "aurora", "halo", "prism",
  "horizon", "eclipse", "nebula",
]);

const DEFAULTS = {
  showLyrics: true,
  lyricsHighlight: "word",
  lyricsLayout: "scroll",
  phraseAccents: "editorial",
  lyricsHistoryLines: 4,
  lyricsMotion: "slide",
  lyricsEmoji: true,
  lyricsKeywords: true,
  lyricsWordSource: true,
  genreFeel: true,
  lyricsFit: true,
  lyricsEstimate: true,
  lyricsAlign: "center",
  lyricsFont: "sans",
  lyricsSize: 30,
  lyricsBlur: true,
  lyricsScrim: "soft",
  songPresetsEnabled: true,
  cinematicTransitions: true,
  trackTransitionStyle: "bloom",
  directorMode: false,
  directorBackdropRange: 8,
  directorLyricsLayouts: [...LYRIC_LAYOUTS],
  directorGlowStyles: [...GLOW_STYLES],
  automationNotifications: true,
  backdrop: true,
  backdropStyle: "blur",
  lyricsCustomBackground: "",
  backdropTourFocus: "smart",
  backdropTourZoom: 65,
  backdropOpacity: 60,
  backdropLive: 70,
  waterTouch: true,
  waterRain: true,
  waterRipple: 60,
  waterLinger: 55,
  visualiserColours: "mood",
  sceneryScene: "lake",
  sceneryLyricsSide: "left",
  sceneryLyrics: true,
  sceneryHalo: true,
  sceneryAlbumTint: true,
  sceneryMusic: 40,
  sceneryCustomPicture: "",
  glitchAmount: 60,
  haloEnabled: false,
  haloShape: "circle",
  haloSize: 16,
  haloX: 50,
  haloY: 36,
  haloIntensity: 70,
  haloCover: true,
  haloCutLyrics: true,
  haloOutside: false,
  haloOutsideSize: 340,
  haloWinX: -1,
  haloWinY: -1,
  queueEnabled: false,
  queueCorner: "bottom-right",
  queueStyle: "rays",
  queueSize: 100,
  queueOutside: false,
  queueOutsideSize: 340,
  queueOutsideSide: "auto",
  lyricsOutside: false,
  lyricsOutsideWidth: 760,
  lyricsOutsideHeight: 220,
  lyricsOutsideFont: 38,
  lyricsOutsideAlign: "center",
  lyricsOutsideBg: "transparent",
  lyricsOutsideFamily: "follow",
  lyricsOutsideBgOpacity: 60,
  lyricsOutsideTextColor: "#ffffff",
  lyricsOutsideAccentColor: "#ff7a90",
  lyricsOutsideAccentAuto: true,
  lyricsOutsideBgColor: "#0b0b12",
  lyricsWinX: -1,
  lyricsWinY: -1,
  queueWinX: -1,
  queueWinY: -1,
  lyricsOffsetX: 0,
  lyricsOffsetY: 0,
  backdropDance: 60,
  glow: true,
  glowStyle: "steady",
  glowScope: "everywhere",
  glowDisplays: "all",
  glowStrength: 100,
  glowThickness: 100,
  glowOverride: false,
  glowColorA: "#ff4d6d",
  glowColorB: "#7a5cff",
  beat: false,
  beatStrength: 100,
  musicMotion: true,
  lyricsDance: true,
  glowDance: true,
  motionStrength: 100,
  lyricsDanceStyle: "auto",
  performanceMode: "balanced",
  homeMode: "arcade",
  homeRealism: true,
  momentNeedleDrop: true,
  momentNeedleSound: true,
  momentLateNight: true,
  lateNightStart: 0,
  lateNightEnd: 5,
  momentCredits: true,
};

const LIMITS = {
  lyricsSize: [18, 160],
  lyricsHistoryLines: [2, 6],
  glowStrength: [0, 300],
  glowThickness: [20, 400],
  backdropOpacity: [0, 100],
  backdropLive: [0, 100],
  waterRipple: [0, 100],
  waterLinger: [0, 100],
  glitchAmount: [0, 100],
  sceneryMusic: [0, 100],
  lateNightStart: [0, 23],
  lateNightEnd: [0, 23],
  haloSize: [6, 40],
  haloX: [0, 100],
  haloY: [0, 100],
  haloIntensity: [0, 100],
  haloOutsideSize: [200, 700],
  haloWinX: [-1, 20000],
  haloWinY: [-1, 20000],
  queueSize: [60, 160],
  queueOutsideSize: [200, 560],
  lyricsOutsideWidth: [320, 1600],
  lyricsOutsideHeight: [100, 700],
  lyricsOutsideFont: [16, 110],
  lyricsOutsideBgOpacity: [0, 100],
  lyricsWinX: [-1, 20000],
  lyricsWinY: [-1, 20000],
  queueWinX: [-1, 20000],
  queueWinY: [-1, 20000],
  lyricsOffsetX: [-40, 40],
  lyricsOffsetY: [-40, 40],
  backdropDance: [0, 100],
  backdropTourZoom: [20, 140],
  beatStrength: [0, 300],
  motionStrength: [0, 250],
  directorBackdropRange: [0, 30],
};

const ENUMS = {
  lyricsHighlight: ["word", "sweep", "whole"],
  lyricsLayout: LYRIC_LAYOUTS,
  phraseAccents: ["off", "cards", "editorial"],
  lyricsMotion: ["punch", "slide", "glide", "cube"],
  lyricsAlign: ["center", "left"],
  lyricsFont: ["sans", "serif", "round"],
  lyricsOutsideFamily: ["follow", ...LyricFonts.keys()],
  lyricsScrim: ["off", "soft", "strong"],
  trackTransitionStyle: ["bloom", "card"],
  backdropStyle: ["blur", "album", "canvas", "liquid", "pearl", "water", "visualiser", "glitch", "warp", "custom", "black"],
  haloShape: ["circle", "squircle", "hexagon", "diamond", "flower"],
  queueCorner: ["top-left", "top-right", "bottom-left", "bottom-right"],
  queueStyle: ["rays", "circles"],
  queueOutsideSide: ["auto", "left", "right"],
  lyricsOutsideBg: ["transparent", "solid", "frosted", "album", "aurora"],
  lyricsOutsideAlign: ["center", "left"],
  visualiserColours: ["mood", "album"],
  sceneryScene: ["lake", "rain", "clouds", "forest", "custom"],
  sceneryLyricsSide: ["left", "right"],
  backdropTourFocus: ["smart", "center", "corners"],
  glowStyle: GLOW_STYLES,
  glowScope: ["everywhere", "tracker"],
  glowDisplays: ["all", "main"],
  lyricsDanceStyle: ["auto", "float", "punch", "sway", "shake", "bounce", "snap", "subtle"],
  performanceMode: ["battery", "balanced", "smooth"],
  homeMode: ["arcade", "vinyl", "cd"],
};

const LISTS = {
  directorLyricsLayouts: LYRIC_LAYOUTS,
  directorGlowStyles: GLOW_STYLES,
};

function clean(key, value) {
  if (LISTS[key]) {
    if (!Array.isArray(value)) return undefined;
    const allowed = LISTS[key];
    const cleaned = [...new Set(value.filter((entry) => allowed.includes(entry)))];
    return cleaned.length ? cleaned : [...DEFAULTS[key]];
  }
  if (typeof value !== typeof DEFAULTS[key]) return undefined;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return undefined;
    const [lo, hi] = LIMITS[key] || [0, 1000];
    return Math.min(hi, Math.max(lo, value));
  }
  if (ENUMS[key] && !ENUMS[key].includes(value)) return undefined;
  if ((key.startsWith("glowColor") || (key.startsWith("lyricsOutside") && key.endsWith("Color"))) && !/^#[0-9a-fA-F]{6}$/.test(value)) return undefined;
  return value;
}

function createSettingsStore(app) {
  const file = () => path.join(app.getPath("userData"), "settings.json");
  let settings = { ...DEFAULTS };

  function load() {
    try {
      const saved = JSON.parse(fs.readFileSync(file(), "utf8"));
      // Tape archive occupied the third home slot in older builds. That slot is
      // now the dedicated CD stereo, so existing installs move across cleanly.
      if (saved.homeMode === "tape") saved.homeMode = "cd";
      if (saved.homeMode === "midnight") saved.homeMode = "arcade";
      // Halo ring used to be a background style. It is its own movable entity now.
      if (saved.backdropStyle === "halo") { saved.backdropStyle = "blur"; saved.haloEnabled = true; }
      if (saved.lyricsLayout === "dualframes" || saved.lyricsLayout === "monitorframe") saved.lyricsLayout = "scroll";
      if (saved.lyricsLayout === "linebuilder") saved.lyricsLayout = "buildstack";
      if (saved.lyricsLayout === "orbit") saved.lyricsLayout = "wordstack";
      if (saved.glowStyle === "orbitline" || saved.glowStyle === "twinline") saved.glowStyle = "flowline";
      // Older builds used one switch for both kinds of motion. Preserve that
      // choice, while allowing lyrics and the screen glow to diverge now.
      if (!("lyricsDance" in saved) && "musicMotion" in saved) saved.lyricsDance = saved.musicMotion;
      if (!("glowDance" in saved) && "musicMotion" in saved) saved.glowDance = saved.musicMotion;
      for (const key of Object.keys(DEFAULTS)) {
        const value = clean(key, saved[key]);
        if (value !== undefined) settings[key] = value;
      }
    } catch {
      // First run uses defaults.
    }
    return settings;
  }

  function save() {
    try {
      // Write a temporary file and rename it over the old one, so a crash
      // mid-save cannot leave a half-written file that resets every setting.
      const temporary = `${file()}.tmp`;
      fs.writeFileSync(temporary, JSON.stringify(settings, null, 2));
      fs.renameSync(temporary, file());
    } catch {
      // Settings are non-critical; keep the in-memory copy if persistence fails.
    }
  }

  function update(patch) {
    const before = { ...settings };
    for (const key of Object.keys(DEFAULTS)) {
      if (!patch || !(key in patch)) continue;
      const value = clean(key, patch[key]);
      if (value !== undefined) settings[key] = value;
    }
    save();
    return { before, settings };
  }

  // Restore every setting to its default. The custom lyrics background picture
  // path is kept so a reset never silently throws away the user's import.
  function reset() {
    const before = { ...settings };
    settings = { ...DEFAULTS, directorLyricsLayouts: [...DEFAULTS.directorLyricsLayouts], directorGlowStyles: [...DEFAULTS.directorGlowStyles] };
    if (before.lyricsCustomBackground) settings.lyricsCustomBackground = before.lyricsCustomBackground;
    if (before.sceneryCustomPicture) settings.sceneryCustomPicture = before.sceneryCustomPicture;
    save();
    return { before, settings };
  }

  return { get: () => settings, load, update, reset };
}

module.exports = { createSettingsStore };
