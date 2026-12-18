// =====================================================================
  // Settings. To add a new setting: add a default in src/main/settings-store.js, then add a row here.
  // =====================================================================
  async function chooseLyricsCustomBackground() {
    const result = await window.tracker.chooseLyricsBackground().catch((error) => ({ ok: false, error: error?.message }));
    if (result?.canceled) return;
    if (!result?.ok) { showToast(`BACKGROUND: ${result?.error || "IMPORT FAILED"}`); return; }
    if (typeof markVisualControlManual === "function") markVisualControlManual("backdropStyle");
    window.tracker.setSettings({ lyricsCustomBackground: result.url, backdropStyle: "custom", backdrop: true });
    showToast("CUSTOM LYRICS BACKGROUND READY");
  }
  function clearLyricsCustomBackground() {
    if (typeof markVisualControlManual === "function") markVisualControlManual("backdropStyle");
    window.tracker.setSettings({ lyricsCustomBackground: "", ...(settings.backdropStyle === "custom" ? { backdropStyle: "blur" } : {}) });
    showToast("CUSTOM LYRICS BACKGROUND CLEARED");
  }
  const LYRIC_LAYOUT_OPTIONS = [
    ["scroll", "Scrolling"], ["stack", "Lyric stack"], ["wordstack", "Word stack"], ["flash", "Flash line"],
    ["wordstream", "Word stream"], ["kinetic", "Kinetic stack"], ["morphstack", "Morph stack"], ["prism", "Prism roll"],
    ["buildstack", "Phrase builder"], ["constellation", "Constellation"], ["ribbon", "Ribbon trail"],
    ["captioncards", "Caption cards"], ["poster", "Poster cutout"],
  ];
  const GLOW_STYLE_OPTIONS = [
    ["steady", "Steady"], ["rotate", "Rotating"], ["comet", "Comet"], ["frame", "Broken frame"],
    ["flowline", "Flow streak"], ["aurora", "Aurora curtains"], ["halo", "Halo bloom"],
    ["prism", "Prism facets"], ["horizon", "Horizon beams"], ["eclipse", "Eclipse rings"], ["nebula", "Nebula corners"],
  ];
  const SETTINGS_UI = [
    { type: "heading", label: "Preview" },
    { type: "button", label: "Preview window", hint: "A live miniature of your screen. Try glows, backgrounds and lyric styles, then drag the lyric box, pick a corner for the mini queue and resize things with the handles.",
      button: "Open Preview", action: () => { if (typeof openPreviewWindow === "function") openPreviewWindow(); } },

    { type: "heading", label: "Home" },
    { key: "homeRealism", label: "Realistic Vinyl and CD players", type: "toggle",
      hint: "The record and CD speed up and slow down like real motors, the tonearm swings on and creeps toward the label as the song plays, the light stays put on the spinning record, plus a wooden plinth, dust in the lamp light and a glowing time display on the CD player." },
    { key: "homeMode", label: "Home style", type: "choice",
      hint: "The same music library, rebuilt as three different listening spaces.",
      options: [["arcade", "Arcade"], ["vinyl", "Vinyl player"], ["cd", "CD player"]] },

    { type: "heading", label: "Lyrics" },
    { key: "showLyrics", label: "Show lyrics", type: "toggle" },
    { key: "lyricsWordSource", label: "Use real word timing when available", type: "toggle",
      hint: "Asks community lyric services that have word-by-word timing. Falls back to estimates if none is found." },
    { type: "button", label: "Check lyric sources", hint: "Shows what each lyric service returns for the song that's playing.",
      button: "Run check", action: () => runLyricsDiag() },
    { key: "lyricsHighlight", label: "Highlight", type: "choice",
      hint: "Uses exact word timing when a source provides it, then falls back to a musical estimate.",
      options: [["word", "Word by word"], ["sweep", "Sweep"], ["whole", "Whole line"]] },
    { key: "lyricsLayout", label: "Layout", type: "choice",
      hint: "Classic views, both lyric transitions from your newest reference, and Afterglow's creative layouts.",
      options: LYRIC_LAYOUT_OPTIONS },
    { key: "phraseAccents", label: "Phrase builder accents", type: "choice",
      hint: "Optional editorial contrast for Phrase builder. Cards highlights selected words; Editorial also adds a restrained type tilt.",
      options: [["off", "Clean"], ["cards", "Cards"], ["editorial", "Cards + tilt"]] },
    { key: "lyricsHistoryLines", label: "Lines in lyric stack", type: "range", min: 2, max: 6, step: 1, unit: "" },
    { key: "lyricsMotion", label: "Word transition", type: "choice",
      hint: "Cube rolls each word away like one face turning into the next—without drawing a literal cube.",
      options: [["punch", "Punch"], ["slide", "Slide"], ["glide", "Glide"], ["cube", "Cube"]] },
    { key: "lyricsEmoji", label: "Emoji accents", type: "toggle",
      hint: "Adds semantic emojis to expressive lyric lines and words without changing the lyric text." },
    { key: "lyricsKeywords", label: "Highlight keywords", type: "toggle",
      hint: "Gives words like love, fire, ice, and money a visual accent in Word stream." },
    { key: "lyricsFit", label: "Auto-fit lyric box", type: "toggle",
      hint: "Word-focused modes grow short words and shrink long ones to fill the invisible lyric box. Constellation stays compact so its full star map remains readable." },
    { key: "lyricsEstimate", label: "Estimate timing for unsynced songs", type: "toggle",
      hint: "If a song has no synced lyrics, spread the plain lyrics over the song. Use \u2190 \u2192 for precise 0.05s nudges, or hold Shift for 0.25s." },
    { key: "lyricsAlign", label: "Position", type: "choice", options: [["center", "Center"], ["left", "Left"]] },
    { key: "lyricsFont", label: "Font", type: "choice", options: [["sans", "Sans"], ["serif", "Serif"], ["round", "Rounded"]] },
    { key: "lyricsSize", label: "Lyric box", type: "range", min: 18, max: 160, step: 2, unit: "px",
      hint: "Sets the invisible lyric box. Short words grow to fill it; long words shrink automatically so they never spill out." },
    { key: "lyricsOffsetX", label: "Lyric box left / right", type: "range", min: -40, max: 40, step: 1, unit: "%",
      hint: "Slides the whole lyric box sideways. Drag it in Preview to place it by eye. 0 is centred." },
    { key: "lyricsOffsetY", label: "Lyric box up / down", type: "range", min: -40, max: 40, step: 1, unit: "%",
      hint: "Slides the whole lyric box up or down. 0 is the normal position." },
    { key: "lyricsBlur", label: "Blur lines that aren't playing", type: "toggle" },
    { key: "lyricsScrim", label: "Readability shade", type: "choice",
      hint: "Darkens the area behind the lyrics so they stay readable on bright artwork, album tours and Canvas videos.",
      options: [["off", "Off"], ["soft", "Soft"], ["strong", "Strong"]] },

    { type: "heading", label: "Scenes & automation" },
    { key: "songPresetsEnabled", label: "Saved looks for each song", type: "toggle", status: true,
      hint: "When enabled, a saved song look temporarily overrides Director Mode for that track. Your normal defaults return afterward." },
    { type: "button", label: "Save this song's current look",
      hint: "Remembers the lyric style, type, background, glow and motion currently on screen.",
      button: "Save / replace", action: () => saveCurrentSongPreset() },
    { type: "button", label: "Forget this song's saved look",
      hint: "Only removes the current song's custom look. Your global settings stay untouched.",
      button: "Forget", action: () => forgetCurrentSongPreset() },
    { key: "cinematicTransitions", label: "Cinematic track transitions", type: "toggle",
      hint: "Choreographs artwork, colour and typography when the actual song changes. Seeking and pausing do not trigger it." },
    { key: "trackTransitionStyle", label: "Track transition style", type: "choice",
      hint: "Light bloom crossfades the old cover into the new one and keeps the lyrics in view. Title card is the original full-screen card.",
      options: [["bloom", "Light bloom"], ["card", "Title card"]] },
    { key: "directorMode", label: "Director Mode", type: "toggle", status: true,
      hint: "Scores vocals, loudness, bass, instruments, drum pattern, harmonic colour, beat confidence, timbre, WPM, flow, emotion and upcoming lyrics. Normal scenes land between lines; verified production pivots can cut on the next word, and a cadence timer keeps the look evolving. A manual change locks only that control." },
    { key: "directorLyricsLayouts", label: "Director lyric styles", type: "multi",
      hint: "Director will only use the white styles. Tap a style to include or exclude it; at least one always stays enabled.",
      options: LYRIC_LAYOUT_OPTIONS },
    { key: "directorGlowStyles", label: "Director glow styles", type: "multi",
      hint: "Director will only use the white glow animations. Your manual glow choice still works independently.",
      options: GLOW_STYLE_OPTIONS },
    { key: "directorBackdropRange", label: "Director background shift", type: "range", min: 0, max: 30, step: 1, unit: "%",
      hint: "How far Director may move your Background opacity up or down around the value you set. 8% is gentle; 0% means Director never touches it." },
    { type: "button", label: "Reset Director",
      hint: "Unlocks every visual control, clears queued scene changes and learned section evidence, then directs the current song again from a clean slate.",
      button: "Reset & unlock", action: () => resetDirectorMode() },
    { key: "automationNotifications", label: "Show automation notices", type: "toggle",
      hint: "Shows the small top-right card when a saved look or Director scene is applied. Turning this off keeps every visual change silent." },

    { type: "heading", label: "Background" },
    { key: "backdrop", label: "Show background", type: "toggle" },
    { key: "backdropStyle", label: "Style", type: "choice",
      hint: "Canvas uses Spotify's looping visual when available. Liquid melt, Pearl gel, Water and Warp drive are live backgrounds that move with the music. Water also reacts to your cursor. Visualiser paints colours that follow the feel of the song; Glitch tears the cover apart on the hits. Custom uses your own picture. Blackout removes every background light.",
      options: [["blur", "Blurred"], ["album", "Album tour"], ["canvas", "Canvas"], ["liquid", "Liquid melt"], ["pearl", "Pearl gel"], ["water", "Water"], ["visualiser", "Visualiser"], ["glitch", "Glitch"], ["warp", "Warp drive"], ["custom", "My picture"], ["black", "Blackout"]] },
    { key: "backdropLive", label: "Live background intensity", type: "range", min: 0, max: 100, step: 1, unit: "%",
      hint: "How strongly Liquid melt and Warp drive move and glow. Lower is calmer; the other background styles ignore it." },
    { key: "waterTouch", label: "Water reacts to the cursor", type: "toggle",
      hint: "Moving the cursor over Afterglow leaves a wake in the Water background and a click drops a stone. Only while the Afterglow window is in front. Turn off for a surface that only moves with the music." },
    { key: "waterRain", label: "Water rain", type: "toggle",
      hint: "Now and then a raindrop lands somewhere on the Water background, so it never sits perfectly still." },
    { key: "waterRipple", label: "Water ripple strength", type: "range", min: 0, max: 100, step: 5, unit: "%",
      hint: "How big the cursor wake, splashes and raindrops are." },
    { key: "waterLinger", label: "Water ripple lifetime", type: "range", min: 0, max: 100, step: 5, unit: "%",
      hint: "How long ripples keep travelling before they fade. Low is a thick, quiet pond; high lets waves cross the whole window and bounce back." },
    { key: "visualiserColours", label: "Visualiser colours", type: "choice",
      hint: "Follow the song: slow, dark songs sink into deep blues and violets, bright, fast ones burst into warm and vivid colours. Album colours keeps the same movement but paints it with the cover's colours.",
      options: [["mood", "Follow the song"], ["album", "Album colours"]] },
    { key: "glitchAmount", label: "Glitch strength", type: "range", min: 0, max: 100, step: 5, unit: "%",
      hint: "How hard the Glitch background tears and splits the cover on each hit. 0% leaves just the scanlines." },
    { type: "button", label: "Reset water", hint: "Puts the four Water settings back to their defaults.",
      button: "Reset water", action: () => window.tracker.setSettings({ waterTouch: true, waterRain: true, waterRipple: 60, waterLinger: 55 }) },
    { type: "button", label: "Custom lyrics background", hint: "Imports a private local copy of your picture and keeps it behind every song until you change it.",
      button: "Choose picture", action: () => chooseLyricsCustomBackground() },
    { type: "button", label: "Clear custom background", hint: "Returns Custom mode to the normal blurred artwork background.",
      button: "Clear picture", action: () => clearLyricsCustomBackground() },
    { key: "backdropTourFocus", label: "Album tour focus", type: "choice",
      hint: "Smart artwork finds detailed, colourful areas automatically. Center stage stays near the middle; Classic corners keeps the original route.",
      options: [["smart", "Smart artwork"], ["center", "Center stage"], ["corners", "Classic corners"]] },
    { key: "backdropTourZoom", label: "Tour zoom", type: "range", min: 20, max: 140, step: 10, unit: "%" },
    { key: "backdropOpacity", label: "Opacity", type: "range", min: 0, max: 100, step: 5, unit: "%" },
    { key: "backdropDance", label: "Background dance", type: "range", min: 0, max: 100, step: 5, unit: "%",
      hint: "How much the background breathes with the beat. It always stays relative to your Opacity, so a dim background pulses gently instead of flashing. 0% keeps it still; needs Glow dance on." },

    { type: "heading", label: "Little moments" },
    { key: "momentNeedleDrop", label: "Needle drop", type: "toggle",
      hint: "When you start music after a pause, the window dims for a moment and the song blooms in from the middle." },
    { key: "momentNeedleSound", label: "Needle drop crackle", type: "toggle",
      hint: "A quiet vinyl crackle and needle thump with the needle drop. Plays on your Mac's speakers, under the music." },
    { key: "momentCredits", label: "Credits at the end of a song", type: "toggle",
      hint: "After the last lyric, the title, artist and album roll up like film credits, then the next song's cover slides in." },
    { key: "momentLateNight", label: "Late-night mode", type: "toggle",
      hint: "Late at night the whole app turns warmer and a little dimmer, and the lamp on the Vinyl player glows brighter." },
    { key: "lateNightStart", label: "Late night starts at", type: "range", min: 0, max: 23, step: 1, unit: ":00" },
    { key: "lateNightEnd", label: "Late night ends at", type: "range", min: 0, max: 23, step: 1, unit: ":00" },

    { type: "heading", label: "Scenery mode" },
    { type: "button", label: "Scenery mode", hint: "A calm full-window scene with the Halo ring in the middle and a few lines of lyrics at the side. Press C to open or close it; ↑ and ↓ change the scene.",
      button: "Open Scenery", action: () => window.Scenery?.open() },
    { key: "sceneryScene", label: "Scene", type: "choice",
      options: [["lake", "Night lake"], ["rain", "Rainy window"], ["clouds", "Drifting clouds"], ["forest", "Misty forest"], ["custom", "Your picture"]] },
    { type: "button", label: "Your own scenery picture", hint: "Imports a private copy of a photo to use as the scene. It stays until you clear it, even after Reset.",
      button: "Choose picture", action: () => window.Scenery?.choosePicture() },
    { type: "button", label: "Clear scenery picture", button: "Clear picture", action: () => window.Scenery?.clearPicture() },
    { key: "sceneryLyrics", label: "Show lyrics", type: "toggle" },
    { key: "sceneryLyricsSide", label: "Lyrics side", type: "choice", options: [["left", "Left"], ["right", "Right"]] },
    { key: "sceneryHalo", label: "Show the Halo ring", type: "toggle", hint: "Uses the shape, intensity and cover settings of the Halo ring." },
    { key: "sceneryAlbumTint", label: "Tint scenes with the album colours", type: "toggle" },
    { key: "sceneryMusic", label: "How much the scene reacts to the music", type: "range", min: 0, max: 100, step: 5, unit: "%",
      hint: "Ripples on the lake, fireflies, light through the clouds. 0% keeps the scene completely still apart from its own slow drift." },

    { type: "heading", label: "Halo ring (outside Afterglow)" },
    { key: "haloOutside", label: "Show Halo ring above other apps", type: "toggle",
      hint: "A ring of live audio bars around a spinning cover, floating over your desktop. Drag it anywhere, right-click it for settings or to close it, and drag its corner to resize." },
    { key: "haloShape", label: "Shape", type: "choice", options: [["circle", "Circle"], ["squircle", "Rounded square"], ["hexagon", "Hexagon"], ["diamond", "Diamond"], ["flower", "Flower"]] },
    { key: "haloIntensity", label: "Intensity", type: "range", min: 0, max: 100, step: 1, unit: "%",
      hint: "How tall the bars get and how bright the ring glows." },
    { key: "haloCover", label: "Show the album cover inside", type: "toggle" },
    { key: "haloOutsideSize", label: "Window size", type: "range", min: 200, max: 700, step: 10, unit: "px" },

    { type: "heading", label: "Mini queue" },
    { key: "queueEnabled", label: "Show mini queue in Afterglow", type: "toggle",
      hint: "A spinning disc with your next songs around it. Press a song to play it. The queue stays exactly as it is; only the marker moves." },
    { key: "queueStyle", label: "Style", type: "choice", options: [["rays", "Rays"], ["circles", "Cover circles"]],
      hint: "Rays writes each song name along a line fanning out from the disc. Cover circles sets each song as a round cover with its name beside it." },
    { key: "queueSize", label: "Size", type: "range", min: 60, max: 160, step: 5, unit: "%" },
    { key: "queueCorner", label: "Corner", type: "choice", options: [["top-left", "Top left"], ["top-right", "Top right"], ["bottom-left", "Bottom left"], ["bottom-right", "Bottom right"]],
      hint: "Which corner of Afterglow the queue sits in. The floating queue uses the same side." },
    { key: "queueOutside", label: "Also float outside Afterglow", type: "toggle",
      hint: "Shows the mini queue in its own window above your other apps. Drag it anywhere on screen." },
    { key: "queueOutsideSize", label: "Outside window size", type: "range", min: 200, max: 560, step: 10, unit: "px" },
    { key: "queueOutsideSide", label: "Outside window side", type: "choice", options: [["auto", "Automatic"], ["left", "Point right"], ["right", "Point left"]],
      hint: "Automatic turns the songs all the way round the disc as you drag the window, so they always point at the middle of the screen. The other choices keep them pointing one way." },

    { type: "heading", label: "Floating lyrics" },
    { key: "lyricsOutside", label: "Show lyrics outside Afterglow", type: "toggle",
      hint: "A lyrics box in its own window above your other apps. Drag it anywhere, right-click it for settings or to close it, and drag its bottom-right corner to resize." },
    { key: "lyricsOutsideBg", label: "Background", type: "choice", options: [["transparent", "Transparent (just lyrics)"], ["solid", "Solid colour"], ["frosted", "Frosted glass"], ["album", "Album art"], ["aurora", "Aurora glow"]] },
    { key: "lyricsOutsideBgOpacity", label: "Background strength", type: "range", min: 0, max: 100, step: 5, unit: "%" },
    { key: "lyricsOutsideFamily", label: "Font", type: "choice", fontPreview: true, options: window.LyricFonts ? window.LyricFonts.options() : [["follow", "Same as Afterglow"]],
      hint: "Fonts that come with your Mac. Same as Afterglow uses the font chosen under Lyrics." },
    { key: "lyricsOutsideFont", label: "Text size", type: "range", min: 16, max: 110, step: 2, unit: "px" },
    { key: "lyricsOutsideWidth", label: "Window width", type: "range", min: 320, max: 1600, step: 20, unit: "px" },
    { key: "lyricsOutsideHeight", label: "Window height", type: "range", min: 100, max: 700, step: 10, unit: "px" },
    { key: "lyricsOutsideAlign", label: "Text alignment", type: "choice", options: [["center", "Centre"], ["left", "Left"]] },
    { key: "lyricsOutsideTextColor", label: "Text colour", type: "color" },
    { key: "lyricsOutsideAccentAuto", label: "Highlight from the album colours", type: "toggle",
      hint: "Sung words use the album's main colour. If that is too close to your text colour they use the second colour, and if both are too close, a contrasting one." },
    { key: "lyricsOutsideAccentColor", label: "Highlight colour (when the album colours are off)", type: "color" },
    { key: "lyricsOutsideBgColor", label: "Background colour", type: "color" },

    { type: "heading", label: "Screen glow" },
    { key: "glow", label: "Screen glow", hint: "Lights the edges of your screen", type: "toggle" },
    { key: "glowStyle", label: "Animation", type: "choice",
      hint: "Choose a distinct light language: drifting Aurora, a soft Halo, faceted Prism, a rising Horizon, orbital Eclipse rings, Nebula corners, or the original edge treatments.",
      options: GLOW_STYLE_OPTIONS },
    { key: "glowStrength", label: "Glow level", type: "range", min: 10, max: 200, step: 10, unit: "%" },
    { key: "glowThickness", label: "Thickness", type: "range", min: 40, max: 400, step: 10, unit: "%" },
    { key: "glowOverride", label: "Use my own colours", hint: "Otherwise the glow takes two colours from the album cover.", type: "toggle" },
    { key: "glowColorA", label: "Colour 1", type: "color" },
    { key: "glowColorB", label: "Colour 2", type: "color" },
    { key: "glowScope", label: "Glow shows", type: "choice", options: [["everywhere", "Everywhere"], ["tracker", "Only with Afterglow open"]] },
    { key: "glowDisplays", label: "Screens", type: "choice", options: [["all", "All screens"], ["main", "Main screen"]] },

    { type: "heading", label: "Music motion" },
    { key: "genreFeel", label: "Match the feel to the genre", type: "toggle",
      hint: "Rap: fast and punchy. R&B: slow and dreamy, with lines lighting up whole. Pop, rock and electronic get their own speeds." },
    { key: "beat", label: "Listen and react to the song", type: "toggle", status: true,
      hint: "Analyses the audio your Mac is playing. macOS may ask for permission the first time." },
    { key: "lyricsDance", label: "Lyrics dance", type: "toggle",
      hint: "Lets the type follow vocals, syllables, melodic lift and beat drops." },
    { key: "glowDance", label: "Glow dance", type: "toggle",
      hint: "Lets the screen-edge glow react independently from the lyrics." },
    { key: "lyricsDanceStyle", label: "Lyrics dance style", type: "choice",
      hint: "Auto gives each genre its own movement, or choose one style for every song.",
      options: [["auto", "Auto by genre"], ["float", "Vocal float"], ["punch", "Rap punch"], ["sway", "Jazz sway"],
        ["shake", "Rock shake"], ["bounce", "Pop bounce"], ["snap", "Electronic snap"], ["subtle", "Subtle"]] },
    { key: "motionStrength", label: "Dance strength", type: "range", min: 0, max: 200, step: 10, unit: "%" },
    { key: "beatStrength", label: "Beat punch", type: "range", min: 0, max: 200, step: 10, unit: "%" },

    { type: "heading", label: "Window & performance" },
    { key: "performanceMode", label: "Visual refresh", type: "choice",
      hint: "Balanced saves substantial CPU while CSS keeps motion smooth. Battery saver is best for long listening sessions.",
      options: [["battery", "Battery saver"], ["balanced", "Balanced"], ["smooth", "Maximum smoothness"]] },
    { type: "button", label: "Fullscreen lyrics", hint: "Same as pressing F. Press Esc to leave.", button: "Enter / exit",
      action: () => window.tracker.toggleFullscreen() },

    { type: "heading", label: "Reset" },
    { type: "button", label: "Restore all defaults",
      hint: "Puts every setting back to how Afterglow first shipped. Your saved song looks, Vault and custom background picture are kept.",
      button: "Restore defaults", danger: true, action: () => restoreAllDefaults() },
  ];
  let settings = {};
  const controlsByKey = {};

  async function restoreAllDefaults() {
    if (!confirm("Restore every setting to its default?\n\nSaved song looks, your Vault and your custom background picture are kept.")) return;
    const restored = await window.tracker.resetSettings?.().catch(() => null);
    if (typeof resetDirectorMode === "function") resetDirectorMode();
    showToast(restored ? "SETTINGS RESTORED TO DEFAULTS" : "COULDN'T RESTORE SETTINGS");
  }

  // Settings are grouped into sections with a sidebar and a search box, so a
  // long list stays easy to scan. Each heading in SETTINGS_UI starts a section.
  function settingsSectionId(label) {
    return "settings-" + String(label).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }
  function filterSettings(query) {
    const needle = String(query || "").trim().toLowerCase();
    let visibleRows = 0;
    document.querySelectorAll("#settingsRows .settingsSection").forEach((section) => {
      let sectionHits = 0;
      section.querySelectorAll(".row").forEach((row) => {
        const hit = !needle || row.dataset.search.includes(needle);
        row.hidden = !hit;
        if (hit) sectionHits++;
      });
      section.hidden = sectionHits === 0;
      visibleRows += sectionHits;
      const link = document.querySelector(`#settingsNav [data-target="${section.id}"]`);
      if (link) link.classList.toggle("dim", sectionHits === 0);
    });
    const empty = $("settingsEmpty");
    if (empty) empty.hidden = visibleRows > 0;
  }
  function markActiveSettingsSection() {
    const scroller = $("settingsRows");
    if (!scroller) return;
    const top = scroller.getBoundingClientRect().top + 24;
    let active = null;
    scroller.querySelectorAll(".settingsSection:not([hidden])").forEach((section) => {
      if (section.getBoundingClientRect().top <= top) active = section.id;
    });
    active ||= scroller.querySelector(".settingsSection:not([hidden])")?.id;
    document.querySelectorAll("#settingsNav button").forEach((button) => button.classList.toggle("active", button.dataset.target === active));
  }

  function buildSettingsPanel() {
    const rows = $("settingsRows");
    const nav = $("settingsNav");
    rows.innerHTML = "";
    if (nav) nav.innerHTML = "";
    let section = null;
    for (const def of SETTINGS_UI) {
      if (def.type === "heading") {
        section = document.createElement("section");
        section.className = "settingsSection";
        section.id = settingsSectionId(def.label);
        const h = document.createElement("h3"); h.className = "heading"; h.textContent = def.label;
        section.appendChild(h);
        rows.appendChild(section);
        if (nav) {
          const link = document.createElement("button");
          link.type = "button";
          link.dataset.target = section.id;
          link.textContent = def.label;
          link.addEventListener("click", () => {
            const target = $(link.dataset.target);
            if (target) rows.scrollTo({ top: target.offsetTop - rows.offsetTop - 4, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
          });
          nav.appendChild(link);
        }
        continue;
      }
      const row = document.createElement("div");
      row.className = "row";
      row.dataset.search = [section?.querySelector("h3")?.textContent, def.label, def.hint, def.button, ...(def.options || []).map((option) => option[1])].filter(Boolean).join(" ").toLowerCase();
      if (def.key) row.dataset.setting = def.key;
      const left = document.createElement("div");
      const lbl = document.createElement("div"); lbl.className = "lbl"; lbl.textContent = def.label;
      left.appendChild(lbl);
      if (def.hint) {
        const hint = document.createElement("div"); hint.className = "hint"; hint.textContent = def.hint;
        left.appendChild(hint);
      }
      if (def.status) {
        const st = document.createElement("div"); st.className = "hint status"; st.id = "status_" + def.key;
        left.appendChild(st);
      }
      row.appendChild(left);

      if (def.type === "toggle") {
        const sw = document.createElement("label"); sw.className = "switch";
        const input = document.createElement("input"); input.type = "checkbox";
        input.addEventListener("change", () => {
          if (typeof markVisualControlManual === "function") markVisualControlManual(def.key);
          window.tracker.setSettings({ [def.key]: input.checked });
          if (def.key === "beat" && input.checked && typeof startBeat === "function") startBeat(true);
        });
        sw.appendChild(input); sw.appendChild(document.createElement("span"));
        row.appendChild(sw);
        controlsByKey[def.key] = (v) => { input.checked = !!v; };
      } else if (def.type === "choice") {
        const seg = document.createElement("div"); seg.className = "seg";
        const btns = def.options.map(([val, text]) => {
          const b = document.createElement("button"); b.textContent = text;
          if (def.fontPreview && val !== "follow" && window.LyricFonts) {
            const f = window.LyricFonts.byKey(val);
            if (f) { b.style.fontFamily = f.css; b.style.fontWeight = String(f.weight === 400 ? 400 : 600); b.style.fontStyle = f.style || "normal"; b.style.fontSize = "13px"; }
          }
          b.addEventListener("click", () => {
            if (typeof markVisualControlManual === "function") markVisualControlManual(def.key);
            window.tracker.setSettings({ [def.key]: val });
          });
          seg.appendChild(b); return [val, b];
        });
        row.appendChild(seg);
        controlsByKey[def.key] = (v) => btns.forEach(([val, b]) => b.classList.toggle("active", val === v));
      } else if (def.type === "multi") {
        const seg = document.createElement("div"); seg.className = "seg multi";
        const btns = def.options.map(([val, text]) => {
          const b = document.createElement("button"); b.textContent = text;
          b.addEventListener("click", () => {
            const selected = new Set(Array.isArray(settings[def.key]) ? settings[def.key] : def.options.map(([option]) => option));
            if (selected.has(val)) {
              if (selected.size === 1) return showToast("DIRECTOR NEEDS AT LEAST ONE OPTION");
              selected.delete(val);
            } else selected.add(val);
            const next = def.options.map(([option]) => option).filter((option) => selected.has(option));
            settings = { ...settings, [def.key]: next };
            controlsByKey[def.key]?.(next);
            window.tracker.setSettings({ [def.key]: next });
          });
          seg.appendChild(b); return [val, b];
        });
        row.appendChild(seg);
        controlsByKey[def.key] = (v) => {
          const selected = new Set(Array.isArray(v) ? v : []);
          btns.forEach(([val, b]) => b.classList.toggle("active", selected.has(val)));
        };
      } else if (def.type === "color") {
        const input = document.createElement("input"); input.type = "color"; input.className = "colorIn";
        input.addEventListener("input", () => {
          if (typeof markVisualControlManual === "function") markVisualControlManual(def.key);
          window.tracker.setSettings({ [def.key]: input.value });
        });
        row.appendChild(input);
        controlsByKey[def.key] = (v) => { if (input.value !== v) input.value = v; };
      } else if (def.type === "button") {
        const b = document.createElement("button"); b.className = def.danger ? "btn danger" : "btn"; b.textContent = def.button;
        b.addEventListener("click", def.action);
        row.appendChild(b);
      } else if (def.type === "range") {
        const box = document.createElement("div"); box.className = "rng";
        const input = document.createElement("input");
        input.type = "range"; input.min = def.min; input.max = def.max; input.step = def.step;
        const val = document.createElement("span");
        input.addEventListener("input", () => {
          if (typeof markVisualControlManual === "function") markVisualControlManual(def.key);
          val.textContent = input.value + (def.unit || "");
          window.tracker.setSettings({ [def.key]: Number(input.value) });
        });
        box.appendChild(input); box.appendChild(val);
        row.appendChild(box);
        controlsByKey[def.key] = (v) => { input.value = v; val.textContent = v + (def.unit || ""); };
      }
      (section || rows).appendChild(row);
    }
    const empty = document.createElement("p");
    empty.id = "settingsEmpty";
    empty.className = "settingsEmpty";
    empty.hidden = true;
    empty.textContent = "No settings match that search. Try a shorter word, like “glow” or “font”.";
    rows.appendChild(empty);
    rows.addEventListener("scroll", markActiveSettingsSection, { passive: true });
    const search = $("settingsSearch");
    if (search && !search.dataset.bound) {
      search.dataset.bound = "1";
      search.addEventListener("input", () => { filterSettings(search.value); markActiveSettingsSection(); });
      search.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && search.value) { event.stopPropagation(); search.value = ""; filterSettings(""); }
      });
    }
    requestAnimationFrame(markActiveSettingsSection);
  }

  let lyricsWereOn = true;
  let appliedLyricsLayout = null;
  let appliedBackdropZoom = null;
  let lyricsLayoutTransition = 0;
  function syncRenderedLyricsLayout(layout) { appliedLyricsLayout = layout || null; }
  function applySettings() {
    for (const def of SETTINGS_UI) if (def.key && controlsByKey[def.key]) controlsByKey[def.key](settings[def.key]);

    document.body.classList.toggle("noblur", !settings.lyricsBlur);
    document.body.dataset.scrim = settings.lyricsScrim || "soft";
    document.body.dataset.trackTransition = settings.trackTransitionStyle || "bloom";
    document.body.classList.toggle("center", settings.lyricsAlign === "center");
    document.body.dataset.font = settings.lyricsFont;
    document.body.dataset.motion = settings.lyricsMotion || "slide";
    document.body.dataset.phraseAccents = settings.phraseAccents || "editorial";
    document.body.classList.toggle("word-emoji", !!settings.lyricsEmoji);
    document.body.classList.toggle("word-keywords", !!settings.lyricsKeywords);
    const lyricsDance = settings.lyricsDance !== false;
    const glowDance = settings.glowDance !== false;
    document.body.classList.toggle("music-motion", lyricsDance);
    document.body.classList.toggle("lyrics-motion", lyricsDance);
    document.body.classList.toggle("glow-motion", glowDance);
    document.body.dataset.performance = settings.performanceMode || "balanced";
    const previousHomeMode=document.body.dataset.homeMode||"",nextHomeMode=settings.homeMode||"arcade";
    document.body.dataset.homeMode = nextHomeMode;
    if (typeof renderHome === "function") renderHome();
    if(previousHomeMode&&typeof onHomeModeChange==="function")onHomeModeChange(previousHomeMode,nextHomeMode);
    const requestedLyricsLayout = settings.lyricsLayout;
    const renderedLyricsLayout = typeof resolveLyricsLayout === "function"
      ? resolveLyricsLayout(requestedLyricsLayout)
      : requestedLyricsLayout;
    const layoutChanged = appliedLyricsLayout !== null && appliedLyricsLayout !== renderedLyricsLayout;
    if (layoutChanged) {
      if (typeof captureLyricTransitionFrame === "function") captureLyricTransitionFrame();
      document.body.classList.remove("lyrics-layout-entering", "director-section-changing", "director-accent");
      document.body.classList.add("lyrics-layout-switching");
    }
    document.body.dataset.requestedLayout = requestedLyricsLayout;
    document.body.dataset.layout = renderedLyricsLayout;
    document.body.dataset.glowStyle = settings.glowStyle || "steady";
    appliedLyricsLayout = renderedLyricsLayout;
    root.style.setProperty("--lyric-size", settings.lyricsSize + "px");
    root.style.setProperty("--lyric-box-control", String(settings.lyricsSize));
    if (typeof refreshLyricBoxSizing === "function") refreshLyricBoxSizing();
    applyFeel();
    if (layoutChanged) {
      rebuildLyricsLayout();
      const transition = ++lyricsLayoutTransition;
      requestAnimationFrame(() => {
        if (transition !== lyricsLayoutTransition) return;
        document.body.classList.remove("lyrics-layout-switching");
        document.body.classList.add("lyrics-layout-entering");
        if (typeof clearLyricTransitionFrame === "function") clearLyricTransitionFrame(420);
        setTimeout(() => {
          if (transition === lyricsLayoutTransition) document.body.classList.remove("lyrics-layout-entering");
        }, 480);
      });
    }
    activeIdx = -2;                   // re-measure and re-centre the current line after a layout change

    $("lines").style.display = settings.showLyrics ? "" : "none";
    if (!settings.showLyrics) {
      clearLyrics();
      setNotice("Lyrics are off. Turn them on in settings.");
    } else if (!lyricsWereOn) {
      trackId = null;                 // forces a fresh lyrics lookup on the next poll
      setNotice("");
    }
    lyricsWereOn = settings.showLyrics;

    const backdrop = $("backdrop");
    const backdropStyle = settings.backdropStyle || "blur";
    document.body.dataset.backdropStyle = settings.backdrop ? backdropStyle : "off";
    backdrop.style.display = settings.backdrop ? "" : "none";
    root.style.setProperty("--bdop", backdropStyle === "black" ? "1" : String((settings.backdropOpacity == null ? 60 : settings.backdropOpacity) / 100));
    root.style.setProperty("--live-bd", String((settings.backdropLive == null ? 70 : settings.backdropLive) / 100));
    root.style.setProperty("--water-ripple", String((settings.waterRipple == null ? 60 : settings.waterRipple) / 100));
    root.style.setProperty("--water-linger", String((settings.waterLinger == null ? 55 : settings.waterLinger) / 100));
    root.style.setProperty("--water-rain", settings.waterRain === false ? "0" : "1");
    window.Scenery?.applySettings();
    window.AfterglowMoments?.updateLateNight();
    root.style.setProperty("--vis-album", settings.visualiserColours === "album" ? "1" : "0");
    root.style.setProperty("--glitch-amount", String((settings.glitchAmount == null ? 60 : settings.glitchAmount) / 100));
    root.style.setProperty("--water-touch", settings.waterTouch === false ? "0" : "1");
    root.style.setProperty("--bg-dance", String((settings.backdropDance == null ? 60 : settings.backdropDance) / 100));
    const wantedBackdropKey = settings.backdropStyle + ":" + (settings.backdropTourFocus || "smart") + ":" + (settings.lyricsCustomBackground || "");
    if (settings.backdrop && backdropStyle === "black" && (!backdrop.children.length || backdropKey !== wantedBackdropKey)) setBackdrop("", lastBackdropTrackUri);
    else if (settings.backdrop && backdropStyle === "custom" && (!backdrop.children.length || backdropKey !== wantedBackdropKey)) setBackdrop(settings.lyricsCustomBackground || lastArtwork || "", lastBackdropTrackUri);
    else if (settings.backdrop && lastArtwork && (!backdrop.children.length || backdropKey !== wantedBackdropKey)) setBackdrop(lastArtwork, lastBackdropTrackUri);
    else if (settings.backdrop && !lastArtwork && backdropKey !== wantedBackdropKey) {
      backdrop.replaceChildren();
      backdropKey = wantedBackdropKey;
      backdropRequest++;
    }
    const backdropZoomChanged = appliedBackdropZoom !== null && appliedBackdropZoom !== settings.backdropTourZoom;
    appliedBackdropZoom = settings.backdropTourZoom;
    if (backdropZoomChanged && settings.backdropStyle === "album" && typeof refreshAlbumTours === "function") refreshAlbumTours();

    if (typeof onVisualAutomationSettingsApplied === "function") onVisualAutomationSettingsApplied();
    if (typeof onEntitySettingsApplied === "function") onEntitySettingsApplied();
    if (typeof onPreviewSettingsApplied === "function") onPreviewSettingsApplied();

    if (settings.beat && !beatOn && !beatStarting) startBeat();
    if (!settings.beat && beatOn) stopBeat("Off");
    if (!settings.beat && !beatOn) setBeatStatus("");
  }

  const openSettings = () => { closeAccountPanel(); $("settings").classList.add("open"); requestAnimationFrame(markActiveSettingsSection); };
  const closeSettings = () => $("settings").classList.remove("open");
  $("gear").addEventListener("click", () => $("settings").classList.contains("open") ? closeSettings() : openSettings());
  $("closeSettings").addEventListener("click", closeSettings);
  $("minBtn").addEventListener("click", () => window.tracker.minimize());
  $("closeBtn").addEventListener("click", () => window.tracker.quit());


