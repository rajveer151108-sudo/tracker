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
    } else {
      const disc = document.querySelector(".homeStereoScene .homeStereoDisc");
      if (disc) {
        if (!disc.querySelector(".realRainbow")) {
          const rainbow = document.createElement("div");
          rainbow.className = "realRainbow";
          disc.appendChild(rainbow);
        }
        const busy = screen?.classList.contains("stereo-loading") || screen?.classList.contains("stereo-seated");
        step(spin.cd, dt, isPlaying && !still);
        if (!busy) {
          disc.style.transform = `rotate(${spin.cd.angle.toFixed(2)}deg)`;
          disc.querySelector(".realRainbow").style.transform = `rotate(${(-spin.cd.angle).toFixed(2)}deg)`;
          disc.style.setProperty("--blur", Math.min(1, spin.cd.speed / spin.cd.top).toFixed(2));
        }
      }
      const info = document.querySelector(".homeStereoScene .homeStereoInfo");
      if (info) {
        let vfd = info.querySelector(".realVfd");
        if (!vfd) {
          vfd = document.createElement("div");
          vfd.className = "realVfd";
          vfd.setAttribute("aria-hidden", "true");
          info.appendChild(vfd);
        }
        const text = `${isPlaying ? "▶" : "Ⅱ"} 01  ${mmss(t)}`;
        if (vfd.textContent !== text) vfd.textContent = text;
      }
    }
  }
  requestAnimationFrame(frame);
})();
