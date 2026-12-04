  const edge = document.getElementById("edge");

  const parse = (s) => String(s).split(",").map((n) => Number(n.trim()) || 0);
  const lighten = (c, amount) => c.map((v) => Math.round(v + (255 - v) * amount));
  let targetA = [29, 185, 84], targetB = [29, 185, 84];
  let curA = targetA.slice(), curB = targetB.slice();
  let style = "steady", thick = 1, strength = 1, trackSpeed = 9;
  let beatTarget = 0, beat = 0, energyTarget = 0, energy = 0, vocalTarget = 0, vocal = 0, liftTarget = 0, lift = 0, wordTarget = 0, word = 0, paceTarget = 0, pace = 0;
  let buildTarget = 0, build = 0, duckTarget = 0, duck = 0, dropTarget = 0, drop = 0, emotionTarget = 0, emotion = 0;
  let syllableTarget = 0, syllable = 0, phraseTarget = 0, phrase = 0, sibilanceTarget = 0, sibilance = 0;
  let tempoTarget = 0.4, tempo = 0.4, pullTarget = 0, pull = 0, speed = 1;
  let enabled = false, frameMs = 33, lastFrameT = 0, onsetPending = false;

  // ---------------------------------------------------------------------------
  // Two layers. One is on screen; when the glow style changes, the other is set
  // up with the new style and the two crossfade, so styles melt into each other.
  // ---------------------------------------------------------------------------
  function makeLayer(id) {
    const el = document.getElementById(id);
    const frame = el.querySelector(".frame");
    return {
      el, frame, style: "steady", live: false, hideTimer: 0, animDirty: true, anims: [],
      glowbox: el.querySelector(".glowbox"), ringwrap: el.querySelector(".ringwrap"), spin: el.querySelector(".spin"),
      atmosphere: el.querySelector(".atmosphere"), frameSpark: frame.querySelector(".spark"),
      frameCore: frame.querySelector(".sparkCore"), frameFlow: frame.querySelector(".flow"),
      lastShadow: "", lastRing: "", framePhase: 0, lastRate: 0,
    };
  }
  const layers = [makeLayer("layerA"), makeLayer("layerB")];
  let active = layers[0];

  const ATMOSPHERIC = ["aurora", "eclipse", "horizon", "nebula", "prism"];
  function layout(L, nextStyle) {
    L.style = nextStyle;
    const ringStyle = nextStyle === "rotate" || nextStyle === "comet" || nextStyle === "halo";
    const frameStyle = nextStyle === "frame" || nextStyle === "flowline";
    L.ringwrap.style.display = ringStyle ? "block" : "none";
    L.frame.style.display = frameStyle ? "block" : "none";
    L.el.dataset.mode = nextStyle;
    L.frame.dataset.mode = nextStyle;
    L.spin.className = "spin" + (ringStyle ? " " + nextStyle : "");
    L.lastRing = "";
    L.lastShadow = "";
    L.animDirty = true;
    L.lastRate = 0;
    if (nextStyle === "halo") {
      L.ringwrap.style.setProperty("--rb", "34px");
    } else {
      L.ringwrap.style.setProperty("--rb", Math.round(15 * thick) + "px");
      L.ringwrap.style.setProperty("--rt", Math.round(26 * thick) + "px");
    }
  }

  function showLayer(L) {
    clearTimeout(L.hideTimer);
    L.live = true;
    L.el.classList.add("live");
    void L.el.offsetWidth;                       // commit display before the fade starts
    L.el.classList.add("shown");
  }
  function hideLayer(L, immediate) {
    L.el.classList.remove("shown");
    clearTimeout(L.hideTimer);
    const done = () => { L.live = false; L.el.classList.remove("live"); };
    if (immediate) done(); else L.hideTimer = setTimeout(done, 1100);
  }

  function setStyle(next) {
    if (next === active.style) return;
    const outgoing = active;
    const incoming = layers.find((L) => L !== outgoing);
    incoming.el.style.transition = "none";
    incoming.el.classList.remove("shown");
    layout(incoming, next);
    void incoming.el.offsetWidth;
    incoming.el.style.transition = "";
    // The new look starts from the current travel phase so motion carries over.
    incoming.framePhase = outgoing.framePhase;
    showLayer(incoming);
    hideLayer(outgoing, false);
    active = incoming;
  }

  window.overlay.onGlow(({ color, color2, on, strength: st, thickness, style: sty, speed, performance: perf }) => {
    targetA = parse(color); targetB = parse(color2 || color);
    strength = (st == null ? 100 : st) / 100;
    thick = (thickness == null ? 100 : thickness) / 100;
    trackSpeed = Math.max(2, Math.min(24, Number(speed) || 9));
    const wasEnabled = enabled;
    enabled = !!on;
    // Full-screen transparent shadows are the hottest visual in the app. They
    // remain fluid at 24fps; CSS and temporal smoothing fill the gaps.
    frameMs = perf === "smooth" ? 17 : perf === "battery" ? 67 : 42;
    const nextStyle = sty || "steady";
    if (!active.live) {
      layout(active, nextStyle);
      showLayer(active);
    } else if (!wasEnabled && enabled) {
      // coming back from "off": no crossfade needed, just set the style
      layout(active, nextStyle);
    } else {
      setStyle(nextStyle);
    }
    style = nextStyle;
    edge.classList.toggle("on", enabled);
  });

  window.overlay.onBeat((motion) => {
    if (typeof motion === "number") {
      beatTarget = Math.max(0, Math.min(1.5, motion));
      return;
    }
    const nextBeat = Math.max(0, Math.min(1.5, motion?.impact || 0));
    const nextDrop = Math.max(0, Math.min(1.5, motion?.drop || 0));
    // A fresh hit skips the frame-rate limiter and the smoothing ramp: the next
    // frame draws it, so the glow lands on the beat instead of a few frames after.
    if (nextBeat > beat + 0.18 || nextDrop > drop + 0.2) {
      beat = Math.max(beat, nextBeat * 0.8);
      drop = Math.max(drop, nextDrop * 0.7);
      onsetPending = true;
    }
    beatTarget = nextBeat;
    energyTarget = Math.max(0, Math.min(1.5, motion?.energy || 0));
    vocalTarget = Math.max(0, Math.min(1.5, motion?.vocal || 0));
    liftTarget = Math.max(0, Math.min(1.5, motion?.lift || 0));
    wordTarget = Math.max(0, Math.min(1, motion?.word || 0));
    paceTarget = Math.max(0, Math.min(1.5, motion?.pace || 0));
    buildTarget = Math.max(0, Math.min(1.5, motion?.build || 0));
    duckTarget = Math.max(0, Math.min(1.5, motion?.duck || 0));
    dropTarget = nextDrop;
    emotionTarget = Math.max(0, Math.min(1.5, motion?.emotion || 0));
    syllableTarget = Math.max(0, Math.min(1.5, motion?.syllable || 0));
    phraseTarget = Math.max(0, Math.min(1.5, motion?.phrase || 0));
    sibilanceTarget = Math.max(0, Math.min(1.5, motion?.sibilance || 0));
    tempoTarget = typeof motion?.tempo === "number" ? Math.max(0, Math.min(1.5, motion.tempo)) : 0.4;
    pullTarget = Math.max(0, Math.min(1.5, motion?.pull || 0));
  });

  // Travel speed of every moving layer. Tempo 0.4 plays the stylesheet's own
  // pace (1x); builds push it toward 4x and calm sections ease it down to ~0.4x.
  const rateOf = (t) => 0.38 + 1.2 * t + 0.9 * t * t;
  // How strongly each animation follows the song's speed. Rotations follow it
  // fully; breathing and drifting layers only lean toward it.
  const RATE_FOLLOW = { spin: 1, auroraTurn: 1, eclipseOrbit: 1, prismShift: .8, horizonTop: .9, horizonBottom: .9,
    auroraDrift: .55, nebulaDrift: .55, eclipseBreathe: .45 };
  function applyRate(L) {
    if (L.animDirty) {
      L.anims = L.el.getAnimations({ subtree: true }).filter((a) => a.animationName);
      L.animDirty = !L.anims.length && L.style !== "steady" && L.style !== "frame" && L.style !== "flowline";
      L.lastRate = 0;
    }
    if (Math.abs(speed - L.lastRate) < 0.012) return;
    L.lastRate = speed;
    for (const a of L.anims) {
      const follow = RATE_FOLLOW[a.animationName] ?? 1;
      const wanted = Math.pow(speed, follow);
      if (Math.abs(a.playbackRate - wanted) < 0.01) continue;
      if (a.updatePlaybackRate) a.updatePlaybackRate(wanted); else a.playbackRate = wanted;
    }
  }

  function render(tNow) {
    requestAnimationFrame(render);
    const wantedMs = enabled ? frameMs : 250;
    if (!onsetPending && tNow - lastFrameT < wantedMs - 1) return;
    onsetPending = false;
    const elapsed = lastFrameT ? tNow - lastFrameT : wantedMs;
    lastFrameT = tNow;
    const frames = Math.max(1, elapsed / 16.67);
    const step = (base) => 1 - Math.pow(1 - base, frames);
    for (let i = 0; i < 3; i++) {                       // colours glide toward their targets
      curA[i] += (targetA[i] - curA[i]) * step(0.04);
      curB[i] += (targetB[i] - curB[i]) * step(0.04);
    }
    beat += (beatTarget - beat) * step(0.5);                  // quick attack, quick release
    energy += (energyTarget - energy) * step(energyTarget > energy ? 0.35 : 0.13);
    vocal += (vocalTarget - vocal) * step(vocalTarget > vocal ? 0.24 : 0.10);
    lift += (liftTarget - lift) * step(liftTarget > lift ? 0.2 : 0.08);
    word += (wordTarget - word) * step(0.22);
    pace += (paceTarget - pace) * step(paceTarget > pace ? 0.24 : 0.09);
    build += (buildTarget - build) * step(buildTarget > build ? 0.16 : 0.08);
    duck += (duckTarget - duck) * step(duckTarget > duck ? 0.45 : 0.16);
    drop += (dropTarget - drop) * step(dropTarget > drop ? 0.65 : 0.18);
    emotion += (emotionTarget - emotion) * step(emotionTarget > emotion ? 0.18 : 0.08);
    syllable += (syllableTarget - syllable) * step(syllableTarget > syllable ? 0.52 : 0.16);
    phrase += (phraseTarget - phrase) * step(phraseTarget > phrase ? 0.18 : 0.07);
    sibilance += (sibilanceTarget - sibilance) * step(sibilanceTarget > sibilance ? 0.38 : 0.13);
    // Speed eases in on builds and settles slowly, so it never lurches.
    tempo += (tempoTarget - tempo) * step(tempoTarget > tempo ? 0.05 : 0.025);
    pull += (pullTarget - pull) * step(pullTarget > pull ? 0.12 : 0.05);
    speed = rateOf(tempo);
    const A = curA.map(Math.round).join(", "), B = curB.map(Math.round).join(", ");
    const H = lighten(curA, 0.62).join(", ");

    for (const L of layers) if (L.live) drawLayer(L, A, B, H, elapsed);
  }

  function drawLayer(L, A, B, H, elapsed) {
    applyRate(L);
    const lstyle = L.style;
    // soft inner glow (weaker when the moving light is on, so it stands out)
    const edgeLine = lstyle === "flowline";
    const atmospheric = ATMOSPHERIC.includes(lstyle);
    const soft = lstyle === "steady" ? 1 : lstyle === "frame" ? 0.18 : edgeLine ? 0 : atmospheric ? .1 : lstyle === "halo" ? .12 : 0.38;
    const phraseGlow = Math.max(word * vocal, phrase * .48 + syllable * .34 + sibilance * .14);
    const a1 = Math.max(0, Math.min(1, (0.28 + 0.2 * energy + 0.16 * vocal + 0.18 * beat + 0.1 * lift +
      0.16 * build + 0.52 * drop + 0.2 * emotion + 0.12 * phraseGlow + 0.14 * pull - 0.32 * duck) * strength * soft)).toFixed(2);
    const a2 = Math.max(0, Math.min(1, (0.12 + 0.14 * energy + 0.09 * vocal + 0.12 * beat + 0.08 * lift +
      0.1 * build + 0.34 * drop + 0.12 * emotion + 0.06 * phraseGlow + 0.08 * pull - 0.2 * duck) * strength * soft)).toFixed(2);
    // Even at maximum strength the light stays at the edge instead of washing
    // across the lyric stage. Thickness still changes density, within this cap.
    const b1 = Math.min(96, Math.round((52 + 22 * energy + 24 * beat + 14 * lift + 22 * build + 46 * drop + 18 * emotion + 16 * pull) * thick));
    const s1 = Math.min(20, Math.round((3 + 8 * energy + 9 * beat + 6 * vocal + 9 * build + 20 * drop + 8 * emotion + 6 * pull) * thick));
    const b2 = Math.min(170, Math.round((120 + 35 * energy + 35 * beat + 22 * lift + 28 * build + 62 * drop + 26 * emotion + 20 * pull) * thick));
    const s2 = Math.min(30, Math.round((12 + 15 * energy + 17 * beat + 10 * vocal + 14 * build + 30 * drop + 14 * emotion + 8 * pull) * thick));
    let shadow = "inset 0 0 " + b1 + "px " + s1 + "px rgba(" + A + ", " + a1 + "), " +
                 "inset 0 0 " + b2 + "px " + s2 + "px rgba(" + B + ", " + a2 + ")";
    if (lstyle === "steady") {
      // Steady gets depth: each colour leans in from its own side, and a thin
      // lit rim keeps the edge crisp instead of a flat blurry frame.
      const lean = Math.round((16 + 12 * beat + 10 * build + 14 * drop) * thick);
      const aa = Math.max(0, Math.min(1, (.2 + .16 * energy + .2 * beat + .14 * drop + .1 * pull - .2 * duck) * strength));
      const rim = Math.max(0, Math.min(1, (.34 + .22 * energy + .3 * beat + .2 * drop - .2 * duck) * strength));
      shadow += ", inset " + lean + "px " + Math.round(lean * .7) + "px " + Math.round(lean * 4.5) + "px -" + Math.round(lean * .4) + "px rgba(" + A + ", " + aa.toFixed(2) + ")" +
                ", inset -" + lean + "px -" + Math.round(lean * .7) + "px " + Math.round(lean * 4.5) + "px -" + Math.round(lean * .4) + "px rgba(" + B + ", " + aa.toFixed(2) + ")" +
                ", inset 0 0 3px 1px rgba(" + H + ", " + rim.toFixed(2) + ")";
    }
    if (shadow !== L.lastShadow) { L.lastShadow = shadow; L.glowbox.style.boxShadow = shadow; }

    if (atmospheric) {
      const atmosphereOpacity = Math.max(.2, Math.min(1, (.38 + energy * .18 + vocal * .1 + beat * .16
        + build * .22 + drop * .48 + emotion * .12 + pull * .12 - duck * .18) * Math.min(1.35, strength)));
      const at = L.atmosphere.style;
      at.setProperty("--atmo-a", A);
      at.setProperty("--atmo-b", B);
      at.setProperty("--atmo-h", H);
      at.setProperty("--atmo-o", atmosphereOpacity.toFixed(3));
      at.setProperty("--atmo-width", Math.max(5, (8 + thick * 10 + drop * 10 + build * 4 + pull * 4) * (L.style === "eclipse" ? 1.5 : 1)).toFixed(1) + "px");
      at.setProperty("--atmo-line", Math.max(1, (1.4 + thick * 1.4 + beat * 1.1)).toFixed(1) + "px");
      at.setProperty("--atmo-blur", Math.round(18 + thick * 13 + vocal * 8) + "px");
      at.setProperty("--atmo-bloom", Math.round(45 + thick * 38 + energy * 20 + drop * 42 + pull * 20) + "px");
    }

    if (lstyle === "rotate" || lstyle === "comet" || lstyle === "halo") {
      let grad, opacity;
      if (lstyle === "comet") {
        // The tail stretches with travel speed and with held high notes.
        const tail = Math.round(Math.min(250, 120 + Math.max(0, speed - 1) * 34 + pull * 70) / 6) * 6;
        const s0 = 352 - tail;
        grad = "conic-gradient(rgba(" + B + ",0) 0deg, rgba(" + B + ",0) " + s0 + "deg, rgba(" + B + ",.3) " + Math.round(s0 + tail * .45) + "deg, rgba(" + A + ",.85) " + Math.round(s0 + tail * .88) + "deg, rgba(" + H + ",1) 351deg, rgba(255,255,255,1) 356deg, rgba(" + A + ",0) 360deg)";
        opacity = .56 + .2 * energy + .16 * beat + .1 * lift + .16 * build + .5 * drop + .12 * pull - .3 * duck;
      } else if (lstyle === "halo") {
        grad = "conic-gradient(rgba(" + A + ",.95), rgba(" + B + ",.38) 20%, rgba(" + A + ",.16) 38%, rgba(" + H + ",.8) 52%, rgba(" + B + ",.95) 66%, rgba(" + A + ",.28) 84%, rgba(" + A + ",.95))";
        opacity = .72 + .18 * energy + .14 * beat + .12 * build + .4 * drop + .12 * pull - .32 * duck;
      } else {
        // Two lobes with a bright leading edge, so the rotation is readable.
        const lobe = Math.round((84 + pull * 40) / 4) * 4;
        grad = "conic-gradient(rgba(" + B + ",0) 0deg, rgba(" + B + ",.5) " + Math.round(110 - lobe * .5) + "deg, rgba(" + A + ",1) " + (110 + 6) + "deg, rgba(" + H + ",.95) " + (110 + lobe * .5) + "deg, rgba(" + A + ",0) " + (110 + lobe) + "deg, rgba(" + A + ",0) 205deg, rgba(" + B + ",.32) 250deg, rgba(" + B + ",.82) 300deg, rgba(" + B + ",0) 345deg, rgba(" + B + ",0) 360deg)";
        opacity = .6 + .2 * energy + .16 * beat + .1 * lift + .18 * build + .5 * drop + .14 * pull - .3 * duck;
      }
      if (grad !== L.lastRing) { L.lastRing = grad; L.spin.style.background = grad; }
      L.ringwrap.style.opacity = Math.max(0, Math.min(1, opacity * Math.min(1.2, strength))).toFixed(2);
    }
    if (lstyle === "frame" || edgeLine) {
      const fs = L.frame.style;
      fs.setProperty("--frame-a", A);
      fs.setProperty("--frame-bc", B);
      fs.setProperty("--frame-h", H);
      fs.setProperty("--frame-o", Math.max(edgeLine ? 0 : .2, Math.min(1, (.34 + energy * .18 + vocal * .27 + beat * .13 + drop * .35 - duck * .24) * strength)).toFixed(2));
      const streakOpacity = Math.max(.2, Math.min(1, (.57 + energy * .06 + beat * .06 + vocal * .07 + phrase * .1 + syllable * .1 + sibilance * .04 - duck * .08) * Math.min(1.2, strength)));
      fs.setProperty("--streak-o", streakOpacity.toFixed(2));
      fs.setProperty("--flow-aura-o", (streakOpacity * .22).toFixed(3));
      fs.setProperty("--flow-halo-o", (streakOpacity * .58).toFixed(3));
      fs.setProperty("--frame-w", Math.max(1, ((edgeLine ? 9.5 : 2.2) + (edgeLine ? beat * .28 + syllable * .7 + phrase * .42 : vocal * 1.2 + beat * .7)) * thick).toFixed(1) + "px");
      fs.setProperty("--frame-b", Math.round((10 + vocal * 22 + energy * 10 + drop * 28) * thick) + "px");
      const frameDash = Math.round(edgeLine ? 500 : 48 + vocal * 65 + word * 28 + pull * 120 + Math.max(0, speed - 1) * 16);
      L.frameSpark.style.strokeDasharray = frameDash + " " + (1000 - frameDash);
      L.frameFlow.style.strokeDasharray = "500 500";
      const rapFlow = Math.min(1.5, pace * .88 + word * .28 + syllable * .18 + beat * .08);
      const sustained = Math.max(0, Math.min(1.25, phrase * .48 + vocal * (1 - Math.min(1, pace * .8)) + lift * .2));
      const frameRate = edgeLine
        ? Math.max(.025, .55 / trackSpeed + rapFlow * .18 + energy * .02 + drop * .08 - sustained * .035) + Math.max(0, speed - 1) * .05
        : Math.max(.02, .018 * speed + pace * .1 + beat * .05 + drop * .22);
      L.framePhase = (L.framePhase + elapsed / 1000 * frameRate) % 1;
      const offset = Math.round(-1000 * L.framePhase);
      fs.setProperty("--frame-offset", String(offset));
      if (!edgeLine) {
        const core = Math.max(18, Math.round(frameDash * .42));
        L.frameCore.style.strokeDasharray = core + " " + (1000 - core);
        L.frameCore.style.strokeDashoffset = String(offset - Math.round((frameDash - core) / 2));
      }
    }
  }
  requestAnimationFrame(render);
