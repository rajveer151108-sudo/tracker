// =====================================================================
  // Lyrics (line list + estimated word timing)
  // =====================================================================
  let trackId = null;
  let lyricsGeneration = 0;
  let pollInFlight = false;
  let sourceLines = [];      // canonical lyric lines, kept independent of the visual layout
  let lines = [];            // currently rendered rows (lines or individual words)
  let timingInfo = "";
  let lineEls = [];
  let activeIdx = -2;
  let prevActive = -1;
  let posSec = 0, syncAt = performance.now(), playing = false, durSec = 0, seeking = false;
  let playbackAwake = false;
  let offset = 0;            // user lyric shift, seconds

  function setLyricOffset(next = 0) {
    offset = Math.max(-5, Math.min(5, Math.round((Number(next) || 0) * 100) / 100));
    const label = $("offs");
    if (label) label.textContent = offset === 0 ? "" : "(" + (offset > 0 ? "+" : "") + offset.toFixed(2) + "s)";
    activeIdx = -2;
    return offset;
  }

  function parseLrc(text) {
    const out = [];
    let speakerHint = "";
    for (const raw of text.split("\n")) {
      const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
      if (!stamps.length) continue;
      let lyric = raw.replace(/\[\d+:\d+(?:\.\d+)?\]/g, "").trim();
      const tag = lyric.match(/^\[([^\]]+)]\s*/);
      if (tag) { speakerHint = tag[1].trim(); lyric = lyric.slice(tag[0].length).trim(); }
      if (!lyric) continue;
      for (const m of stamps) out.push({ t: Number(m[1]) * 60 + Number(m[2]), text: lyric, speakerHint });
    }
    return out.sort((a, b) => a.t - b.t);
  }

  // ---- genre feel: each genre gets its own speeds and highlight style ----
  const FEELS = {
    rap:        { tour: 16, spin: 5,  lines: 350,  highlight: null,    beat: 1.25 },   // fast and punchy
    rnb:        { tour: 38, spin: 16, lines: 1000, highlight: "whole", beat: 0.8 },    // slow and dreamy, lines light up whole
    pop:        { tour: 24, spin: 8,  lines: 500,  highlight: null,    beat: 1.0 },
    rock:       { tour: 20, spin: 6,  lines: 420,  highlight: null,    beat: 1.2 },
    electronic: { tour: 14, spin: 4,  lines: 380,  highlight: null,    beat: 1.3 },
    jazz:       { tour: 42, spin: 20, lines: 900,  highlight: "whole", beat: 0.65 },
  };
  const DEFAULT_FEEL = { tour: 26, spin: 9, lines: 550, highlight: null, beat: 1.0 };
  const GENRE_DANCES = { rap: "punch", rnb: "float", jazz: "sway", rock: "shake", electronic: "snap", pop: "bounce" };
  let feel = DEFAULT_FEEL;
  function applyFeel() {
    const bucket = document.body.dataset.genre || "";
    feel = settings.genreFeel ? (FEELS[bucket] || DEFAULT_FEEL) : DEFAULT_FEEL;
    root.style.setProperty("--tour", feel.tour + "s");
    if (typeof setAlbumTourDuration === "function") setAlbumTourDuration(feel.tour);
    root.style.setProperty("--lines-ms", feel.lines + "ms");
    document.body.dataset.hl = hasRealWordTiming()
      ? ((settings.genreFeel && feel.highlight) || settings.lyricsHighlight || "word")
      : "whole";
    document.body.dataset.dance = settings.lyricsDanceStyle === "auto"
      ? (GENRE_DANCES[bucket] || "subtle")
      : (settings.lyricsDanceStyle || "subtle");
    window.tracker.sendGlow({ speed: feel.spin });
  }

  let lastInfo = null;
  async function runLyricsDiag() {
    const out = $("diagOut");
    out.style.display = "block";
    out.textContent = "Checking\u2026";
    out.textContent = lastInfo ? await window.tracker.lyricsDiag(lastInfo) : "Play a song first, then run the check.";
    out.scrollTop = 0;
  }

  // rough syllable count, so words that take longer to sing get more of the line's time
  function syllables(word) {
    const w = word.toLowerCase().replace(/[^a-z\u00c0-\u024f]/g, "");
    if (!w) return 1;
    const groups = w.replace(/e$/, "").match(/[aeiouy\u00e0-\u00f6\u00f8-\u00ff]+/g);
    return Math.max(1, groups ? groups.length : 1);
  }

  function wordWeight(word) {
    return syllables(word) * 2 + word.replace(/[^\p{L}\p{N}]/gu, "").length * 0.15 + 0.5;
  }

  function estimatedWords(line, nextStart) {
    const textWords = (line.text || "").split(/\s+/).filter(Boolean);
    if (!textWords.length) return [];
    const start = Number(line.t) || 0;
    const end = Math.max(start + 0.12, Number(line.end) || Number(nextStart) || start + 4);
    const weights = textWords.map(wordWeight);
    const total = weights.reduce((sum, weight) => sum + weight, 0) || 1;
    let elapsed = 0;
    return textWords.map((text, index) => {
      const t = start + (elapsed / total) * (end - start);
      elapsed += weights[index];
      return { text, t, end: start + (elapsed / total) * (end - start), estimated: true };
    });
  }

  function timedWords(line, nextStart) {
    if (!Array.isArray(line.words) || !line.words.length) return estimatedWords(line, nextStart);
    const lineEnd = Math.max(Number(line.t) + 0.12, Number(line.end) || Number(nextStart) || Number(line.t) + 4);
    return line.words.flatMap((word, index) => {
      const text = String(word.text || "").trim();
      const t = Number(word.t);
      if (!text || !Number.isFinite(t)) return [];
      const nextWordStart = Number(line.words[index + 1]?.t);
      const rawEnd = Number(word.end);
      const end = Number.isFinite(rawEnd) && rawEnd > t
        ? rawEnd
        : Number.isFinite(nextWordStart) && nextWordStart > t ? nextWordStart : lineEnd;
      return [{ text, t, end: Math.max(t + 0.06, end) }];
    });
  }

  function wordStreamRows(input) {
    const rows = input.flatMap((line, index) => {
      const words = timedWords(line, input[index + 1]?.t);
      return words.map((word) => ({
        t: word.t,
        end: word.end,
        text: word.text,
        words: [word],
        wordStream: true,
      }));
    }).sort((a, b) => a.t - b.t);
    return window.LyricEffects.decorateRows(rows);
  }

  const WORD_LAYOUTS = new Set(["wordstream", "wordstack", "kinetic", "morphstack", "prism", "buildstack", "constellation", "ribbon"]);
  const CREATIVE_LAYOUTS = new Set(["kinetic", "morphstack", "prism", "buildstack", "constellation", "ribbon", "captioncards", "poster"]);
  const LINE_LAYOUT_FALLBACKS = Object.freeze({
    wordstream: "scroll",
    wordstack: "stack",
    kinetic: "captioncards",
    morphstack: "scroll",
    prism: "captioncards",
    buildstack: "stack",
    constellation: "stack",
    ribbon: "scroll",
  });
  const LAYOUT_LABELS = {
    wordstream: "Word stream", wordstack: "Word stack", stack: "Lyric stack",
    kinetic: "Kinetic stack", morphstack: "Morph stack", prism: "Prism roll", buildstack: "Phrase builder",
    constellation: "Constellation", ribbon: "Ribbon trail", captioncards: "Caption cards",
    poster: "Poster cutout",
  };
  function hasRealWordTiming(input = sourceLines) {
    const lyricLines = (Array.isArray(input) ? input : []).filter((line) => String(line?.text || "").trim());
    if (!lyricLines.length) return false;
    const preciselyTimed = lyricLines.filter((line) => {
      const words = Array.isArray(line?.words) ? line.words : [];
      return words.some((word) => String(word?.text || "").trim() && Number.isFinite(Number(word?.t)) && !word?.estimated);
    });
    return preciselyTimed.length >= Math.max(1, Math.ceil(lyricLines.length * .35));
  }
  function resolveLyricsLayout(layout = settings.lyricsLayout, input = sourceLines) {
    return WORD_LAYOUTS.has(layout) && !hasRealWordTiming(input)
      ? (LINE_LAYOUT_FALLBACKS[layout] || "scroll")
      : layout;
  }
  function currentLyricsLayout() { return document.body.dataset.layout || resolveLyricsLayout(); }
  function isWordLayout(layout = currentLyricsLayout()) { return WORD_LAYOUTS.has(layout); }
  function isCreativeLayout(layout = currentLyricsLayout()) { return CREATIVE_LAYOUTS.has(layout); }

  function updateTimingInfo() {
    $("estimate").textContent = timingInfo
      ? timingInfo + (LAYOUT_LABELS[currentLyricsLayout()] ? " \u00b7 " + LAYOUT_LABELS[currentLyricsLayout()] : "")
      : "";
  }

  let lyricTransitionFrameTimer = 0;
  function captureLyricTransitionFrame() {
    const layer = $("lyricTransitionLayer");
    const stage = $("stage");
    if (!layer || !stage || document.body.dataset.view !== "lyrics" || !lineEls.length) return false;
    const stageRect = stage.getBoundingClientRect();
    const visible = lineEls.flatMap((el) => {
      const style = getComputedStyle(el);
      const opacity = Number(style.opacity);
      const rect = el.getBoundingClientRect();
      if (!(opacity > .025) || rect.width < 1 || rect.height < 1
        || rect.bottom <= stageRect.top || rect.top >= stageRect.bottom
        || rect.right <= stageRect.left || rect.left >= stageRect.right) return [];
      const current = el.classList.contains("active") || el.dataset.slot === "0" || el.dataset.side === "current";
      const centerDistance = Math.abs((rect.top + rect.bottom) / 2 - (stageRect.top + stageRect.bottom) / 2);
      return [{ el, style, rect, opacity, current, centerDistance }];
    }).sort((a, b) => Number(b.current) - Number(a.current) || b.opacity - a.opacity || a.centerDistance - b.centerDistance);
    const chosen = visible[0];
    if (!chosen) return false;
    const { el, style, rect, opacity } = chosen;
    const stageWidth = stageRect.width;
    const stageHeight = stageRect.height;
    const snapshotWidth = Math.min(Math.max(220, rect.width), stageWidth * .84);
    const snapshotHeight = Math.min(Math.max(72, rect.height), stageHeight * .28);
    const snapshotLeft = Math.max(stageWidth * .08, Math.min(stageWidth * .92 - snapshotWidth, rect.left - stageRect.left + (rect.width - snapshotWidth) / 2));
    const snapshotTop = Math.max(stageHeight * .14, Math.min(stageHeight * .86 - snapshotHeight, rect.top - stageRect.top + (rect.height - snapshotHeight) / 2));
    const snapshotFontSize = Math.min(Number.parseFloat(style.fontSize) || 64, 96, stageHeight * .13);
    const snapshot = document.createElement("div");
    snapshot.className = "lyric-transition-line";
    snapshot.textContent = el.textContent;
    const transparent = style.color === "rgba(0, 0, 0, 0)" || style.color === "transparent";
    Object.assign(snapshot.style, {
      left: `${snapshotLeft}px`,
      top: `${snapshotTop}px`,
      width: `${snapshotWidth}px`,
      height: `${snapshotHeight}px`,
      opacity: String(Math.min(1, opacity)),
      color: transparent ? "rgba(255,255,255,.96)" : style.color,
      fontFamily: style.fontFamily,
      fontSize: `${snapshotFontSize}px`,
      fontStyle: style.fontStyle,
      fontWeight: style.fontWeight,
      letterSpacing: style.letterSpacing,
      lineHeight: "1.08",
      textAlign: style.textAlign,
      textShadow: style.textShadow,
      whiteSpace: "normal",
      overflowWrap: style.overflowWrap,
      overflow: "hidden",
      display: "flex",
      alignItems: "center",
      justifyContent: style.textAlign === "left" ? "flex-start" : style.textAlign === "right" ? "flex-end" : "center",
    });
    clearTimeout(lyricTransitionFrameTimer);
    layer.replaceChildren(snapshot);
    layer.classList.remove("active");
    void layer.offsetWidth;
    layer.classList.add("active");
    return true;
  }

  function clearLyricTransitionFrame(delay = 820) {
    const layer = $("lyricTransitionLayer");
    clearTimeout(lyricTransitionFrameTimer);
    lyricTransitionFrameTimer = setTimeout(() => {
      layer?.classList.remove("active");
      layer?.replaceChildren();
    }, delay);
  }

  // A layout rebuild replaces every lyric node at once. Prime the new nodes
  // synchronously so creative layouts never paint all rows in the same slot
  // while waiting for the next animation frame.
  function primeLyricsLayout() {
    const baseNow = posSec + (playing ? (performance.now() - syncAt) / 1000 : 0) + offset;
    const now = baseNow + (isWordLayout() ? .055 : .02);
    const idx = lines.length ? window.LyricTiming.activeLyricIndex(lines, now, 1.25, { holdGaps: true }) : -1;
    const layout = currentLyricsLayout();
    const stackLayout = layout === "stack" || layout === "wordstack";
    const stackLines = Math.max(2, Math.min(6, Number(settings.lyricsHistoryLines) || 4));
    const buildStack = layout === "buildstack";
    document.body.classList.toggle("lyrics-waiting", idx < 0);
    lineEls.forEach((el, index) => {
      el.classList.toggle("active", index === idx);
      el.classList.toggle("stack-hidden", stackLayout && idx >= 0 && (index > idx || index <= idx - stackLines));
      el.dataset.d = idx < 0 ? "4" : String(Math.min(Math.abs(index - idx), 4));
      el.dataset.side = idx < 0 ? "next" : index < idx ? "past" : index > idx ? "next" : "current";
      if (buildStack) {
        el._w.spans.forEach((span, wordIndex) => {
          const revealed = idx >= 0 && index < idx;
          span.classList.toggle("revealed", revealed);
          el._w.revealed[wordIndex] = revealed;
        });
      }
      if (el._w.emojiSpan) el._w.emojiSpan.classList.toggle("word-revealed", idx >= 0 && index < idx);
    });
    if (typeof updateCreativeLayout === "function") updateCreativeLayout(idx, true);
  }

  function rebuildLyricsLayout() {
    const layout = resolveLyricsLayout();
    document.body.dataset.requestedLayout = settings.lyricsLayout;
    document.body.dataset.layout = layout;
    if (typeof syncRenderedLyricsLayout === "function") syncRenderedLyricsLayout(layout);
    document.body.classList.toggle("line-timed-only", !hasRealWordTiming());
    lines = isWordLayout(layout)
      ? wordStreamRows(sourceLines)
      : window.LyricEffects.decorateLines(sourceLines);
    buildLines();
    primeLyricsLayout();
    updateTimingInfo();
  }

  function setLyrics(nextLines, info) {
    sourceLines = Array.isArray(nextLines) ? nextLines : [];
    timingInfo = info || "";
    applyFeel();
    rebuildLyricsLayout();
  }

  // What the floating lyrics window needs: the previous, current and next line, the current line's word timings,
  // and the playback clock so the window can keep time on its own between updates.
  function floatingLyricsSnapshot() {
    const src = sourceLines;
    const t = posSec + (playing ? (performance.now() - syncAt) / 1000 : 0) + offset;
    const idx = src.length ? window.LyricTiming.activeLyricIndex(src, t + .02, 1.25, { holdGaps: true }) : -1;
    const row = (i) => (i >= 0 && i < src.length ? src[i] : null);
    const cur = row(idx);
    const out = {
      track: trackId || "", idx, t, wall: Date.now(), playing,
      prev: row(idx - 1)?.text || "", next: (idx < 0 ? row(0) : row(idx + 1))?.text || "",
      cur: cur ? { text: cur.text, t: cur.t, end: cur.end, words: timedWords(cur, row(idx + 1)?.t) } : null,
      idle: src.length ? "" : (settings.showLyrics ? "No synced lyrics for this song" : "Lyrics are off"),
    };
    return out;
  }
  window.floatingLyricsSnapshot = floatingLyricsSnapshot;

  function clearLyrics() {
    document.body.classList.remove("lyrics-waiting");
    setLyrics([], "");
  }

  // Each line becomes a row of word spans. Words get a share of the line's time
  // based on how long they are (we don't have real per-word timing from LRCLIB).
  function buildLines() {
    const box = $("lines");
    box.innerHTML = "";
    prevActive = -1;
    lineEls = lines.map((l) => {
      const div = document.createElement("div");
      div.className = "line";
      div.dataset.lyric = l.text || "";
      const expression = window.LyricEffects.expressionForText(l.text);
      div.style.setProperty("--line-emotion", expression.toFixed(3));
      div.dataset.expression = expression.toFixed(3);
      if (l.wordStream && l.tone) {
        div.classList.add("keyword");
        div.dataset.tone = l.tone;
      }
      const timedWords = window.LyricEffects.visibleTimedWords(l.words);
      const timed = timedWords.length > 0;
      const words = timed ? timedWords.map((w) => w.text) : (l.text || "\u266A").split(/\s+/).filter(Boolean);
      div.dataset.wordCount = String(words.length);
      div.dataset.wordDensity = words.length >= 8 ? "dense" : words.length >= 5 ? "medium" : "open";
      let emojiSpan = null;
      const requestedEmojiIndex = l.lineEmoji ? l.emojiWordIndex : (l.emoji ? 0 : -1);
      const exactEmojiIndex = timed ? timedWords.findIndex((word) => word.sourceIndex === requestedEmojiIndex) : requestedEmojiIndex;
      const emojiWordIndex = requestedEmojiIndex < 0 ? -1 : Math.max(0, Math.min(words.length - 1, exactEmojiIndex < 0 ? requestedEmojiIndex : exactEmojiIndex));
      const spans = words.map((w, i) => {
        const s = document.createElement("span");
        s.className = "w";
        s.style.setProperty("--word-tilt", ((i % 2 ? 1 : -1) * (1 + (i % 3))).toFixed(1) + "deg");
        s.style.setProperty("--poster-order", String(i));
        s.style.setProperty("--poster-drift", String((i % 2 ? 1 : -1) * (2 + i % 4)));
        s.textContent = w;
        div.appendChild(s);
        if (l.lineEmoji && l.emoji && i === emojiWordIndex) {
          const emoji = document.createElement("span");
          emoji.className = "lyric-emoji line-emoji word-synced";
          emoji.textContent = l.emoji;
          emoji.setAttribute("aria-hidden", "true");
          div.appendChild(emoji);
          emojiSpan = emoji;
        }
        if (i < words.length - 1) div.appendChild(document.createTextNode(" "));
        return s;
      });
      if (l.emoji && !l.lineEmoji) {
        const emoji = document.createElement("span");
        emoji.className = "lyric-emoji word-synced";
        emoji.textContent = l.emoji;
        emoji.setAttribute("aria-hidden", "true");
        div.appendChild(document.createTextNode(" "));
        div.appendChild(emoji);
        emojiSpan = emoji;
      }
      const W = { spans, cache: spans.map(() => -1), cur: -1, timed, revealed: spans.map(() => false), emojiSpan, emojiWordIndex };
      if (timed) {
        W.wt = timedWords.map((w) => w.t);
        W.we = timedWords.map((w) => w.end);
      } else {
        const weights = words.map(wordWeight);
        const total = weights.reduce((a, b) => a + b, 0);
        let acc = 0;
        W.starts = []; W.ends = [];
        weights.forEach((wt) => { W.starts.push(acc / total); acc += wt; W.ends.push(acc / total); });
      }
      div._w = W;
      box.appendChild(div);
      return div;
    });
    activeIdx = -2;
    refreshLyricBoxSizing();
  }

  const BOX_FIT_LAYOUTS = new Set(["flash", "wordstream", "wordstack", "kinetic", "morphstack", "prism", "buildstack", "ribbon"]);
  function refreshLyricBoxSizing() {
    if (!window.LyricBox) return;
    const stage = $("stage");
    if (!stage?.clientWidth || !stage?.clientHeight) return;
    const immersiveNow = document.body.classList.contains("immersive");
    const metrics = window.LyricBox.lyricBoxMetrics(
      settings.lyricsSize,
      stage.clientWidth,
      stage.clientHeight,
      immersiveNow,
    );
    root.style.setProperty("--lyric-box-width", metrics.width.toFixed(1) + "px");
    root.style.setProperty("--lyric-box-height", metrics.height.toFixed(1) + "px");
    const layout = currentLyricsLayout();
    const compositionCap = window.LyricBox.compositionFontCap(
      layout,
      stage.clientWidth,
      stage.clientHeight,
      { historyLines: settings.lyricsHistoryLines, immersive: immersiveNow },
    );
    if (Number.isFinite(compositionCap)) {
      root.style.setProperty("--lyric-composition-cap", compositionCap.toFixed(1) + "px");
    } else {
      root.style.removeProperty("--lyric-composition-cap");
    }
    const boxLayout = settings.lyricsFit && BOX_FIT_LAYOUTS.has(layout);
    lineEls.forEach((el) => {
      if (!boxLayout) return el.style.removeProperty("--lyric-box-font");
      // Flash line: measure how big this line can be while staying on ONE
      // row of the flash stage. CSS keeps the normal size for short lines and
      // only shrinks long ones (down to 62%), so lines stop jumping between
      // one, two and three rows (which moved the text up and down).
      const fitMetrics = layout === "flash"
        ? { width: Math.min(window.innerWidth * .84, 1180), height: 100000 }
        : layout === "prism"
          ? { ...metrics, width: metrics.width * .74 }
          : metrics;
      const fontSize = window.LyricBox.fitTextToLyricBox(el.dataset.lyric || el.textContent, fitMetrics, {
        max: Math.min(immersiveNow ? 460 : 420, compositionCap),
        lineHeight: layout === "wordstream" ? 1.12 : .96,
      });
      el.style.setProperty("--lyric-box-font", fontSize.toFixed(1) + "px");
    });
  }

  // ---- songs with no synced lyrics: spread the plain lines over the song ----
  function plainToLines(plain, dur) {
    const items = [];
    let speakerHint = "";
    for (const raw of plain.split("\n")) {
      let line = raw.trim();
      if (!line) { if (items.length) items[items.length - 1].weight += 1.5; continue; }   // blank line = a pause
      const tag = line.match(/^\[([^\]]+)]\s*/);
      if (tag) { speakerHint = tag[1].trim(); line = line.slice(tag[0].length).trim(); }
      if (!line) continue;
      items.push({ text: line, speakerHint, weight: Math.max(2, line.split(/\s+/).length) + 1 });
    }
    const start = Math.min(12, dur * 0.06);
    const end = Math.max(start + 10, dur - Math.min(10, dur * 0.05));
    const total = items.reduce((a, b) => a + b.weight, 0) || 1;
    let acc = 0;
    return items.map((it) => { const t = start + (acc / total) * (end - start); acc += it.weight; return { t, text: it.text, speakerHint: it.speakerHint }; });
  }

  function setPop(W, idx) {
    const old = W.cur;
    if (old >= 0) {
      W.spans[old].classList.remove("cur");
      if (W.spans[old - 1]) W.spans[old - 1].classList.remove("nearL");
      if (W.spans[old + 1]) W.spans[old + 1].classList.remove("nearR");
    }
    if (idx >= 0) {
      W.spans[idx].classList.add("cur");
      if (W.spans[idx - 1]) W.spans[idx - 1].classList.add("nearL");
      if (W.spans[idx + 1]) W.spans[idx + 1].classList.add("nearR");
    }
    W.cur = idx;
  }

  function setNotice(msg) { $("notice").textContent = msg || ""; }

  function currentTrackKey(np) {
    return [np.id, np.title, np.artist, np.album, Math.round(Number(np.durationMs) || 0)]
      .map((value) => String(value || "").normalize("NFKC").trim().toLowerCase())
      .join("|");
  }

  // Keep both cover colours available so a verified production switch can
  // invert the song's lighting without re-reading the artwork or overwriting
  // the user's saved colour controls.
  let glowPalette = ["29, 185, 84", "122, 92, 255"];
  let directorGlowPaletteFlipped = false;
  function publishGlowPalette() {
    const primary = glowPalette[directorGlowPaletteFlipped ? 1 : 0];
    const secondary = glowPalette[directorGlowPaletteFlipped ? 0 : 1];
    root.style.setProperty("--glow", primary);
    root.style.setProperty("--glow2", secondary);
    window.tracker.sendGlow({ color: primary, color2: secondary });
  }
  function applyGlow(rgb, rgb2) {
    glowPalette = [rgb, rgb2 || rgb];
    publishGlowPalette();
  }
  window.toggleDirectorGlowPalette = () => {
    directorGlowPaletteFlipped = !directorGlowPaletteFlipped;
    publishGlowPalette();
    document.body.classList.remove("director-colour-flip");
    void document.body.offsetWidth;
    document.body.classList.add("director-colour-flip");
    setTimeout(() => document.body.classList.remove("director-colour-flip"), 900);
  };
  window.resetDirectorGlowPalette = () => {
    if (!directorGlowPaletteFlipped) return;
    directorGlowPaletteFlipped = false;
    publishGlowPalette();
  };
  let lastActive = null;
  function sendActive(a) {
    if (a !== lastActive) { lastActive = a; window.tracker.sendGlow({ active: a }); }
  }

  // glow colour from the cover art (falls back to green if the image can't be read)
  function setGlowFromCover() {
    try {
      const img = $("cover");
      const S = 32;
      const c = document.createElement("canvas");
      c.width = c.height = S;
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0, S, S);
      const d = g.getImageData(0, 0, S, S).data;

      // group the pixels by hue (12 slices of the colour wheel) and weight vivid, bright ones more
      const bins = Array.from({ length: 12 }, (_, i) => ({ i, w: 0, r: 0, g: 0, b: 0 }));
      let tr = 0, tg = 0, tb = 0, tw = 0;
      for (let i = 0; i < d.length; i += 4) {
        const R = d[i], G = d[i + 1], B = d[i + 2];
        const mx = Math.max(R, G, B), mn = Math.min(R, G, B), delta = mx - mn;
        const sat = mx === 0 ? 0 : delta / mx;
        const wt = 0.1 + sat * sat * mx / 255;
        tr += R * wt; tg += G * wt; tb += B * wt; tw += wt;
        if (mx < 40 || sat < 0.2) continue;                      // skip near-black and grey pixels
        let hue;
        if (mx === R) hue = ((G - B) / delta) % 6; else if (mx === G) hue = (B - R) / delta + 2; else hue = (R - G) / delta + 4;
        hue *= 60; if (hue < 0) hue += 360;
        const bin = bins[Math.floor(hue / 30) % 12];
        const bw = sat * sat * mx / 255;
        bin.w += bw; bin.r += R * bw; bin.g += G * bw; bin.b += B * bw;
      }
      const bright = (r, gg, b) => {                              // lift the colour so the glow is visible
        const m = Math.max(r, gg, b) || 1, k = 235 / m;
        return [r, gg, b].map((v) => Math.min(255, Math.round(v * k)));
      };
      const sorted = bins.filter((b) => b.w > 0).sort((a, b) => b.w - a.w);
      if (!sorted.length) {                                       // black-and-white cover: use the overall tone
        const a = bright(tr / tw, tg / tw, tb / tw);
        const soft = a.map((v) => Math.round(v * 0.6 + 255 * 0.4));
        applyGlow(a.join(", "), soft.join(", "));
        return;
      }
      const A = sorted[0];
      const dist = (x, y) => { const d1 = Math.abs(x.i - y.i); return Math.min(d1, 12 - d1); };
      const Bbin = sorted.find((b) => b !== A && dist(A, b) >= 2 && b.w >= A.w * 0.15);
      const a = bright(A.r / A.w, A.g / A.w, A.b / A.w);
      const b2 = Bbin ? bright(Bbin.r / Bbin.w, Bbin.g / Bbin.w, Bbin.b / Bbin.w)
                      : a.map((v) => Math.round(v * 0.65 + 255 * 0.35));   // no second colour: use a lighter tint of the first
      applyGlow(a.join(", "), b2.join(", "));
    } catch (e) {
      applyGlow("29, 185, 84", "122, 92, 255");
    }
  }
  $("cover").addEventListener("load", setGlowFromCover);

  async function loadTrack(np) {
    const gid = currentTrackKey(np);
    const generation = ++lyricsGeneration;
    trackId = gid;
    window.resetDirectorGlowPalette();
    setLyricOffset(0);
    lastInfo = { id: np.id, title: np.title, artist: np.artist, album: np.album, durationSec: np.durationMs / 1000 };
    clearLyrics();
    document.body.dataset.genre = ""; $("genre").textContent = ""; currentGenreLabel = "";
    applyFeel();
    window.tracker.genre({ id: np.id, title: np.title, artist: np.artist, album: np.album }).then((g) => {
      if (trackId !== gid || generation !== lyricsGeneration || !g) return;
      document.body.dataset.genre = g.bucket || "other";      // CSS can key off body[data-genre="rap"] etc.
      applyFeel();
      currentGenreLabel = g.raw || "";
      if (document.body.dataset.view !== "vault") $("genre").textContent = currentGenreLabel;
      if (typeof updateVisualTrackContext === "function") updateVisualTrackContext(np, { genre: g.bucket || "other" });
    }).catch(() => {});
    if (!settings.showLyrics) { setNotice("Lyrics are off. Turn them on in settings."); return; }
    setNotice("Looking for lyrics\u2026");
    const res = await window.tracker.lyrics(lastInfo);
    if (trackId !== gid || generation !== lyricsGeneration || !settings.showLyrics) return;
    if (res && Array.isArray(res.words) && res.words.length) {
      setLyrics(res.words.map((l) => ({
        t: l.t, end: l.end, text: l.text, words: l.words, backgroundWords: l.backgroundWords,
        speakerHint: l.speakerHint || l.speaker || l.role || l.label || "",
      })),
        "Real word timing \u00b7 " + (res.source || "Timed source"));
      if (typeof updateVisualTrackContext === "function") {
        updateVisualTrackContext(np, { wordGap: window.VisualScenes.averageWordGap(res.words) });
      }
      setNotice("");
    } else if (res && res.synced) {
      const parsed = parseLrc(res.synced);
      setLyrics(parsed, "Line timing" + (res.source ? " \u00b7 " + res.source : ""));
      setNotice(parsed.length ? "" : "No synced lyrics for this song.");
    } else if (res && res.plain && settings.lyricsEstimate) {
      const estimated = plainToLines(res.plain, np.durationMs / 1000);
      setLyrics(estimated, estimated.length ? "Estimated timing" : "");
      setNotice(estimated.length ? "" : "No synced lyrics found for this song.");
    } else if (res && res.error) {
      setNotice("Could not reach the lyrics service: " + res.error);
    } else {
      setNotice("No synced lyrics found for this song.");
    }
  }

  let currentGenreLabel = "";
  let headerSwapTimer = 0;
  function animateHeaderSwap() {
    const header = document.querySelector("header");
    if (!header) return;
    header.classList.remove("track-swap");
    void header.offsetWidth;
    header.classList.add("track-swap");
    clearTimeout(headerSwapTimer);
    headerSwapTimer = setTimeout(() => header.classList.remove("track-swap"), 700);
  }

  async function poll() {
    if (pollInFlight) return;
    pollInFlight = true;
    try {
      const observationStartedAt = performance.now();
      // Never let one wedged AppleScript/IPC read freeze every later poll.
      // Keeping the last good frame is less disruptive than clearing the UI.
      const np = await readSpotifySnapshot(2200);
      if (!np) return;
      if (np.state === "playing" || np.state === "paused") {
        const nextTrackId = currentTrackKey(np);
        const trackChanged = nextTrackId !== trackId;
        window.tracker.observeForTracker(np);
        $("title").textContent = np.title;
        $("artist").textContent = np.artist;
        $("album").textContent = np.album;
        // Vault borrows the header's tag line; give it back once Vault closes.
        if (document.body.dataset.view !== "vault" && $("genre").textContent !== currentGenreLabel) $("genre").textContent = currentGenreLabel;
        if (trackChanged && trackId) animateHeaderSwap();
        if (np.artwork && $("cover").getAttribute("src") !== np.artwork) {
          $("cover").src = np.artwork;
          $("cover").style.visibility = "visible";
          lastArtwork = np.artwork;
        }
        if (settings.backdrop && np.artwork && (trackChanged || !$("backdrop").children.length)) setBackdrop(np.artwork, np.uri || np.id);
        durSec = np.durationMs / 1000;
        const observedAt = performance.now();
        if (!seeking) {
          const clock = window.PlaybackClock.reconcilePlaybackClock({
            localPosition: posSec,
            localAtMs: syncAt,
            localPlaying: playing,
            observedPosition: np.positionSec,
            observedAtMs: observedAt,
            observationStartedAtMs: observationStartedAt,
            nextPlaying: np.state === "playing",
            force: trackChanged,
          });
          posSec = clock.position;
          syncAt = clock.atMs;
        }
        playing = np.state === "playing";
        const shouldStayAwake = playing || (typeof isVaultPlaying === "function" && isVaultPlaying());
        if (playbackAwake !== shouldStayAwake) {
          playbackAwake = shouldStayAwake;
          window.tracker.setPlaybackActive(shouldStayAwake);
        }
        // Keep the chosen edge treatment visible at a calm idle while a track
        // is paused. Motion inputs naturally decay, then wake with playback.
        sendActive(true);
        $("dur").textContent = fmt(durSec);
        if (nextTrackId !== trackId) {
          if (typeof beginVisualTrack === "function") beginVisualTrack(np, nextTrackId, trackId);
          window.tracker.historyAdd({ uri: np.id, name: np.title, artist: np.artist, album: np.album, img: np.artwork });
          loadTrack(np);
        }
      } else {
        window.tracker.observeForTracker(null);
        playing = false;
        const shouldStayAwake = typeof isVaultPlaying === "function" && isVaultPlaying();
        if (playbackAwake !== shouldStayAwake) {
          playbackAwake = shouldStayAwake;
          window.tracker.setPlaybackActive(shouldStayAwake);
        }
        sendActive(false);
        if (trackId !== null) lyricsGeneration++;
        trackId = null; clearLyrics();
        if (typeof endVisualTrack === "function") endVisualTrack();
        document.body.dataset.genre = ""; $("genre").textContent = ""; currentGenreLabel = "";
        $("title").textContent = np.state === "closed" ? "Spotify is not open" : "Nothing playing";
        $("artist").textContent = ""; $("album").textContent = "";
        setNotice(np.state === "error" ? ("Could not read Spotify: " + (np.message || "")) : "Press play in Spotify.");
      }
      if (typeof updateHomeNowPlaying === "function") updateHomeNowPlaying(np);
      if (typeof updateTrackerNowPlaying === "function") updateTrackerNowPlaying(np);
      if (typeof updateVaultHeader === "function") updateVaultHeader();
      $("playpause").innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
    } finally {
      pollInFlight = false;
    }
  }


