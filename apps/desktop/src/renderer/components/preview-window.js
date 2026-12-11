// =====================================================================
// Preview window (opened from Settings > Preview).
// A live miniature of the screen: backdrop, screen glow, lyric box and mini queue.
// Drag the lyric box, the ring and the queue to place them; every change applies to the real app.
// =====================================================================
(() => {
  const GROUPS = [
    ["Background", ["backdrop", "backdropStyle", "backdropOpacity", "backdropLive"]],
    ["Screen glow", ["glow", "glowStyle", "glowStrength", "glowThickness"]],
    ["Lyrics", ["lyricsLayout", "lyricsFont", "lyricsSize", "lyricsOffsetX", "lyricsOffsetY"]],
    ["Floating Halo ring", ["haloOutside", "haloShape", "haloIntensity", "haloCover", "haloOutsideSize"]],
    ["Mini queue", ["queueEnabled", "queueSize", "queueOutside", "queueOutsideSize"]],
    ["Floating lyrics", ["lyricsOutside", "lyricsOutsideBg", "lyricsOutsideBgOpacity", "lyricsOutsideFont", "lyricsOutsideWidth", "lyricsOutsideHeight", "lyricsOutsideTextColor", "lyricsOutsideAccentColor", "lyricsOutsideAccentAuto", "lyricsOutsideBgColor"]],
  ];
  const SAMPLE = ["we keep driving where the signals go", "hold the static, let it glow", "say my name before", "the morning breaks"];
  const FONTS = { sans: 'ui-sans-serif, system-ui, -apple-system, sans-serif', serif: 'ui-serif, Georgia, "Times New Roman", serif', round: 'ui-rounded, "SF Pro Rounded", system-ui, sans-serif' };
  const el = (tag, className, text) => { const n = document.createElement(tag); if (className) n.className = className; if (text != null) n.textContent = text; return n; };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  let rootEl = null, screen = null, bdBox = null, glowEl = null, lyricsEl = null, queueEl = null, queueView = null, wrapEl = null;
  let raf = 0, k = 1, last = 0, bdKey = "", art = null, artUrl = "";
  let drag = null, pending = {}, pendingTimer = 0;
  const handles = {};
  const syncers = {};

  const W = () => window.innerWidth, H = () => window.innerHeight;
  const stageSize = () => { const s = $("stage"); return { w: s?.clientWidth || W(), h: s?.clientHeight || H() * .78 }; };
  const FALLBACK = { haloIntensity: 70, lyricsOffsetX: 0, lyricsOffsetY: 0, queueSize: 100, queueCorner: "bottom-right",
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
    const heading = el("div"); heading.append(el("h2", "", "Preview"), el("div", "sub", "A live miniature of your screen. Drag the lyric box to place it, drag the mini queue to another corner, and use the round handles to resize. Changes apply to Afterglow straight away."));
    const done = el("button", "btn pvDone", "Done"); done.type = "button"; done.addEventListener("click", closePreviewWindow);
    top.append(heading, done);
    const body = el("div", "pvBody");
    wrapEl = el("div", "pvStageWrap");
    const frame = el("div", "pvFrame");
    screen = el("div", "pvScreen");
    bdBox = el("div", "pvBackdropBox");
    glowEl = el("div", "pvGlow");
    lyricsEl = el("div", "pvLyrics");
    SAMPLE.forEach((text, i) => lyricsEl.appendChild(el("div", "pvLine" + (i === 2 ? " is-active" : ""), text)));
    queueEl = el("div", "pvQueue");
    screen.append(bdBox, glowEl, lyricsEl, queueEl);
    for (const kind of ["queue", "lyrics"]) {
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
      window.tracker.setSettings({ lyricsOffsetX: 0, lyricsOffsetY: 0, queueCorner: "bottom-right", haloWinX: -1, haloWinY: -1, queueWinX: -1, queueWinY: -1 });
    });
    side.appendChild(reset);
    body.append(wrapEl, side);
    rootEl.append(top, body);
    document.body.appendChild(rootEl);

    queueView = window.MiniQueueView.create(queueEl, () => {});
    screen.addEventListener("pointerdown", onDown);
    screen.addEventListener("pointermove", onMove);
    screen.addEventListener("pointerup", onUp);
    screen.addEventListener("pointercancel", onUp);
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
  // The queue box (1.75 x as wide as it is tall) sits in the chosen corner, 24px in from the edges.
  const queueBox = () => {
    const hgt = 340 * (live("queueSize") ?? 100) / 100, wid = hgt * 1.75, corner = live("queueCorner") || "bottom-right";
    const left = corner.endsWith("left") ? 24 : W() - 24 - wid, top = corner.startsWith("top") ? 64 : H() - 24 - hgt;
    return { left, top, w: wid, h: hgt, corner };
  };
  const queueCentre = () => { const b = queueBox(); return { x: b.left + b.w / 2, y: b.top + b.h / 2 }; };
  const nearestCorner = (p) => (p.y < H() / 2 ? "top-" : "bottom-") + (p.x < W() / 2 ? "left" : "right");
  const lyricsCentre = () => { const sr = screen.getBoundingClientRect(), b = lyricsEl.getBoundingClientRect(); return { x: (b.left + b.width / 2 - sr.left) / k, y: (b.top + b.height / 2 - sr.top) / k }; };
  function toScreen(event) {
    const rect = screen.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / k, y: (event.clientY - rect.top) / k };
  }
  function onDown(event) {
    const p = toScreen(event);
    const handle = event.target.closest(".pvHandle");
    if (handle) {
      const kind = handle.dataset.handle;
      const start = { queue: live("queueSize"), lyrics: live("lyricsSize") }[kind];
      const origin = kind === "queue" ? queueCentre() : lyricsCentre();
      drag = { kind: "size-" + kind, p, start, origin, d0: Math.max(8, Math.hypot(p.x - origin.x, p.y - origin.y)) };
    } else if (event.target.closest(".pvQueue")) {
      drag = { kind: "queue", p };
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
      if (event.target.closest(".pvHandle")) { screen.style.cursor = "nwse-resize"; return; }
      const over = event.target.closest(".pvQueue") || event.target.closest(".pvLyrics");
      screen.style.cursor = over ? "grab" : "default";
      return;
    }
    const dx = p.x - drag.p.x, dy = p.y - drag.p.y;
    if (drag.kind.startsWith("size-")) {
      const ratio = Math.hypot(p.x - drag.origin.x, p.y - drag.origin.y) / drag.d0;
      if (drag.kind === "size-queue") push("queueSize", Math.round(clamp(drag.start * ratio / 5, 12, 32)) * 5);
      else push("lyricsSize", Math.round(clamp(drag.start * ratio / 2, 9, 80)) * 2);
      refreshSyncers();
      return;
    }
    if (drag.kind === "queue") {
      // the queue snaps to whichever corner the pointer is nearest
      const corner = nearestCorner(p);
      if (corner !== live("queueCorner")) push("queueCorner", corner);
    }
    else { const s = stageSize(); push("lyricsOffsetX", Math.round(clamp(drag.x + dx / s.w * 100, -40, 40))); push("lyricsOffsetY", Math.round(clamp(drag.y + dy / s.h * 100, -40, 40))); }
    refreshSyncers();
  }
  function onUp() { if (!drag) return; drag = null; screen.classList.remove("is-dragging"); flush(); }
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
    else if (style === "liquid" || style === "pearl" || style === "water" || style === "visualiser" || style === "glitch" || style === "warp") {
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

    lyricsEl.style.webkitMaskImage = lyricsEl.style.maskImage = "none";

    // mini queue
    const live_q = typeof window.getMiniQueueState === "function" ? window.getMiniQueueState() : null;
    const items = live_q?.items?.length ? live_q.items : demoItems();
    const qb = queueBox();
    queueEl.style.left = qb.left + "px"; queueEl.style.top = qb.top + "px";
    queueEl.style.setProperty("--mq-size", Math.round(qb.h) + "px");
    queueView.setSide(qb.corner.endsWith("right") ? "right" : "left");
    queueView.setStyle(live("queueStyle") || "rays");
    queueEl.style.opacity = live("queueEnabled") ? "1" : ".3";
    queueView.update({ items, index: live_q?.items?.length ? live_q.index : 1, playing: true, glow });

    // resize handles: one on the queue's inner corner, one on the lyric box's corner
    const place = (kind, x, y, visible) => {
      const hd = handles[kind]; if (!hd) return;
      hd.style.left = x + "px"; hd.style.top = y + "px";
      hd.style.setProperty("--k", String(k));
      hd.style.display = visible ? "block" : "none";
    };
    place("queue", qb.corner.endsWith("left") ? qb.left + qb.w : qb.left, qb.corner.startsWith("top") ? qb.top + qb.h : qb.top, !!live("queueEnabled"));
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
