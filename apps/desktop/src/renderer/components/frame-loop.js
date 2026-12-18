// =====================================================================
  // Per-frame loop
  // =====================================================================
  let lastFrameT = performance.now(), lastUiT = 0;
  let lastDirectorPerformanceT = 0;
  let edgeFramePhase = 0;
  const CONSTELLATION_SIZE = 16;
  const constellationLayouts = new Map();
  function constellationRandom(seed) {
    let state = (seed ^ 0x9e3779b9) >>> 0;
    return () => {
      state = Math.imul(state ^ state >>> 16, 0x21f0aaad);
      state = Math.imul(state ^ state >>> 15, 0x735a2d97);
      state ^= state >>> 15;
      return (state >>> 0) / 4294967296;
    };
  }
  function constellationLayout(groupStart, wordLengths = []) {
    const cacheKey = groupStart + ":" + wordLengths.join(",");
    if (constellationLayouts.has(cacheKey)) return constellationLayouts.get(cacheKey);
    const random = constellationRandom(groupStart + 31);
    const points = [];
    const boxes = [];
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const halfWidth = (index) => clamp(3.8 + (wordLengths[index] || 4) * .48, 5.2, 11.5);
    const fits = (x, y, index) => {
      const hw = halfWidth(index);
      return !boxes.some((box) => Math.abs(x - box.x) < hw + box.hw + 2.2 && Math.abs(y - box.y) < 9.2);
    };
    for (let index = 0; index < CONSTELLATION_SIZE; index++) {
      const previous = points[index - 1] || [48 + (random() - .5) * 8, 48 + (random() - .5) * 8];
      let chosen = null;
      // The reference grows from the last star. Try nearby positions first so
      // consecutive words stay readable without making the viewer hunt.
      for (let attempt = 0; attempt < 100 && !chosen; attempt++) {
        const angle = random() * Math.PI * 2;
        const radiusX = 10 + random() * 15;
        const radiusY = 8 + random() * 12;
        const x = clamp(previous[0] + Math.cos(angle) * radiusX, 18, 82);
        const y = clamp(previous[1] + Math.sin(angle) * radiusY, 19, 81);
        if (fits(x, y, index)) chosen = [x, y];
      }
      // Dense final words use a compact fallback grid, selected by distance
      // from the last word. Lines may cross; lyric boxes never do.
      if (!chosen) {
        const candidates = [];
        for (let y = 20; y <= 80; y += 10) for (let x = 19; x <= 81; x += 9) {
          if (fits(x, y, index)) candidates.push([x, y]);
        }
        candidates.sort((a, b) => Math.hypot(a[0] - previous[0], a[1] - previous[1]) - Math.hypot(b[0] - previous[0], b[1] - previous[1]));
        chosen = candidates[Math.min(candidates.length - 1, Math.floor(random() * Math.min(4, candidates.length)))] || [50, 50];
      }
      points.push(chosen);
      boxes.push({ x: chosen[0], y: chosen[1], hw: halfWidth(index) });
    }
    constellationLayouts.set(cacheKey, points);
    return points;
  }
  function paceFromGap(gap) {
    if (!Number.isFinite(gap) || gap <= 0) return 0;
    return Math.max(0, Math.min(1.5, (1 / gap - .7) / 3.8));
  }
  function addLyricRange(indices, center, radius) {
    if (!Number.isInteger(center) || center < 0) return;
    for (let index = Math.max(0, center - radius); index <= Math.min(lineEls.length - 1, center + radius); index++) indices.add(index);
  }
  function addConstellationGroup(indices, center) {
    if (!Number.isInteger(center) || center < 0) return;
    const start = Math.floor(center / CONSTELLATION_SIZE) * CONSTELLATION_SIZE;
    for (let index = start; index < Math.min(lineEls.length, start + CONSTELLATION_SIZE); index++) indices.add(index);
  }
  function lyricStateIndices(index, previous, layout) {
    const indices = new Set();
    const radius = layout === "stack" || layout === "wordstack" || layout === "buildstack" ? 7 : 5;
    addLyricRange(indices, previous, radius);
    addLyricRange(indices, index, radius);
    if (layout === "constellation") {
      addConstellationGroup(indices, previous);
      addConstellationGroup(indices, index);
    }
    return indices;
  }
  function starPath(cx, cy, outer, inner = outer * .44, points = 5) {
    const vertices = [];
    for (let i = 0; i < points * 2; i++) {
      const angle = -Math.PI / 2 + i * Math.PI / points;
      const radius = i % 2 ? inner : outer;
      vertices.push((cx + Math.cos(angle) * radius).toFixed(2) + "," + (cy + Math.sin(angle) * radius).toFixed(2));
    }
    return "M" + vertices.join(" L") + " Z";
  }
  // Four-point star with softly curved sides and slightly rounded tips.
  function star4Path(cx, cy, outer) {
    const R = outer, pull = R * .09, half = R * .026, waist = R * .02;
    const at = (angle, radius, side = 0) => {
      const ux = Math.cos(angle), uy = Math.sin(angle);
      return [cx + ux * radius - uy * side, cy + uy * radius + ux * side];
    };
    const fmt = (point) => point[0].toFixed(2) + "," + point[1].toFixed(2);
    let d = "";
    for (let k = 0; k < 4; k++) {
      const a = -Math.PI / 2 + k * Math.PI / 2;
      const next = a + Math.PI / 2;
      const before = at(a, R - pull, -half), tip = at(a, R), after = at(a, R - pull, half);
      d += (k === 0 ? "M" : "L") + fmt(before) + " Q" + fmt(tip) + " " + fmt(after);
      const nextBefore = at(next, R - pull, -half);
      const control = at(a + Math.PI / 4, waist);
      d += " Q" + fmt(control) + " " + fmt(nextBefore);
    }
    return d + " Z";
  }
  let constellationGeom = null, constellationLineKey = "";
  function updateConstellationLine(progress) {
    const active = $("constellationActive");
    if (!active) return;
    const g = constellationGeom;
    if (!g || g.length < 2) {
      if (constellationLineKey !== "off") { constellationLineKey = "off"; active.style.opacity = "0"; }
      return;
    }
    const a = g[g.length - 2], b = g[g.length - 1];
    const p = Math.max(0, Math.min(1, progress));
    const x = a[0] + (b[0] - a[0]) * p, y = a[1] + (b[1] - a[1]) * p;
    const key = g.length + ":" + Math.round(p * 600) + ":" + a[0] + ":" + b[0];
    if (key === constellationLineKey) return;
    constellationLineKey = key;
    active.setAttribute("x1", a[0].toFixed(1)); active.setAttribute("y1", a[1].toFixed(1));
    active.setAttribute("x2", x.toFixed(1)); active.setAttribute("y2", y.toFixed(1));
    active.style.opacity = p > 0 ? "1" : "0";
  }
  let creativeLayoutState = { layout: "", index: -1, rows: null };
  function updateCreativeLayout(idx, force = false) {
    const layout = document.body.dataset.layout || settings.lyricsLayout;
    const creative = isCreativeLayout(layout);
    if (creative) $("lines").style.transform = "none";
    const constellation = layout === "constellation" && idx >= 0;
    const groupStart = constellation ? Math.floor(idx / CONSTELLATION_SIZE) * CONSTELLATION_SIZE : -1;
    const constellationLengths = constellation
      ? lineEls.slice(groupStart, groupStart + CONSTELLATION_SIZE).map((el) => (el?.textContent || "").trim().length)
      : [];
    const template = constellation ? constellationLayout(groupStart, constellationLengths) : null;
    const fullPass = force || creativeLayoutState.rows !== lineEls || creativeLayoutState.layout !== layout;
    const affected = fullPass
      ? new Set(lineEls.map((_, index) => index))
      : lyricStateIndices(idx, creativeLayoutState.index, layout);
    for (const i of affected) {
      const el = lineEls[i];
      if (!el) continue;
      const relative = idx < 0 ? 99 : i - idx;
      el.dataset.slot = String(Math.max(-5, Math.min(5, relative)));
      if (constellation) {
        const constellationSlot = i - groupStart;
        const visible = constellationSlot >= 0 && constellationSlot < CONSTELLATION_SIZE && i <= idx;
        el.classList.toggle("creative-hidden", !visible);
        el.classList.toggle("constellation-current", i === idx);
        if (constellationSlot >= 0 && constellationSlot < CONSTELLATION_SIZE) {
          const point = template[constellationSlot];
          const lyricLength = (el.textContent || "").trim().length;
          el.style.setProperty("--node-x", point[0] + "%");
          el.style.setProperty("--node-y", point[1] + "%");
          el.style.setProperty("--node-font-scale", lyricLength > 52 ? ".29" : lyricLength > 36 ? ".33" : lyricLength > 24 ? ".38" : ".44");
        }
      } else {
        el.classList.remove("constellation-current");
        const visible = layout === "buildstack"
          ? relative <= 0 && relative >= -3
          : Math.abs(relative) <= (layout === "prism" ? 2 : layout === "ribbon" ? 1
            : layout === "morphstack" || layout === "kinetic" ? 1 : 0);
        el.classList.toggle("creative-hidden", creative && !visible);
      }
    }
    creativeLayoutState = { layout, index: idx, rows: lineEls };

    const path = $("constellationPath");
    const lit = $("constellationLit");
    const nodes = $("constellationNodes");
    if (!path || !nodes) return;
    if (layout !== "constellation" || idx < 0) {
      path.setAttribute("points", "");
      lit?.setAttribute("points", "");
      nodes.replaceChildren();
      constellationGeom = null;
      constellationLineKey = "";
      updateConstellationLine(0);
      return;
    }
    const visible = [];
    for (let i = groupStart; i <= idx && i < groupStart + CONSTELLATION_SIZE; i++) {
      if (!lineEls[i]) continue;
      visible.push({ current: i === idx, point: template[i - groupStart] });
    }
    const coordinates = visible.map(({ point }) => [point[0] * 10, point[1] * 6]);
    constellationGeom = coordinates;
    constellationLineKey = "";
    path.setAttribute("points", coordinates.map((c) => c.join(",")).join(" "));
    // Segments the song has already travelled stay lit; the segment into the
    // current word fills while that word is sung (see updateConstellationLine).
    lit?.setAttribute("points", coordinates.slice(0, -1).map((c) => c.join(",")).join(" "));
    nodes.replaceChildren(...visible.map(({ current, point }) => {
      const star = document.createElementNS("http://www.w3.org/2000/svg", "path");
      star.classList.add("constellation-star");
      star.setAttribute("d", star4Path(point[0] * 10, point[1] * 6, current ? 15 : 9.5));
      if (current) star.classList.add("current");
      return star;
    }));
  }

  function positionActiveLyrics(idx = activeIdx) {
    if (idx < 0 || !lineEls[idx]) return;
    const layout = document.body.dataset.layout || settings.lyricsLayout;
    const fixedFocusLayout = isCreativeLayout() || layout === "flash" || layout === "wordstream";
    if (fixedFocusLayout) {
      $("lines").style.transform = "none";
      return;
    }
    const focus = lineEls[idx];
    const stackLayout = layout === "stack" || layout === "wordstack";
    const stageH = $("stage").clientHeight;
    const focusY = stackLayout ? stageH * 0.7 : stageH / 2;
    $("lines").style.transform = "translateY(" + (focusY - (focus.offsetTop + focus.offsetHeight / 2)) + "px)";
  }

  function frame(tNow) {
    requestAnimationFrame(frame);
    // Presentation is always fluid while music is moving. Heavy audio analysis
    // is independently throttled in beat.js, so Balanced no longer makes Home,
    // lyric transitions, or fast verses look like a 30 FPS video.
    const activeFps = settings.performanceMode === "battery" ? 30 : 60;
    const idleFps = settings.performanceMode === "battery" ? 12 : 20;
    const fps = document.hidden ? 8 : playing ? activeFps : idleFps;
    if (tNow - lastFrameT < 1000 / fps - 1) return;
    const dt = Math.max(0.001, Math.min(0.1, (tNow - lastFrameT) / 1000));
    lastFrameT = tNow;
    beatStep(tNow, dt);
    if (document.body.dataset.view === "lyrics") {
      edgeFramePhase = (edgeFramePhase + dt * (.025 + lyricWordPace * .16 + motionEnergy * .045 + outLevel * .09 + dropFlash * .28)) % 1;
      root.style.setProperty("--edge-offset", (-1000 * edgeFramePhase).toFixed(1));
    }

    const now = posSec + (playing ? (performance.now() - syncAt) / 1000 : 0);
    const t = now + offset;
    // A word that starts its entrance exactly on the provider timestamp reads
    // late because the first animation frame is still transparent. Give lyric
    // presentation a tiny visual lead while keeping Director/audio analysis on
    // the unmodified transport clock.
    const lyricT = t + (isWordLayout() ? .055 : .02);
    if (tNow - lastDirectorPerformanceT >= 50 && (settings.directorMode || settings.songPresetsEnabled) && typeof updateVisualAutomationPerformance === "function") {
      lastDirectorPerformanceT = tNow;
      const directorLineIndex = sourceLines.length ? window.LyricTiming.activeLyricIndex(sourceLines, t) : -1;
      const lyricContext = window.VisualScenes.lyricDirectorContext(sourceLines, directorLineIndex, t, durSec);
      updateVisualAutomationPerformance({
        energy: motionEnergy,
        vocal: motionVocal,
        phrase: motionPhrase,
        build: motionBuild,
        duck: motionDuck,
        drop: dropFlash,
        impact: outLevel,
        pace: Math.max(lyricWordPace, lyricContext.pace),
        wpm: lyricContext.wpm,
        density: lyricContext.density,
        flow: lyricContext.flow,
        timingConfidence: lyricContext.timingConfidence,
        vocalGap: lyricContext.vocalGap,
        lineActive: lyricContext.lineActive,
        wordSustain: lyricWordSustain * lyricTimingConfidence,
        nextWpm: lyricContext.nextWpm,
        nextPace: lyricContext.nextPace,
        nextDensity: lyricContext.nextDensity,
        nextGap: lyricContext.nextGap,
        paceTrend: lyricContext.paceTrend,
        forecastFlow: lyricContext.forecastFlow,
        boundaryIn: lyricContext.boundaryIn,
        hook: lyricContext.hook,
        progress: lyricContext.progress,
        structure: structureContrast,
        timbreShift: structureTimbreShift,
        switchUp: structureSwitchUp,
        switchDown: structureSwitchDown,
        productionSwitch: structureProductionSwitch,
        switchConfidence: structureSwitchConfidence,
        arrangementLift: structureArrangementLift,
        timbreEvidence: structureTimbreEvidence,
        loudnessEvidence: structureLoudnessEvidence,
        lowActivity: structureLowActivity,
        quietHold: structureQuietHold,
        quietConfidence: structureQuietConfidence,
        reentry: structureReentry,
        loudnessTrend: audioLoudnessTrend,
        vocalTrend: audioVocalTrend,
        beatConfidence: audioBeatConfidence,
        bpm: audioBpm,
        bass: audioBassLevel,
        flux: audioFluxLevel,
        drumChange: audioDrumChange,
        harmonyChange: audioHarmonyChange,
        productionAgreement: audioProductionAgreement,
        tonality: audioTonality,
        onsetDensity: audioOnsetDensity,
        emotion: lyricMotionEmotion,
        audioConfidence: settings.beat && beatOn ? .82 + audioBeatConfidence * .18 : 0,
        audioActive: settings.beat && beatOn,
        hasLyrics: lyricContext.hasLyrics,
        lineIndex: directorLineIndex,
        wordIndex: lyricContext.wordIndex,
      }, tNow);
    }
    if (tNow - lastUiT >= 100) {
      lastUiT = tNow;
      const seekPercent = durSec ? Math.max(0, Math.min(100, (now / durSec) * 100)) : 0;
      $("fill").style.width = seekPercent + "%";
      $("bar").setAttribute("aria-valuemax", String(Math.round(durSec)));
      $("bar").setAttribute("aria-valuenow", String(Math.round(Math.max(0, Math.min(durSec, now)))));
      $("bar").setAttribute("aria-valuetext", fmt(Math.max(0, now)) + " of " + fmt(durSec));
      $("pos").textContent = fmt(now);
      if (typeof updateTrackerLiveProgress === "function") updateTrackerLiveProgress(now, durSec);
      $("homeScreen")?.style.setProperty("--home-progress", seekPercent.toFixed(2) + "%");
      if (document.body.dataset.view === "home") document.querySelectorAll(".arcadeStageProgress,.homeCdProgress,.homeCdDisc,.homeStereoSeek").forEach((homeProgress) => {
          homeProgress.setAttribute("aria-valuemax", String(Math.round(durSec)));
          homeProgress.setAttribute("aria-valuenow", String(Math.round(Math.max(0, Math.min(durSec, now)))));
          homeProgress.setAttribute("aria-valuetext", fmt(Math.max(0, now)) + " of " + fmt(durSec));
        });
      if (document.body.dataset.view === "home" && typeof updateArcadeDialogue === "function") {
        const dialogueIndex = typeof arcadeDialogueIndexAtTime === "function" ? arcadeDialogueIndexAtTime(sourceLines, t) : -1;
        updateArcadeDialogue(sourceLines[dialogueIndex], sourceLines[dialogueIndex + 1], dialogueIndex, sourceLines);
      }
    }

    let wordLife = 0, wordAttack = 0, wordSustain = 0, timingConfidence = 0, lineEmotion = 0, wordPaceTarget = 0;
    if (document.body.dataset.view === "lyrics" && lines.length) {
      const idx = window.LyricTiming.activeLyricIndex(lines, lyricT, 1.25, { holdGaps: true });

      if (idx !== activeIdx) {
        // tidy the line that was active before
        const previousIdx = prevActive;
        const old = lineEls[previousIdx];
        if (old && prevActive !== idx) { old._w.spans.forEach((s) => s.classList.remove("cur", "nearL", "nearR")); old._w.cur = -1; }
        activeIdx = idx;
        prevActive = idx;
        document.body.classList.toggle("lyrics-waiting", idx < 0);
        const layout = document.body.dataset.layout || settings.lyricsLayout;
        if (isWordLayout(layout) && idx >= 0) {
          const gap = Math.max(0.06, (lines[idx + 1]?.t || lines[idx].end || lines[idx].t + 0.25) - lines[idx].t);
          wordPaceTarget = paceFromGap(gap);
          const motion = settings.lyricsMotion || "slide";
          const factor = motion === "cube" ? 900 : motion === "glide" ? 850 : motion === "slide" ? 700 : 450;
          const min = motion === "cube" ? 120 : motion === "glide" ? 110 : motion === "slide" ? 75 : 55;
          const max = motion === "cube" ? 280 : motion === "glide" ? 320 : motion === "slide" ? 220 : 110;
          root.style.setProperty("--word-step-ms", Math.round(Math.max(min, Math.min(max, gap * factor))) + "ms");
          root.style.setProperty("--word-attack-ms", Math.round(Math.max(55, Math.min(110, gap * 320))) + "ms");
        }
        if (idx >= 0 && (layout === "scroll" || layout === "stack" || layout === "wordstack")) {
          // Scroll to the next line well before it is sung, so fast verses settle instead of
          // constantly chasing the next line.
          const lineGap = (lines[idx + 1]?.t ?? lines[idx].t + 4) - lines[idx].t;
          const genreMs = feel && feel.lines ? feel.lines : 550;
          root.style.setProperty("--lines-ms", Math.round(Math.max(240, Math.min(genreMs, lineGap * 600))) + "ms");
        }
        const stackLayout = layout === "stack" || layout === "wordstack";
        const stackLines = Math.max(2, Math.min(6, Number(settings.lyricsHistoryLines) || 4));
        const buildStack = layout === "buildstack";
        for (const i of lyricStateIndices(idx, previousIdx, layout)) {
          const el = lineEls[i];
          if (!el) continue;
          el.classList.toggle("active", i === idx);
          el.classList.toggle("stack-hidden", stackLayout && idx >= 0 && (i > idx || i <= idx - stackLines));
          el.dataset.d = idx < 0 ? "4" : String(Math.min(Math.abs(i - idx), 4));
          el.dataset.side = idx < 0 ? "next" : i < idx ? "past" : i > idx ? "next" : "current";
          if (buildStack) {
            el._w.spans.forEach((span, wordIndex) => {
              span.classList.remove("revealed", "build-enter");
              const revealed = idx >= 0 && i < idx;
              span.classList.toggle("revealed", revealed);
              el._w.revealed[wordIndex] = revealed;
            });
          }
          if (el._w.emojiSpan) el._w.emojiSpan.classList.toggle("word-revealed", idx >= 0 && i < idx);
        }
        updateCreativeLayout(idx);
        const impactLayout = layout === "flash" || layout === "wordstream";
        const fixedFocusLayout = isCreativeLayout() || layout === "flash" || layout === "wordstream";
        if (fixedFocusLayout) $("lines").style.transform = "none";
        for (const i of lyricStateIndices(idx, previousIdx, layout)) lineEls[i]?.classList.remove("flash", "word-hit", "line-arrive", "creative-arrive");
        const arrivalClass = layout === "prism" || impactLayout
          ? ""
          : isCreativeLayout() ? "creative-arrive" : "line-arrive";
        if (idx >= 0) {
          if (arrivalClass || impactLayout) void lineEls[idx].offsetWidth;
          if (arrivalClass) lineEls[idx].classList.add(arrivalClass);
        }
        if (idx >= 0 && impactLayout) {
          lineEls[idx].classList.add(layout === "wordstream" ? "word-hit" : "flash");
        }
        positionActiveLyrics(idx);
      }

      if (idx >= 0) {
        const el = lineEls[idx];
        lineEmotion = Number(el.dataset.expression) || 0;
        const W = el._w;
        timingConfidence = W.timed && !(lines[idx].words || []).some((word) => word.estimated) ? 1 : .58;
        const start = lines[idx].t;
        const end = idx + 1 < lines.length ? lines[idx + 1].t : start + 4;
        if (isWordLayout()) wordPaceTarget = paceFromGap(Math.max(.06, end - start));
        // the line "finishes" a little before the next one starts so it reads as sung
        const span = Math.max(0.4, Math.min(end - start, 8) * 0.9);
        const p = clamp01((lyricT - start) / span);
        if ((document.body.dataset.layout || settings.lyricsLayout) === "constellation") {
          // The route has to arrive at the star while the word is still being sung, so
          // it fills over the word's real length (never a fixed minimum) and rests
          // on the star for the last stretch.
          const wordEnd = Number(lines[idx].end);
          const sungFor = Math.max(.05, Math.min(8, (Number.isFinite(wordEnd) && wordEnd > start ? Math.min(wordEnd, end) : end) - start));
          updateConstellationLine(clamp01((lyricT - start) / (sungFor * .8)));
        }
        const buildStack = (document.body.dataset.layout || settings.lyricsLayout) === "buildstack";
        const mode = buildStack ? "word" : (document.body.dataset.hl || settings.lyricsHighlight);

        let curIdx = -1;
        for (let i = 0; i < W.spans.length; i++) {
          const rawPw = W.timed ? clamp01((lyricT - W.wt[i]) / Math.max(0.06, W.we[i] - W.wt[i]))
            : clamp01((p - W.starts[i]) / (W.ends[i] - W.starts[i]));
          const pw = mode === "whole" ? 1 : rawPw;
          if (pw > 0 && pw < 1) wordLife = Math.max(wordLife, Math.sin(Math.PI * pw));
          if (rawPw > 0 && rawPw < 1) {
            wordAttack = Math.max(wordAttack, Math.exp(-rawPw * 8));
            wordSustain = Math.max(wordSustain, Math.sin(Math.PI * rawPw));
          }
          if (pw > 0 && pw < 1) curIdx = i;
          const key = Math.round(pw * 200);
          if (W.cache[i] !== key) { W.cache[i] = key; W.spans[i].style.setProperty("--p", (pw * 100).toFixed(1) + "%"); }
          if (buildStack) {
            const revealed = pw > 0;
            if (revealed && !W.revealed[i]) {
              W.spans[i].classList.remove("build-enter");
              void W.spans[i].offsetWidth;
              W.spans[i].classList.add("build-enter");
            }
            W.spans[i].classList.toggle("revealed", revealed);
            W.revealed[i] = revealed;
          }
          if (W.emojiSpan && i === W.emojiWordIndex) W.emojiSpan.classList.toggle("word-revealed", rawPw > 0);
        }
        const popIdx = mode === "word" ? curIdx : -1;
        if (W.cur !== popIdx) setPop(W, popIdx);
        if (!isWordLayout()) {
          const nextWord = curIdx >= 0 ? Number(W.wt?.[curIdx + 1]) : NaN;
          const thisWord = curIdx >= 0 ? Number(W.wt?.[curIdx]) : NaN;
          const fallbackGap = W.spans.length ? (end - start) / W.spans.length : 0;
          wordPaceTarget = paceFromGap(Number.isFinite(nextWord - thisWord) ? nextWord - thisWord : fallbackGap);
        }
      }
    }
    const wantedPace = playing ? wordPaceTarget : 0;
    lyricWordPace += (wantedPace - lyricWordPace) * (wantedPace > lyricWordPace ? .34 : .1);
    lyricMotionLife = wordLife;
    lyricMotionEmotion = lineEmotion;
    lyricWordAttack += (wordAttack - lyricWordAttack) * (wordAttack > lyricWordAttack ? .62 : .2);
    lyricWordSustain += (wordSustain - lyricWordSustain) * (wordSustain > lyricWordSustain ? .38 : .14);
    lyricTimingConfidence = timingConfidence;
    // One shared "sync" signal so every effect answers the beat AND the words together:
    // a beat that lands on a sung word is accented, a beat alone or a word alone still
    // reads, and the slow flow follows loudness plus how long the word is held.
    const danceOn = settings.glowDance == null ? settings.musicMotion !== false : !!settings.glowDance;
    const danceStrength = danceOn ? Math.min(1.6, (settings.motionStrength == null ? 100 : settings.motionStrength) / 100) : 0;
    const beatPart = Math.min(1.3, outLevel + dropFlash * .5);
    const wordPart = Math.min(1.2, lyricWordAttack * lyricTimingConfidence);
    const syncPulse = Math.min(1.5, (beatPart * .6 + wordPart * .4 + beatPart * wordPart * .9) * danceStrength);
    const syncFlow = Math.min(1.2, (motionEnergy * .55 + lyricWordSustain * lyricTimingConfidence * .45) * danceStrength);
    root.style.setProperty("--sync-pulse", syncPulse.toFixed(3));
    root.style.setProperty("--sync-flow", syncFlow.toFixed(3));
    root.style.setProperty("--word-life", wordLife.toFixed(3));
    root.style.setProperty("--line-emotion", lineEmotion.toFixed(3));
  }

  let lyricResizeFrame = 0;
  window.addEventListener("resize", () => {
    cancelAnimationFrame(lyricResizeFrame);
    lyricResizeFrame = requestAnimationFrame(() => {
      refreshLyricBoxSizing();
      positionActiveLyrics();
    });
  });


