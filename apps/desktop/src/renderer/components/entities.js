// =====================================================================
// Entities: Halo ring and mini queue.
// Both live inside the lyrics view, and each can also float in its own window
// outside Afterglow. They are independent of the background style.
// =====================================================================
(() => {
  const haloCanvas = $("haloLayer");
  const mqBox = $("miniQueue");
  if (!haloCanvas || !mqBox) return;
  const halo = window.HaloDraw.create();
  const mq = window.MiniQueueView.create(mqBox, (action, index) => handleQueueAction(action, index));
  const ctx = haloCanvas.getContext("2d");
  const live = () => window.BackdropLive;

  // ---------------------------------------------------------------- settings -> layout
  function haloGeometry() {
    const w = window.innerWidth, h = window.innerHeight;
    const R = Math.min(w, h) * (settings.haloSize || 16) / 100;
    return { w, h, cx: w * (settings.haloX ?? 50) / 100, cy: h * (settings.haloY ?? 36) / 100, R };
  }

  function applyLayout() {
    const body = document.body;
    const haloOn = !!settings.haloEnabled;
    body.classList.toggle("halo-on", haloOn);
    body.classList.toggle("queue-on", !!settings.queueEnabled);
    // Lyrics never run over the ring: the area it covers is cut out of the lyric stage.
    const stage = $("stage");
    const cut = haloOn && settings.haloCutLyrics !== false && document.body.dataset.view === "lyrics";
    body.classList.toggle("halo-cut", cut);
    if (cut && stage) {
      const g = haloGeometry();
      const rect = stage.getBoundingClientRect();
      const k = (settings.haloIntensity ?? 70) / 100;
      const r = g.R * (1.22 + .78 * (.35 + .9 * k)) + 14;   // the cover plus the tallest bars
      document.documentElement.style.setProperty("--halo-hole",
        `radial-gradient(circle at ${(g.cx - rect.left).toFixed(1)}px ${(g.cy - rect.top).toFixed(1)}px, transparent ${r.toFixed(1)}px, #000 ${(r + 18).toFixed(1)}px)`);
    }
    // Lyric box position (set in Preview or Settings).
    const ox = settings.lyricsOffsetX || 0, oy = settings.lyricsOffsetY || 0;
    body.classList.toggle("lyrics-offset", !!(ox || oy));
    if (stage) {
      document.documentElement.style.setProperty("--lyr-ox", (stage.clientWidth * ox / 100).toFixed(1) + "px");
      document.documentElement.style.setProperty("--lyr-oy", (stage.clientHeight * oy / 100).toFixed(1) + "px");
    }
    // Mini queue
    mqBox.style.left = (settings.queueX ?? 70) + "%";
    mqBox.style.top = (settings.queueY ?? 62) + "%";
    mqBox.style.setProperty("--mq-size", Math.round(340 * (settings.queueSize || 100) / 100) + "px");
    if (settings.queueEnabled || settings.queueOutside) ensureQueue();
  }
  window.onEntitySettingsApplied = applyLayout;
  window.addEventListener("resize", applyLayout);
  new MutationObserver(applyLayout).observe(document.body, { attributes: true, attributeFilter: ["data-view"] });

  // ---------------------------------------------------------------- halo drawing
  let art = null, artUrl = "";
  function currentArtwork() { return (typeof trackerLiveNow !== "undefined" && trackerLiveNow?.artwork) || (typeof lastArtwork !== "undefined" ? lastArtwork : "") || ""; }
  function ensureArt() {
    const url = currentArtwork();
    if (url === artUrl) return;
    artUrl = url; art = null;
    if (!url) return;
    const image = new Image();
    image.onload = () => { if (artUrl === url) art = image; };
    image.src = url;
  }

  let lastFrame = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - lastFrame) / 1000); lastFrame = now;
    if (document.hidden) return;
    const insideHalo = document.body.classList.contains("halo-on") && document.body.dataset.view === "lyrics";
    if (!insideHalo) return;
    const t = now / 1000;
    const sig = live().signals(t);
    if (insideHalo) {
      const dpr = Math.min(document.body.dataset.performance === "battery" ? 1 : 1.5, window.devicePixelRatio || 1);
      const w = Math.round(haloCanvas.clientWidth * dpr), h = Math.round(haloCanvas.clientHeight * dpr);
      if (haloCanvas.width !== w || haloCanvas.height !== h) { haloCanvas.width = w; haloCanvas.height = h; }
      ctx.clearRect(0, 0, w, h);
      ensureArt();
      const g = haloGeometry();
      halo.draw(ctx, w, h, dpr, dt, {
        cx: g.cx * dpr, cy: g.cy * dpr, R: g.R * dpr, shape: settings.haloShape || "circle", k: (settings.haloIntensity ?? 70) / 100,
        cover: settings.haloCover !== false, art, glow: live().colour("--glow", "255,120,140"), glow2: live().colour("--glow2", "120,160,255"),
      }, sig);
    }
  }
  // Floating windows are fed from a timer so they keep moving even when Afterglow's own window is hidden.
  setInterval(() => {
    if (!settings.haloOutside) return;
    const sig = live().signals(performance.now() / 1000);
    ensureArt();
    window.tracker.sendEntitySignal({
      bands: Array.from(sig.bands, (v) => Math.round(v * 100) / 100),
      flow: +sig.flow.toFixed(3), pulse: +sig.pulse.toFixed(3), impact: +sig.impact.toFixed(3), drop: +sig.drop.toFixed(3), energy: +sig.energy.toFixed(3),
      glow: live().colour("--glow", "255,120,140"), glow2: live().colour("--glow2", "120,160,255"), art: artUrl,
    });
  }, 33);
  requestAnimationFrame(frame);

  // ---------------------------------------------------------------- floating lyrics
  // Sent when the line changes and about once a second after that, so the window can re-sync its own clock.
  let lyricsKey = "", lyricsSentAt = 0;
  setInterval(() => {
    if (!settings.lyricsOutside || typeof window.floatingLyricsSnapshot !== "function") return;
    const snap = window.floatingLyricsSnapshot();
    const key = [snap.track, snap.idx, snap.cur?.text, snap.playing, snap.idle].join("|");
    const now = Date.now();
    if (key === lyricsKey && now - lyricsSentAt < 1000) return;
    lyricsKey = key; lyricsSentAt = now;
    ensureArt();
    window.tracker.sendEntityLyrics({ ...snap, art: artUrl, glow: live().colour("--glow", "255,120,140"), glow2: live().colour("--glow2", "120,160,255") });
  }, 100);
  // Send the current line straight away when the window is first opened.
  const resendLyrics = () => { lyricsKey = ""; };
  window.tracker.onEntityNeedsState?.(resendLyrics);

  // Right-click menus on the floating windows open these panels.
  window.tracker.onOpenPanel?.((which) => {
    if (which === "preview") { if (typeof openPreviewWindow === "function") openPreviewWindow(); }
    else if (typeof openSettings === "function") openSettings();
  });

  // ---------------------------------------------------------------- mini queue
  const State = window.MiniQueueState;
  let snapshot = null, played = [], lastTrack = null, building = false, rebuildTimer = null, queueStarted = false;

  const glowString = () => String(document.documentElement.style.getPropertyValue("--glow") || "255, 120, 140");
  function queueState() {
    return { items: snapshot?.items || [], index: snapshot?.index || 0, playing: trackerLiveNow?.state === "playing", glow: glowString() };
  }
  window.getMiniQueueState = queueState;
  function renderQueue() {
    const state = queueState();
    mq.update(state);
    if (settings.queueOutside) window.tracker.sendEntityQueue(state);
  }
  function nowTrack() {
    const np = trackerLiveNow;
    if (!np?.uri) return null;
    return { uri: np.uri, title: np.title || "Unknown track", artist: np.artist || "", image: np.artwork || "" };
  }
  async function rebuild() {
    if (building) return;
    building = true;
    try {
      const response = await window.tracker.spApi("/me/player/queue").catch(() => null);
      const current = (response?.ok && queueTrackFrom(response.data?.currently_playing)) || nowTrack();
      const upcoming = response?.ok ? (response.data?.queue || []).map(queueTrackFrom).filter(Boolean) : [];
      const built = State.buildSnapshot(played, current, upcoming);
      if (built) snapshot = built;
    } finally { building = false; renderQueue(); }
  }
  function ensureQueue() {
    if (!queueStarted) { queueStarted = true; rebuild(); }
  }
  setInterval(() => {
    const np = nowTrack();
    if (!np) return;
    if (!settings.queueEnabled && !settings.queueOutside) { lastTrack = np; return; }
    if (lastTrack && lastTrack.uri !== np.uri) {
      played = [...played.filter((t) => t.uri !== lastTrack.uri), lastTrack].slice(-6);
      const follow = State.follow(snapshot, np.uri);
      snapshot = follow.snapshot;
      if (follow.rebuild) { clearTimeout(rebuildTimer); rebuildTimer = setTimeout(rebuild, 700); }
      renderQueue();
    } else if (!snapshot) {
      rebuild();
    } else if (queueState().playing !== (mqBox.classList.contains("is-playing"))) {
      renderQueue();
    }
    lastTrack = np;
  }, 800);

  async function jumpTo(index) {
    const track = snapshot?.items[index];
    if (!track) return;
    const previous = snapshot;
    snapshot = State.select(snapshot, index);   // the list stays; only the marker moves
    renderQueue();
    const result = await playSpotifyUri(track.uri, null, { title: track.title, artist: track.artist });
    if (!result?.ok) {
      snapshot = previous; renderQueue();
      showToast("COULDN'T PLAY: " + (result?.error || "SPOTIFY DID NOT RESPOND"));
    } else setTimeout(() => poll(), 500);
  }
  async function handleQueueAction(action, index) {
    if (action === "jump") return jumpTo(index);
    if (action === "toggle") { control("playpause"); setTimeout(renderQueue, 500); return; }
    if (action === "refresh") { rebuild(); return; }
    const step = State.target(snapshot, action === "next" ? 1 : -1);
    if (step) return jumpTo(step.index);
    control(action === "next" ? "next" : "previous");
    clearTimeout(rebuildTimer); rebuildTimer = setTimeout(rebuild, 1400);
  }
  window.tracker.onEntityAction?.((message) => handleQueueAction(message?.action, message?.index));
  window.tracker.onEntityNeedsState?.(() => { renderQueue(); });

  // Drag the mini queue around inside the lyrics view (grab the CD or the title).
  let drag = null;
  mqBox.addEventListener("pointerdown", (event) => {
    if (!event.target.closest(".mq-cd")) return;
    drag = { moved: false, x: event.clientX, y: event.clientY, left: parseFloat(mqBox.style.left) || 70, top: parseFloat(mqBox.style.top) || 62 };
    mqBox.setPointerCapture(event.pointerId);
  });
  mqBox.addEventListener("pointermove", (event) => {
    if (!drag) return;
    if (Math.abs(event.clientX - drag.x) + Math.abs(event.clientY - drag.y) > 5) drag.moved = true;
    // keep the whole queue (disc and names) on screen
    const hx = Math.min(48, mqBox.offsetWidth / 2 / window.innerWidth * 100), hy = Math.min(48, mqBox.offsetHeight / 2 / window.innerHeight * 100);
    const x = Math.max(hx, Math.min(100 - hx, drag.left + (event.clientX - drag.x) / window.innerWidth * 100));
    const y = Math.max(hy, Math.min(100 - hy, drag.top + (event.clientY - drag.y) / window.innerHeight * 100));
    mqBox.style.left = x + "%"; mqBox.style.top = y + "%";
    drag.next = { x, y };
  });
  let swallowClick = false;
  mqBox.addEventListener("pointerup", () => {
    if (drag?.next && drag.moved) { swallowClick = true; window.tracker.setSettings({ queueX: Math.round(drag.next.x), queueY: Math.round(drag.next.y) }); }
    drag = null;
  });
  // A drag of the disc moves it; only a plain click plays or pauses.
  mqBox.addEventListener("click", (event) => { if (swallowClick) { event.stopPropagation(); event.preventDefault(); swallowClick = false; } }, true);
})();
