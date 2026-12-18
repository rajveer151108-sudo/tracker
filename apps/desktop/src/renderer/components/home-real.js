// =====================================================================
// Realistic details for the Vinyl and CD Home players.
// The record and the CD speed up and slow down like real motors instead of
// starting and stopping dead, the tonearm swings onto the record and creeps
// inward as the song plays, the light on the record stays still while the
// grooves turn under it, and the CD player gets a glowing time display.
// Turn off with Settings > Home > Realistic players. Reduced motion keeps
// everything still.
// =====================================================================
(() => {
  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const spin = {
    vinyl: { angle: 0, speed: 0, top: 200, up: 1.9, down: .75 },   // 33⅓ rpm; a turntable brakes slower than it starts
    cd: { angle: 0, speed: 0, top: 130, up: 2.6, down: 1.2 },
  };
  const mmss = (s) => Math.floor(Math.max(0, s) / 60) + ":" + String(Math.floor(Math.max(0, s) % 60)).padStart(2, "0");

  function labelRing(title) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("class", "realLabelRing");
    svg.setAttribute("aria-hidden", "true");
    const id = "ring" + Math.random().toString(36).slice(2, 8);
    const path = document.createElementNS(ns, "path");
    path.setAttribute("id", id);
    path.setAttribute("d", "M50,50 m-19.5,0 a19.5,19.5 0 1,1 39,0 a19.5,19.5 0 1,1 -39,0");
    path.setAttribute("fill", "none");
    const text = document.createElementNS(ns, "text");
    const tp = document.createElementNS(ns, "textPath");
    tp.setAttribute("href", "#" + id);
    tp.textContent = `AFTERGLOW RECORDS  •  SIDE A  •  33⅓ RPM  •  STEREO  •  ${String(title || "").toUpperCase().slice(0, 28)}  •`;
    text.appendChild(tp);
    svg.append(path, text);
    return svg;
  }
  function dust(parent) {
    const box = document.createElement("div");
    box.className = "realDust";
    box.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 9; i++) {
      const mote = document.createElement("i");
      mote.style.setProperty("--x", (8 + Math.random() * 84).toFixed(1) + "%");
      mote.style.setProperty("--y", (10 + Math.random() * 80).toFixed(1) + "%");
      mote.style.setProperty("--d", (9 + Math.random() * 10).toFixed(1) + "s");
      mote.style.setProperty("--delay", (-Math.random() * 12).toFixed(1) + "s");
      mote.style.setProperty("--s", (1 + Math.random() * 1.8).toFixed(1) + "px");
      box.appendChild(mote);
    }
    parent.appendChild(box);
  }

  function step(state, dt, on) {
    const target = on ? state.top : 0;
    const rate = target > state.speed ? state.up : state.down;
    state.speed += (target - state.speed) * Math.min(1, dt * rate);
    if (state.speed < .5 && !on) state.speed = 0;
    state.angle = (state.angle + state.speed * dt) % 360;
  }

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now;
    const body = document.body;
    const enabled = typeof settings !== "undefined" && settings.homeRealism !== false;
    body.classList.toggle("real-players", enabled);
    if (!enabled || document.hidden || body.dataset.view !== "home") return;
    const mode = typeof currentHomeMode === "function" ? currentHomeMode() : "";
    if (mode !== "vinyl" && mode !== "cd") return;
    const screen = $("homeScreen");
    const isPlaying = typeof playing !== "undefined" && !!playing;
    const t = typeof posSec !== "undefined" ? posSec + (isPlaying && typeof syncAt !== "undefined" ? (now - syncAt) / 1000 : 0) : 0;
    const duration = typeof durSec !== "undefined" ? durSec : 0;
    const still = reduced();

    if (mode === "vinyl") {
      const disc = document.querySelector(".homeCdScene .homeCdDisc");
      if (!disc) return;
      if (!disc.querySelector(".realLabelRing")) {
        disc.appendChild(labelRing(document.querySelector(".homeCdScreen strong")?.textContent));
        const sheen = document.createElement("div");
        sheen.className = "realSheen";
        disc.appendChild(sheen);
      }
      const target = disc.closest(".homeCdDiscTarget");
      if (target && !target.querySelector(".realDust")) {
        const lamp = document.createElement("div");
        lamp.className = "realLamp";
        target.appendChild(lamp);
        if (!still) dust(target);
      }
      const busy = screen?.classList.contains("cd-loading") || screen?.classList.contains("cd-seated") || disc.classList.contains("scratching");
      step(spin.vinyl, dt, isPlaying && !still);
      if (!busy) {
        disc.style.transform = `rotate(${spin.vinyl.angle.toFixed(2)}deg)`;
        disc.querySelector(".realSheen").style.transform = `rotate(${(-spin.vinyl.angle).toFixed(2)}deg)`;
      }
      // the arm rests beside the record while it is stopped, drops onto the lead-in and creeps toward the label
      const needle = document.querySelector(".homeCdScene .homeCdNeedle");
      if (needle && !busy) {
        const p = duration ? Math.max(0, Math.min(1, t / duration)) : 0;
        const on = isPlaying || spin.vinyl.speed > 40;
        needle.style.setProperty("--arm", (on ? 1 + p * 15 : -15).toFixed(2) + "deg");
        needle.classList.toggle("realLifted", !on);
      }
    } else cdFrame(now, dt, isPlaying, t, duration, still);
  }

  // ---- CD: a top-loading hi-fi. The disc sits under a smoked lid with the album printed on it,
  // the jewel case stands beside it, the display is a real VFD with a live spectrum, and the woofers move with the bass.
  const BARS = 28;
  const peaks = new Float32Array(BARS), levels = new Float32Array(BARS);
  let bass = 0, idle = 0;
  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text != null) node.textContent = text; return node; };
  function buildDeck(receiver) {
    const art = receiver.querySelector(".homeStereoJewel img")?.src || "";
    const title = receiver.querySelector(".homeStereoInfo strong")?.textContent || "";
    const deck = el("div", "realDeck");
    deck.setAttribute("aria-hidden", "true");
    const well = el("div", "realWell");
    const disc = el("div", "realDisc");
    const face = el("div", "realDiscFace");
    if (art) face.style.backgroundImage = `url("${art.replace(/"/g, "%22")}")`;
    disc.append(face, el("i", "realDiscHub"), el("i", "realDiscRim"), labelText(title));
    well.append(disc, el("i", "realRainbow"), el("i", "realLid"), el("i", "realSpindleGlow"));
    const caseBox = el("div", "realCase");
    const cover = el("img"); cover.alt = ""; if (art) cover.src = art;
    caseBox.append(cover, el("i", "realCaseHinge"), el("i", "realCaseShine"));
    const side = el("div", "realDeckSide");
    side.append(caseBox, el("span", "realDeckTag", "1-BIT  •  DIGITAL  •  CD"));
    const buttons = el("div", "realDeckButtons");
    buttons.append(el("i", "realLed"), el("span", "", "OPEN / CLOSE"));
    side.appendChild(buttons);
    deck.append(well, side);
    for (const corner of ["tl", "tr", "bl", "br"]) receiver.appendChild(el("i", "realScrew " + corner));
    return deck;
  }
  function labelText(title) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("class", "realDiscText");
    const id = "cdring" + Math.random().toString(36).slice(2, 8);
    const path = document.createElementNS(ns, "path");
    path.setAttribute("id", id); path.setAttribute("fill", "none");
    path.setAttribute("d", "M50,50 m-40,0 a40,40 0 1,1 80,0 a40,40 0 1,1 -80,0");
    const text = document.createElementNS(ns, "text");
    const tp = document.createElementNS(ns, "textPath");
    tp.setAttribute("href", "#" + id);
    tp.textContent = `${String(title).toUpperCase().slice(0, 36)}   ·   COMPACT DISC DIGITAL AUDIO   ·   AFTERGLOW`;
    text.appendChild(tp); svg.append(path, text);
    return svg;
  }
  function cdFrame(now, dt, isPlaying, t, duration, still) {
    const scene = document.querySelector(".homeStereoScene");
    if (!scene) return;
    const receiver = scene.querySelector(".homeStereoReceiver");
    if (receiver && !receiver.querySelector(".realDeck")) {
      receiver.querySelector(".homeStereoBrand")?.after(buildDeck(receiver));
      scene.appendChild(el("div", "realShelf"));
      scene.prepend(el("div", "realBacklight"));
    }
    const screen = $("homeScreen");
    const busy = screen?.classList.contains("stereo-loading") || screen?.classList.contains("stereo-seated");
    step(spin.cd, dt, isPlaying && !still);
    const disc = scene.querySelector(".realDisc");
    if (disc && !busy) disc.style.transform = `rotate(${spin.cd.angle.toFixed(2)}deg)`;
    scene.style.setProperty("--spin", Math.min(1, spin.cd.speed / spin.cd.top).toFixed(2));

    // live spectrum on the display, with peak dots that fall slowly
    const info = scene.querySelector(".homeStereoInfo");
    if (info) {
      let vfd = info.querySelector(".realVfd");
      if (!vfd) { vfd = el("div", "realVfd"); vfd.setAttribute("aria-hidden", "true"); info.appendChild(vfd); }
      const text = `${isPlaying ? "▶" : "Ⅱ"}  01   ${mmss(t)}${duration ? "  −" + mmss(Math.max(0, duration - t)) : ""}`;
      if (vfd.textContent !== text) vfd.textContent = text;
    }
    const display = scene.querySelector(".homeStereoDisplay");
    let spec = display?.querySelector(".realSpectrum");
    if (display && !spec) {
      spec = el("div", "realSpectrum");
      spec.setAttribute("aria-hidden", "true");
      for (let i = 0; i < BARS; i++) { const bar = el("i"); bar.appendChild(el("b")); spec.appendChild(bar); }
      display.appendChild(spec);
    }
    const sp = window.AfterglowSpectrum;
    const fresh = sp && sp.bands && (now - (sp.at || 0) < 600);
    idle += dt;
    let low = 0;
    for (let i = 0; i < BARS; i++) {
      let v;
      if (fresh) {
        // spread the 48 bands over the bars with more room for the lows, like a real analyser
        const f = Math.pow(i / BARS, 1.35) * 46;
        const a = Math.floor(f), w = f - a;
        v = (sp.bands[a] || 0) * (1 - w) + (sp.bands[a + 1] || 0) * w;
        v = Math.min(1, v * (1.05 + i / BARS * .6));
      } else {
        v = isPlaying && !still ? .25 + .2 * Math.sin(idle * 3 + i * .7) * Math.sin(idle * 1.3 + i * .23) + .12 * Math.sin(idle * 7 + i) : 0;
      }
      if (!isPlaying) v = 0;
      levels[i] += (v - levels[i]) * Math.min(1, dt * (v > levels[i] ? 22 : 6));
      peaks[i] = Math.max(levels[i], peaks[i] - dt * .45);
      if (i < 5) low += levels[i] / 5;
      if (spec) {
        const bar = spec.children[i];
        bar.style.setProperty("--v", levels[i].toFixed(3));
        bar.style.setProperty("--pk", peaks[i].toFixed(3));
      }
    }
    bass += (low - bass) * Math.min(1, dt * (low > bass ? 26 : 9));
    scene.style.setProperty("--bass", still ? "0" : bass.toFixed(3));
  }
  requestAnimationFrame(frame);
})();
