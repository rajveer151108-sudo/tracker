// =====================================================================
// Preview window (opened from Settings > Preview).
// A live miniature of the screen: backdrop, screen glow, lyric box, Halo ring and mini queue.
// Drag the lyric box, the ring and the queue to place them; every change applies to the real app.
// =====================================================================
(() => {
  const GROUPS = [
    ["Background", ["backdrop", "backdropStyle", "backdropOpacity", "backdropLive"]],
    ["Screen glow", ["glow", "glowStyle", "glowStrength", "glowThickness"]],
    ["Lyrics", ["lyricsLayout", "lyricsFont", "lyricsSize", "lyricsOffsetX", "lyricsOffsetY"]],
    ["Halo ring", ["haloEnabled", "haloShape", "haloSize", "haloIntensity", "haloCover", "haloCutLyrics", "haloOutside", "haloOutsideSize"]],
    ["Mini queue", ["queueEnabled", "queueSize", "queueOutside", "queueOutsideSize"]],
    ["Floating lyrics", ["lyricsOutside", "lyricsOutsideBg", "lyricsOutsideBgOpacity", "lyricsOutsideFont", "lyricsOutsideWidth", "lyricsOutsideHeight", "lyricsOutsideTextColor", "lyricsOutsideAccentColor", "lyricsOutsideBgColor"]],
  ];
  const SAMPLE = ["we keep driving where the signals go", "hold the static, let it glow", "say my name before", "the morning breaks"];
  const FONTS = { sans: 'ui-sans-serif, system-ui, -apple-system, sans-serif', serif: 'ui-serif, Georgia, "Times New Roman", serif', round: 'ui-rounded, "SF Pro Rounded", system-ui, sans-serif' };
  const el = (tag, className, text) => { const n = document.createElement(tag); if (className) n.className = className; if (text != null) n.textContent = text; return n; };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  let rootEl = null, screen = null, bdBox = null, glowEl = null, canvas = null, lyricsEl = null, queueEl = null, queueView = null, wrapEl = null;
  let halo = null, raf = 0, k = 1, last = 0, bdKey = "", art = null, artUrl = "";
  let drag = null, pending = {}, pendingTimer = 0;
  const handles = {};
  const syncers = {};

  const W = () => window.innerWidth, H = () => window.innerHeight;
  const stageSize = () => { const s = $("stage"); return { w: s?.clientWidth || W(), h: s?.clientHeight || H() * .78 }; };
  const FALLBACK = { haloX: 50, haloY: 36, haloSize: 16, haloIntensity: 70, lyricsOffsetX: 0, lyricsOffsetY: 0, queueX: 70, queueY: 62, queueSize: 100,
    backdropOpacity: 60, backdropLive: 70, lyricsSize: 72, glowThickness: 100, glowStrength: 100, haloShape: "circle", haloOutsideSize: 340, queueOutsideSize: 340 };
  const live = (key) => { const v = key in pending ? pending[key] : settings[key]; return v === undefined || v === null ? FALLBACK[key] : v; };
  function push(key, value) {
    pending[key] = value;
    if (typeof markVisualControlManual === "function") markVisualControlManual(key);
    if (pendingTimer) return;
    pendingTimer = setTimeout(() => { pendingTimer = 0; const patch = pending; pending = {}; window.tracker.setSettings(patch); }, 60);
  }
  function flush() {
    clearTimeout(pendingTimer); pendingTimer = 0;
    if (Object.keys(pending).length) { const patch = pending; pending = {}; window.tracker.setSettings(patch); }
  }

  // ------------------------------------------------------------ controls (same look as Settings)
  function makeRow(def) {
    const row = el("div", "row pvRow");
    row.dataset.setting = def.key;
    row.appendChild(el("div", "lbl", def.label));
    if (def.type === "toggle") {
      const sw = el("label", "switch"), input = document.createElement("input");
      input.type = "checkbox";
      input.addEventListener("change", () => push(def.key, input.checked));
      sw.append(input, document.createElement("span"));
      row.appendChild(sw);
      syncers[def.key] = (v) => { input.checked = !!v; };
    } else if (def.type === "choice") {
      const seg = el("div", "seg pvSeg");
      const buttons = def.options.map(([value, text]) => {
        const b = el("button", "", text); b.type = "button";
        b.addEventListener("click", () => push(def.key, value));
        seg.appendChild(b); return [value, b];
      });
      row.appendChild(seg);
      syncers[def.key] = (v) => buttons.forEach(([value, b]) => b.classList.toggle("active", value === v));
    } else if (def.type === "range") {
      const box = el("div", "rng"), input = document.createElement("input"), out = el("span");
      input.type = "range"; input.min = def.min; input.max = def.max; input.step = def.step;
      input.addEventListener("input", () => { out.textContent = input.value + (def.unit || ""); push(def.key, Number(input.value)); });
      box.append(input, out); row.appendChild(box);
      syncers[def.key] = (v) => { if (document.activeElement !== input) input.value = v; out.textContent = v + (def.unit || ""); };
    } else if (def.type === "color") {
      const input = document.createElement("input"); input.type = "color"; input.className = "colorIn";
      input.addEventListener("input", () => push(def.key, input.value));
      row.appendChild(input);
      syncers[def.key] = (v) => { if (document.activeElement !== input && /^#[0-9a-fA-F]{6}$/.test(v || "")) input.value = v; };
    } else return null;
    return row;
  }

  function build() {
    rootEl = el("div"); rootEl.id = "previewWindow"; rootEl.className = "pv"; rootEl.setAttribute("role", "dialog"); rootEl.setAttribute("aria-label", "Preview");
    const top = el("div", "pvTop");
    const heading = el("div"); heading.append(el("h2", "", "Preview"), el("div", "sub", "A live miniature of your screen. Drag the lyric box, Halo ring and mini queue to place them. Changes apply to Afterglow straight away."));
    const done = el("button", "btn pvDone", "Done"); done.type = "button"; done.addEventListener("click", closePreviewWindow);
    top.append(heading, done);
    const body = el("div", "pvBody");
    wrapEl = el("div", "pvStageWrap");
    const frame = el("div", "pvFrame");
    screen = el("div", "pvScreen");
    bdBox = el("div", "pvBackdropBox");
    glowEl = el("div", "pvGlow");
    canvas = el("canvas", "pvHalo");
    lyricsEl = el("div", "pvLyrics");
    SAMPLE.forEach((text, i) => lyricsEl.appendChild(el("div", "pvLine" + (i === 2 ? " is-active" : ""), text)));
    queueEl = el("div", "pvQueue");
    screen.append(bdBox, glowEl, canvas, lyricsEl, queueEl);
    for (const kind of ["halo", "queue", "lyrics"]) {
      const h = el("div", "pvHandle"); h.dataset.handle = kind; h.title = "Drag to resize";
      handles[kind] = h; screen.appendChild(h);
    }
    frame.appendChild(screen);
    wrapEl.appendChild(frame);
    const side = el("div", "pvControls");
    for (const [title, keys] of GROUPS) {
      const group = el("section", "pvGroup"); group.appendChild(el("h3", "heading", title));
      for (const key of keys) {
        const def = SETTINGS_UI.find((d) => d.key === key);
        const row = def && makeRow(def);
        if (row) group.appendChild(row);
      }
      side.appendChild(group);
    }
    const reset = el("button", "btn pvReset", "Reset positions"); reset.type = "button";
    reset.addEventListener("click", () => {
      window.tracker.setSettings({ lyricsOffsetX: 0, lyricsOffsetY: 0, haloX: 50, haloY: 36, queueX: 70, queueY: 62, haloWinX: -1, haloWinY: -1, queueWinX: -1, queueWinY: -1 });
    });
    side.appendChild(reset);
    body.append(wrapEl, side);
    rootEl.append(top, body);
    document.body.appendChild(rootEl);

    queueView = window.MiniQueueView.create(queueEl, () => {});
    halo = window.HaloDraw.create();
    screen.addEventListener("pointerdown", onDown);
    screen.addEventListener("pointermove", onMove);
    screen.addEventListener("pointerup", onUp);
    screen.addEventListener("pointercancel", onUp);
    screen.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", fit);
    document.addEventListener("keydown", onKey, true);
  }

  function onKey(event) {
    if (event.key === "Escape" && rootEl?.classList.contains("open")) { event.stopPropagation(); closePreviewWindow(); }
  }

  // ------------------------------------------------------------ geometry + dragging
  function fit() {
    if (!rootEl || !wrapEl) return;
    const availW = wrapEl.clientWidth - 8, availH = wrapEl.clientHeight - 8;
    k = Math.max(.1, Math.min(availW / W(), availH / H()));
    screen.style.width = W() + "px"; screen.style.height = H() + "px";
    screen.style.transform = `scale(${k})`;
    screen.parentElement.style.width = Math.round(W() * k) + "px"; screen.parentElement.style.height = Math.round(H() * k) + "px";
  }
  const queueCentre = () => ({ x: W() * live("queueX") / 100, y: H() * live("queueY") / 100 });
  const lyricsCentre = () => { const sr = screen.getBoundingClientRect(), b = lyricsEl.getBoundingClientRect(); return { x: (b.left + b.width / 2 - sr.left) / k, y: (b.top + b.height / 2 - sr.top) / k }; };
  const haloCenter = () => ({ x: W() * live("haloX") / 100, y: H() * live("haloY") / 100, r: Math.min(W(), H()) * live("haloSize") / 100 });
  function toScreen(event) {
    const rect = screen.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / k, y: (event.clientY - rect.top) / k };
  }
  function onDown(event) {
    const p = toScreen(event);
    const h = haloCenter();
    const handle = event.target.closest(".pvHandle");
    if (handle) {
      const kind = handle.dataset.handle;
      const start = { halo: live("haloSize"), queue: live("queueSize"), lyrics: live("lyricsSize") }[kind];
      const origin = kind === "halo" ? { x: h.x, y: h.y } : kind === "queue" ? queueCentre() : lyricsCentre();
      drag = { kind: "size-" + kind, p, start, origin, d0: Math.max(8, Math.hypot(p.x - origin.x, p.y - origin.y)) };
    } else if (event.target.closest(".pvQueue")) {
      drag = { kind: "queue", p, x: live("queueX"), y: live("queueY") };
    } else if (Math.hypot(p.x - h.x, p.y - h.y) < h.r * 1.25 || (!event.target.closest(".pvLyrics") && Math.hypot(p.x - h.x, p.y - h.y) < h.r * 1.9)) {
      drag = { kind: "halo", p, x: live("haloX"), y: live("haloY") };
    } else if (event.target.closest(".pvLyrics")) {
      drag = { kind: "lyrics", p, x: live("lyricsOffsetX"), y: live("lyricsOffsetY") };
    } else return;
    screen.setPointerCapture(event.pointerId);
    screen.classList.add("is-dragging");
    event.preventDefault();
  }
  function onMove(event) {
    const p = toScreen(event);
    if (!drag) {
      const h = haloCenter();
      if (event.target.closest(".pvHandle")) { screen.style.cursor = "nwse-resize"; return; }
      const over = event.target.closest(".pvQueue") || event.target.closest(".pvLyrics") || Math.hypot(p.x - h.x, p.y - h.y) < h.r * 1.9;
      screen.style.cursor = over ? "grab" : "default";
      return;
    }
    const dx = p.x - drag.p.x, dy = p.y - drag.p.y;
    if (drag.kind.startsWith("size-")) {
      const ratio = Math.hypot(p.x - drag.origin.x, p.y - drag.origin.y) / drag.d0;
      if (drag.kind === "size-halo") push("haloSize", Math.round(clamp(drag.start * ratio, 6, 40)));
      else if (drag.kind === "size-queue") push("queueSize", Math.round(clamp(drag.start * ratio / 5, 12, 32)) * 5);
      else push("lyricsSize", Math.round(clamp(drag.start * ratio / 2, 9, 80)) * 2);
      refreshSyncers();
      return;
    }
    if (drag.kind === "halo") { push("haloX", Math.round(clamp(drag.x + dx / W() * 100, 0, 100))); push("haloY", Math.round(clamp(drag.y + dy / H() * 100, 0, 100))); }
    else if (drag.kind === "queue") {
      const qs = 340 * (live("queueSize") ?? 100) / 100, hx = Math.min(48, qs * .875 / W() * 100), hy = Math.min(48, qs * .5 / H() * 100);
      push("queueX", Math.round(clamp(drag.x + dx / W() * 100, hx, 100 - hx))); push("queueY", Math.round(clamp(drag.y + dy / H() * 100, hy, 100 - hy)));
    }
    else { const s = stageSize(); push("lyricsOffsetX", Math.round(clamp(drag.x + dx / s.w * 100, -40, 40))); push("lyricsOffsetY", Math.round(clamp(drag.y + dy / s.h * 100, -40, 40))); }
    refreshSyncers();
  }
  function onUp() { if (!drag) return; drag = null; screen.classList.remove("is-dragging"); flush(); }
  function onWheel(event) {
    const p = toScreen(event), h = haloCenter();
    if (Math.hypot(p.x - h.x, p.y - h.y) > h.r * 1.9) return;
    event.preventDefault();
    push("haloSize", clamp(Math.round(live("haloSize") - Math.sign(event.deltaY)), 6, 40));
    refreshSyncers();
  }

  // ------------------------------------------------------------ painting
  function rgbOf(name, fallback) { return (document.documentElement.style.getPropertyValue(name) || fallback).trim(); }
  function currentArtwork() { return (typeof trackerLiveNow !== "undefined" && trackerLiveNow?.artwork) || (typeof lastArtwork !== "undefined" ? lastArtwork : "") || ""; }

  function demoItems() {
    const tile = (a, b) => "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='80' height='80'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${a}'/><stop offset='1' stop-color='${b}'/></linearGradient></defs><rect width='80' height='80' fill='url(#g)'/></svg>`);
    const colours = [["#ff7a90", "#7a5cff"], ["#35d0ba", "#2b6cff"], ["#ffcf5c", "#ff5c8a"], ["#7aa2ff", "#b25cff"], ["#5cffb0", "#2b8cff"], ["#ff9a5c", "#ff4d6d"], ["#b0ff5c", "#35d0ba"], ["#ff5cf0", "#5c7aff"]];
    return colours.map(([a, b], i) => ({ uri: "demo:" + i, title: ["Neon Harbor", "Low Tide", "Glass Hours", "Night Drive", "Afterimage", "Soft Static", "Paper Moon", "Last Light"][i], artist: "Sample", image: tile(a, b) }));
  }

  function rebuildBackdrop() {
    const style = live("backdrop") ? live("backdropStyle") : "off";
    const url = currentArtwork();
    const key = style + "|" + url + "|" + (settings.lyricsCustomBackground || "");
    if (key === bdKey) return;
    bdKey = key;
    bdBox.replaceChildren();
    const wrap = el("div", "bdw in");
    const u = url ? 'url("' + String(url).replace(/"/g, "%22") + '")' : "";
    if (style === "off" || style === "black") wrap.classList.add("blackBackdrop");
    else if (style === "custom") { const d = el("div", "customBd"); d.style.backgroundImage = settings.lyricsCustomBackground ? 'url("' + settings.lyricsCustomBackground + '")' : u; wrap.appendChild(d); }
    else if (style === "album" || style === "canvas") { const d = el("div", "alb"); d.style.backgroundImage = u; wrap.appendChild(d); }
    else if (style === "liquid" || style === "warp") {
      wrap.classList.add("liveBd", "live-" + style);
      const base = el("div", "bd liveBase"); base.style.backgroundImage = u; wrap.appendChild(base);
      bdBox.appendChild(wrap);
      window.BackdropLive?.mount(wrap, style, url);
      return;
    } else { const d = el("div", "bd"); d.style.backgroundImage = u; wrap.appendChild(d); }
    bdBox.appendChild(wrap);
  }

  function paint(now) {
    if (!rootEl?.classList.contains("open")) return;
    raf = requestAnimationFrame(paint);
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    rebuildBackdrop();
    const glow = rgbOf("--glow", "255, 120, 140");
    screen.style.setProperty("--glow", glow); screen.style.setProperty("--glow2", rgbOf("--glow2", "120, 160, 255"));
    screen.style.setProperty("--bdop", String((live("backdropOpacity") ?? 60) / 100));
    screen.style.setProperty("--live-bd", String((live("backdropLive") ?? 70) / 100));

    // screen glow (approximation of the edge light)
    const on = !!live("glow");
    const th = 14 + (live("glowThickness") ?? 100) * .55, st = (live("glowStrength") ?? 100) / 100;
    glowEl.style.opacity = on ? String(.25 + st * .6) : "0";
    glowEl.style.boxShadow = `inset 0 0 ${th * 2.2}px ${th * .5}px rgba(${glow}, .85), inset 0 0 ${th * .6}px rgba(${glow}, 1)`;

    // lyric box
    const size = clamp((live("lyricsSize") ?? 72) * .56, 26, 78);
    const s = stageSize();
    lyricsEl.style.fontFamily = FONTS[live("lyricsFont")] || FONTS.sans;
    lyricsEl.style.fontSize = size + "px";
    lyricsEl.style.width = Math.min(W() * .78, 1180) + "px";
    lyricsEl.style.textAlign = settings.lyricsAlign === "left" ? "left" : "center";
    lyricsEl.style.left = (W() / 2 + s.w * live("lyricsOffsetX") / 100) + "px";
    lyricsEl.style.top = (H() * .56 + s.h * live("lyricsOffsetY") / 100) + "px";
    lyricsEl.dataset.layout = live("lyricsLayout") || "";

    // halo ring
    const url = currentArtwork();
    if (url !== artUrl) { artUrl = url; art = null; if (url) { const img = new Image(); img.onload = () => { if (artUrl === url) art = img; }; img.src = url; } }
    if (canvas.width !== W() || canvas.height !== H()) { canvas.width = W(); canvas.height = H(); }
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const h = haloCenter();
    const enabled = !!live("haloEnabled");
    canvas.style.opacity = enabled ? "1" : ".28";
    const sig = window.BackdropLive ? window.BackdropLive.signals(now / 1000) : { bands: new Float32Array(48), flow: .2, pulse: 0, impact: 0, drop: 0, energy: 0 };
    halo.draw(ctx, canvas.width, canvas.height, 1, dt, {
      cx: h.x, cy: h.y, R: h.r, shape: live("haloShape") || "circle", k: (live("haloIntensity") ?? 70) / 100, cover: live("haloCover") !== false, art,
      glow: window.BackdropLive.colour("--glow", "255,120,140"), glow2: window.BackdropLive.colour("--glow2", "120,160,255"),
    }, sig);
    // the cut-out the lyrics get when "Keep lyrics off the ring" is on
    lyricsEl.style.webkitMaskImage = lyricsEl.style.maskImage = enabled && live("haloCutLyrics") !== false
      ? (() => { const r = h.r * (1.22 + .78 * (.35 + .9 * ((live("haloIntensity") ?? 70) / 100))) + 14; const box = lyricsEl.getBoundingClientRect(), sr = screen.getBoundingClientRect(); const cx = h.x - (box.left - sr.left) / k, cy = h.y - (box.top - sr.top) / k; return `radial-gradient(circle at ${cx}px ${cy}px, transparent ${r}px, #000 ${r + 18}px)`; })()
      : "none";

    // mini queue
    const live_q = typeof window.getMiniQueueState === "function" ? window.getMiniQueueState() : null;
    const items = live_q?.items?.length ? live_q.items : demoItems();
    queueEl.style.left = live("queueX") + "%"; queueEl.style.top = live("queueY") + "%";
    queueEl.style.setProperty("--mq-size", Math.round(340 * (live("queueSize") ?? 100) / 100) + "px");
    queueEl.style.opacity = live("queueEnabled") ? "1" : ".3";
    queueView.update({ items, index: live_q?.items?.length ? live_q.index : 1, playing: true, glow });

    // resize handles: one on the ring, one on the queue's corner, one on the lyric box's corner
    const place = (kind, x, y, visible) => {
      const hd = handles[kind]; if (!hd) return;
      hd.style.left = x + "px"; hd.style.top = y + "px";
      hd.style.setProperty("--k", String(k));
      hd.style.display = visible ? "block" : "none";
    };
    const d = h.r * 1.5 * Math.SQRT1_2;
    place("halo", h.x + d, h.y + d, enabled);
    const qs = 340 * (live("queueSize") ?? 100) / 100, qc = queueCentre();
    place("queue", qc.x + qs * .74, qc.y + qs * .5, !!live("queueEnabled"));
    const lb = lyricsEl.getBoundingClientRect(), sr2 = screen.getBoundingClientRect();
    place("lyrics", (lb.right - sr2.left) / k, (lb.bottom - sr2.top) / k, true);
  }

  function refreshSyncers() { for (const [key, fn] of Object.entries(syncers)) fn(live(key)); }

  window.openPreviewWindow = function openPreviewWindow() {
    if (!rootEl) build();
    rootEl.classList.add("open");
    bdKey = "";
    refreshSyncers();
    requestAnimationFrame(() => { fit(); last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); });
  };
  window.closePreviewWindow = function closePreviewWindow() {
    flush();
    rootEl?.classList.remove("open");
    cancelAnimationFrame(raf);
    bdBox?.replaceChildren(); bdKey = "";
  };
  window.onPreviewSettingsApplied = () => { if (rootEl?.classList.contains("open") && !drag) refreshSyncers(); };
})();
