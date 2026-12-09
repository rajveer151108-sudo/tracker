// Floating windows outside Afterglow: Halo ring, mini queue, lyrics box.
(() => {
  const param = new URLSearchParams(location.search).get("kind");
  const kind = param === "queue" || param === "lyrics" ? param : "halo";
  document.body.dataset.kind = kind;
  const num = (value, fallback) => (Number.isFinite(value) ? value : fallback);

  // ------------------------------------------------------------------ moving, resizing, right-click
  // The window is moved by hand (not a native drag region) so right-clicks and clicks still reach the page.
  (() => {
    let down = null, dragging = false, swallow = false, resizing = false;
    window.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      if (event.target.closest("#grip")) {
        resizing = true;
        event.target.setPointerCapture?.(event.pointerId);
        window.entity.resize("start", event.screenX, event.screenY);
        event.preventDefault();
        return;
      }
      down = { x: event.screenX, y: event.screenY, id: event.pointerId, target: event.target };
      dragging = false;
    });
    window.addEventListener("pointermove", (event) => {
      if (resizing) { window.entity.resize("move", event.screenX, event.screenY); return; }
      if (!down) return;
      if (!dragging && Math.hypot(event.screenX - down.x, event.screenY - down.y) > 4) {
        dragging = true;
        try { down.target.setPointerCapture?.(down.id); } catch {}
        window.entity.drag("start", down.x, down.y);
      }
      if (dragging) window.entity.drag("move", event.screenX, event.screenY);
    });
    const finish = (event) => {
      if (resizing) { resizing = false; window.entity.resize("end", event.screenX, event.screenY); return; }
      if (down && dragging) { window.entity.drag("end", event.screenX, event.screenY); swallow = true; setTimeout(() => { swallow = false; }, 60); }
      down = null; dragging = false;
    };
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    // A drag moves the window; it must not also press whatever it started on.
    window.addEventListener("click", (event) => { if (swallow) { event.stopPropagation(); event.preventDefault(); } }, true);
    window.addEventListener("contextmenu", (event) => { event.preventDefault(); window.entity.menu(); });
  })();

  // ------------------------------------------------------------------ mini queue
  if (kind === "queue") {
    const box = document.getElementById("entityQueue");
    box.hidden = false;
    const view = window.MiniQueueView.create(box, (action, index) => window.entity.action(action, index));
    let style = "rays";
    // Rays: a square window with the disc in the middle and the songs fanning out at any angle. Circles: the wide box.
    const fit = () => {
      const w = window.innerWidth, h = window.innerHeight;
      box.style.setProperty("--mq-size", (style === "circles" ? Math.min(h, w / 1.75) : Math.min(h, w) / 1.75) + "px");
    };
    fit(); window.addEventListener("resize", fit);
    window.entity.onQueue((state) => view.update(state));
    window.entity.onConfig((cfg) => {
      style = cfg.style === "circles" ? "circles" : "rays";
      view.setStyle(style);
      if (style === "circles") view.setSide(cfg.side);
      else view.setFan({ angle: Number.isFinite(cfg.angle) ? cfg.angle : 0, cx: .875, cy: .875, w: 1.75, h: 1.75 });
      fit();
    });
    return;
  }

  // ------------------------------------------------------------------ lyrics box
  if (kind === "lyrics") {
    const root = document.getElementById("entityLyrics");
    root.hidden = false;
    const textBox = root.querySelector(".ly-text");
    const prevEl = root.querySelector(".ly-prev"), curEl = root.querySelector(".ly-cur"), nextEl = root.querySelector(".ly-next");
    const artEl = root.querySelector(".ly-art");
    let config = { bg: "transparent", bgOpacity: 60, font: 38, align: "center", textColor: "#ffffff", accentColor: "#ff7a90", accentAuto: true, bgColor: "#0b0b12" };
    let albumColours = { glow: null, glow2: null };
    let state = null, builtKey = "", wordEls = [], fitScale = 1, lastP = [];
    const FAMILY = { sans: 'ui-sans-serif, system-ui, -apple-system, sans-serif', serif: 'ui-serif, Georgia, "Times New Roman", serif', round: 'ui-rounded, "SF Pro Rounded", system-ui, sans-serif' };

    function applyConfig() {
      root.dataset.bg = config.bg || "transparent";
      root.style.setProperty("--ly-text", config.textColor || "#ffffff");
      // sung words: the album's colour (see highlight-colour.js) or the colour chosen in Settings
      let accent = config.accentColor || "#ff7a90";
      if (config.accentAuto !== false && window.HighlightColour && (albumColours.glow || albumColours.glow2)) {
        const c = window.HighlightColour.pick(config.textColor || "#ffffff", albumColours.glow, albumColours.glow2);
        accent = `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
      }
      root.style.setProperty("--ly-accent", accent);
      root.style.setProperty("--ly-bg", config.bgColor || "#0b0b12");
      root.style.setProperty("--ly-op", String(num(config.bgOpacity, 60) / 100));
      root.style.setProperty("--ly-align", config.align === "left" ? "left" : "center");
      const font = window.LyricFonts ? window.LyricFonts.resolve(config.fontChoice, config.fontFamily) : { family: FAMILY[config.fontFamily] || FAMILY.sans, weight: 800, style: "normal" };
      textBox.style.fontFamily = font.family;
      textBox.style.fontWeight = String(font.weight);
      textBox.style.fontStyle = font.style;
      root.style.setProperty("--ly-font", num(config.font, 38) * fitScale + "px");
    }

    // Shrink the text until all three lines sit inside the window.
    function fitText() {
      fitScale = 1;
      applyConfig();
      for (let i = 0; i < 9 && textBox.scrollHeight > textBox.clientHeight + 1 && fitScale > .4; i++) {
        fitScale -= .07;
        root.style.setProperty("--ly-font", num(config.font, 38) * fitScale + "px");
      }
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let built = false, last = null, forwardTimer = 0;
    const SCROLL_MS = 560, EASE = "cubic-bezier(.22,.9,.24,1)";
    const restart = (el) => { el.style.animation = "none"; void el.offsetWidth; el.style.animation = ""; };

    // Any change that is not simply "the next line": the old lines glide up and fade on a copy while the new ones rise in.
    function handOver() {
      if (!built || reducedMotion || !textBox.firstElementChild) return;
      root.querySelectorAll(".ly-ghost").forEach((old) => old.remove());
      const ghost = textBox.cloneNode(true);
      ghost.classList.add("ly-ghost");
      ghost.setAttribute("aria-hidden", "true");
      ghost.querySelectorAll("*").forEach((node) => { node.style.animation = "none"; });
      ghost.addEventListener("animationend", () => ghost.remove(), { once: true });
      textBox.after(ghost);
    }

    // The next line: everything moves up together. The line that was current shrinks into the "previous" place, the next
    // one grows into the current place, the old previous line leaves at the top and a new next line comes in from below.
    function forwardGhost() {
      root.querySelectorAll(".ly-ghost").forEach((old) => old.remove());
      clearTimeout(forwardTimer);
      const rootRect = root.getBoundingClientRect();
      const layer = textBox.cloneNode(false);
      layer.className = textBox.className + " ly-ghost ly-fwd";
      layer.setAttribute("aria-hidden", "true");
      layer.style.fontSize = getComputedStyle(textBox).fontSize;
      const items = {};
      for (const [role, el] of [["prev", prevEl], ["cur", curEl], ["next", nextEl]]) {
        const rect = el.getBoundingClientRect();
        if (!rect.height) continue;
        const copy = el.cloneNode(true);
        copy.style.animation = "none";
        copy.querySelectorAll("*").forEach((node) => { node.style.animation = "none"; });
        Object.assign(copy.style, { position: "absolute", left: rect.left - rootRect.left + "px", top: rect.top - rootRect.top + "px", width: rect.width + "px", margin: "0", boxSizing: "border-box", willChange: "transform, opacity" });
        layer.appendChild(copy);
        items[role] = { el: copy, rect, size: parseFloat(getComputedStyle(el).fontSize) };
      }
      textBox.after(layer);
      return { layer, items };
    }

    function runForward(ghost) {
      const left = config.align === "left";
      const place = (item, target) => {
        const to = target.getBoundingClientRect();
        const dx = left ? to.left - item.rect.left : (to.left + to.width / 2) - (item.rect.left + item.rect.width / 2);
        const dy = (to.top + to.height / 2) - (item.rect.top + item.rect.height / 2);
        const scale = parseFloat(getComputedStyle(target).fontSize) / (item.size || 1);
        item.el.style.transformOrigin = left ? "0 50%" : "50% 50%";
        return `translate(${dx}px, ${dy}px) scale(${scale})`;
      };
      const options = { duration: SCROLL_MS, easing: EASE, fill: "forwards" };
      const { prev, cur, next } = ghost.items;
      if (prev) {
        const step = cur ? cur.rect.top - prev.rect.top : prev.rect.height * 1.6;
        prev.el.animate([{ transform: "translate(0,0)", opacity: .42 }, { transform: `translate(0, ${-step}px)`, opacity: 0 }], options);
      }
      // the lines that stay change size on the way, then hand over to the real lines underneath at the end
      if (cur) cur.el.animate([{ transform: "none", opacity: 1, offset: 0 }, { opacity: .42, offset: .6 }, { transform: place(cur, prevEl), opacity: 0, offset: 1 }], options);
      if (next) next.el.animate([{ transform: "none", opacity: .42, offset: 0 }, { opacity: 1, offset: .6 }, { transform: place(next, curEl), opacity: 0, offset: 1 }], options);
      forwardTimer = setTimeout(() => ghost.layer.remove(), SCROLL_MS + 80);
    }

    function build() {
      const cur = state?.cur;
      const lines = { prev: state?.prev || "", cur: cur?.text || "", next: state?.next || "" };
      const forward = built && !reducedMotion && !!last?.cur && !!lines.cur && lines.prev === last.cur && lines.cur === last.next;
      let ghost = null;
      // `fwd` stays on until the next change that is not a step forward, so the finished entrance animations do not replay
      if (forward) { ghost = forwardGhost(); textBox.classList.add("fwd"); } else { handOver(); textBox.classList.remove("fwd"); }
      prevEl.textContent = lines.prev;
      nextEl.textContent = lines.next;
      curEl.replaceChildren();
      wordEls = [];
      lastP = [];
      curEl.classList.remove("ly-idle");
      if (!cur) {
        curEl.textContent = state?.idle || "♪";
        curEl.classList.add("ly-idle");
      } else {
        const words = Array.isArray(cur.words) && cur.words.length ? cur.words : [{ text: cur.text, t: cur.t, end: cur.end }];
        words.forEach((word, i) => {
          const span = document.createElement("span");
          span.className = "w pending";
          span.textContent = word.text + (i < words.length - 1 ? " " : "");
          curEl.appendChild(span);
          wordEls.push({ el: span, t: word.t, end: Math.max(word.t + .05, word.end) });
        });
      }
      // replay the entrances
      restart(prevEl); restart(curEl); restart(nextEl);
      fitText();
      if (ghost) runForward(ghost);
      built = true;
      last = lines;
    }

    window.entity.onConfig((next) => { config = { ...config, ...next }; applyConfig(); fitText(); });
    window.entity.onLyrics((next) => {
      const key = [next.track, next.idx, next.cur?.text, next.prev, next.next].join("|");
      state = next;
      if (next.glow) root.style.setProperty("--g1", next.glow.join(","));
      if (next.glow2) root.style.setProperty("--g2", next.glow2.join(","));
      if (JSON.stringify([next.glow, next.glow2]) !== JSON.stringify([albumColours.glow, albumColours.glow2])) {
        albumColours = { glow: next.glow || null, glow2: next.glow2 || null };
        applyConfig();
      }
      if (next.art !== undefined && artEl.getAttribute("src") !== (next.art || "")) { if (next.art) artEl.src = next.art; else artEl.removeAttribute("src"); }
      if (key !== builtKey) { builtKey = key; build(); }
    });

    function frame() {
      requestAnimationFrame(frame);
      if (!state?.cur || !wordEls.length) return;
      const t = state.t + (state.playing ? (Date.now() - state.wall) / 1000 : 0);
      for (let i = 0; i < wordEls.length; i++) {
        const w = wordEls[i];
        const p = t >= w.end ? 1 : t <= w.t ? 0 : (t - w.t) / (w.end - w.t);
        if (lastP[i] === p) continue;
        lastP[i] = p;
        if (p >= 1) { w.el.classList.add("sung"); w.el.classList.remove("pending"); w.el.style.removeProperty("--p"); }
        else if (p <= 0) { w.el.classList.add("pending"); w.el.classList.remove("sung"); w.el.style.removeProperty("--p"); }
        else { w.el.classList.remove("sung", "pending"); w.el.style.setProperty("--p", p.toFixed(3)); }
      }
    }
    requestAnimationFrame(frame);
    window.addEventListener("resize", fitText);
    applyConfig();
    return;
  }

  // ------------------------------------------------------------------ halo ring
  const canvas = document.getElementById("entityHalo");
  canvas.hidden = false;
  const ctx = canvas.getContext("2d");
  const halo = window.HaloDraw.create();
  let config = { haloShape: "circle", haloIntensity: 70, haloCover: true };
  let sig = { bands: new Array(48).fill(0), flow: 0, pulse: 0, impact: 0, drop: 0, energy: 0, glow: [255, 120, 140], glow2: [120, 160, 255], art: "" };
  let signalAt = 0, art = null, artUrl = "", last = performance.now();
  window.entity.onConfig((next) => { config = { ...config, ...next }; });
  window.entity.onSignal((next) => {
    sig = next; signalAt = performance.now();
    if (next.art !== artUrl) {
      artUrl = next.art; art = null;
      if (artUrl) { const image = new Image(); image.onload = () => { if (artUrl === next.art) art = image; }; image.src = artUrl; }
    }
  });
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function frame(now) {
    if (!reduced) requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.clearRect(0, 0, w, h);
    const fresh = now - signalAt < 600;
    const t = now / 1000;
    const bands = fresh ? sig.bands : sig.bands.map((_, i) => Math.max(0, .3 + .26 * Math.sin(t * 2.1 + i * .5) * Math.sin(t * .9 + i * .21)));
    halo.draw(ctx, w, h, dpr, dt, {
      cx: w / 2, cy: h / 2, R: Math.min(w, h) * .235, shape: config.haloShape || "circle", k: num(config.haloIntensity, 70) / 100,
      cover: config.haloCover !== false, art, glow: sig.glow, glow2: sig.glow2, window: true,
    }, { bands, flow: fresh ? sig.flow : .35, pulse: fresh ? sig.pulse : Math.max(0, Math.sin(t * 3)) * .4, impact: fresh ? sig.impact : 0, drop: fresh ? sig.drop : 0, energy: fresh ? sig.energy : 0 });
  }
  requestAnimationFrame(frame);
})();
