// =====================================================================
// Live backgrounds: Liquid melt, Halo ring, Warp drive
// They read the same music signals as the rest of the app (--sync-pulse,
// --sync-flow, --glow-motion-*) plus the 48-band spectrum from beat.js, and
// fall back to a gentle synthetic motion when no audio is being analysed.
// =====================================================================
(() => {
  const root = document.documentElement;
  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const num = (name, fallback = 0) => {
    const value = parseFloat(root.style.getPropertyValue(name));
    return Number.isFinite(value) ? value : fallback;
  };
  const colour = (name, fallback) => {
    const parts = String(root.style.getPropertyValue(name) || fallback).split(",").map((n) => Math.max(0, Math.min(255, parseFloat(n) || 0)));
    return parts.length >= 3 ? parts : [255, 255, 255];
  };
  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${Math.max(0, Math.min(1, a)).toFixed(3)})`;

  function signals(t) {
    const live = window.AfterglowSpectrum && performance.now() - window.AfterglowSpectrum.at < 400;
    const flow = num("--sync-flow", 0), pulse = num("--sync-pulse", 0);
    const impact = num("--glow-motion-impact", 0), drop = num("--glow-motion-drop", 0), energy = num("--glow-motion-energy", 0);
    const bands = new Float32Array(48);
    for (let i = 0; i < 48; i++) {
      bands[i] = live ? window.AfterglowSpectrum.bands[i]
        : Math.max(0, (.16 + .14 * Math.sin(t * 1.3 + i * .5) * Math.sin(t * .7 + i * .21)) * (.5 + flow));
    }
    return { live, flow, pulse, impact, drop, energy, bands, k: num("--live-bd", .7) };
  }

  function sizeCanvas(canvas) {
    const battery = document.body.dataset.performance === "battery";
    const dpr = Math.min(battery ? 1 : 1.5, window.devicePixelRatio || 1);
    const w = Math.max(2, Math.round(canvas.clientWidth * dpr)), h = Math.max(2, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    return { w, h, dpr };
  }

  function runLoop(canvas, draw) {
    const ctx = canvas.getContext("2d");
    let last = performance.now(), frame = 0, skip = false;
    const tick = (now) => {
      if (!canvas.isConnected) return;
      frame = requestAnimationFrame(tick);
      if (document.hidden) { last = now; return; }
      if (document.body.dataset.performance === "battery") { skip = !skip; if (skip) return; }
      const dt = Math.min(.1, (now - last) / 1000); last = now;
      const { w, h, dpr } = sizeCanvas(canvas);
      ctx.clearRect(0, 0, w, h);
      draw(ctx, w, h, dpr, now / 1000, dt);
    };
    if (reduced()) { const { w, h, dpr } = sizeCanvas(canvas); draw(ctx, w, h, dpr, 4, 0); return; }
    frame = requestAnimationFrame(tick);
  }

  // --------------------------------------------------------------- Warp drive
  function mountWarp(wrap) {
    const canvas = document.createElement("canvas");
    canvas.className = "liveCanvas";
    wrap.appendChild(canvas);
    const COUNT = 420;
    const stars = Array.from({ length: COUNT }, () => ({ a: Math.random() * Math.PI * 2, r: Math.pow(Math.random(), 1.6), v: .6 + Math.random() * .9, c: Math.random() }));
    let burst = 0, wasDrop = false;
    runLoop(canvas, (ctx, w, h, dpr, t, dt) => {
      const s = signals(t);
      const glow = colour("--glow", "255,120,140"), glow2 = colour("--glow2", "120,160,255");
      const cx = w / 2, cy = h * .42, reach = Math.hypot(w, h) * .56;
      const dropping = s.drop > .5;
      if (dropping && !wasDrop) burst = 1;
      wasDrop = dropping;
      burst = Math.max(0, burst - dt * .9);
      const speed = (.1 + s.flow * .55 + s.impact * .5 + burst * 2.6) * (.3 + s.k * 1.1);

      ctx.globalCompositeOperation = "lighter";
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, reach * (.22 + burst * .22));
      core.addColorStop(0, rgba(glow, (.16 + burst * .4 + s.pulse * .12) * s.k));
      core.addColorStop(1, rgba(glow2, 0));
      ctx.fillStyle = core; ctx.fillRect(0, 0, w, h);

      ctx.lineCap = "round";
      for (const star of stars) {
        const prev = star.r;
        star.r += (star.r * .9 + .012) * speed * star.v * dt * 3;
        if (star.r > 1.08) { star.r = .01 + Math.random() * .05; star.a = Math.random() * Math.PI * 2; star.v = .6 + Math.random() * .9; star.c = Math.random(); continue; }
        const x1 = cx + Math.cos(star.a) * star.r * reach, y1 = cy + Math.sin(star.a) * star.r * reach;
        const tail = Math.max(prev * .98, star.r - (.012 + star.r * (.25 + Math.min(1.6, speed) * .9)) * Math.min(1.4, star.v));
        const x0 = cx + Math.cos(star.a) * tail * reach, y0 = cy + Math.sin(star.a) * tail * reach;
        const c = star.c < .45 ? glow : star.c < .75 ? glow2 : [255, 255, 255];
        const a = Math.min(1, .25 + star.r * 1.6) * (.32 + .6 * Math.min(1, s.k + .2));
        ctx.strokeStyle = rgba(c, a);
        ctx.lineWidth = (.6 + star.r * 2.4) * dpr * (1 + burst * .8);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      }
    });
  }

  // -------------------------------------------------------------- Liquid melt
  // The cover is redrawn every frame as horizontal strips that slide on slow waves, so the
  // picture ripples and melts like paint in water instead of just being blurred. Bass deepens the waves.
  function mountLiquid(wrap, url) {
    const canvas = document.createElement("canvas");
    canvas.className = "liveCanvas liquidCanvas";
    wrap.appendChild(canvas);
    const art = new Image();
    let ready = false;
    art.onload = () => { ready = true; };
    art.src = url;
    const buffer = document.createElement("canvas");
    buffer.width = 256; buffer.height = 160;
    const bctx = buffer.getContext("2d");
    let swell = 0;
    runLoop(canvas, (ctx, w, h, dpr, t, dt) => {
      const s = signals(t);
      const glow = colour("--glow", "255,120,140"), glow2 = colour("--glow2", "120,160,255");
      swell += ((s.energy * .8 + s.pulse * .6 + s.drop) - swell) * Math.min(1, dt * 6);
      const BW = buffer.width, BH = buffer.height;
      bctx.globalCompositeOperation = "source-over";
      bctx.fillStyle = "#05050a"; bctx.fillRect(0, 0, BW, BH);
      if (ready) {
        const zoom = 1.9 + Math.sin(t * .11) * .25;
        const side = Math.max(BW, BH) * zoom;
        const panX = Math.sin(t * .07) * side * .12, panY = Math.cos(t * .05) * side * .12;
        const amp = (7 + swell * 16) * (.4 + s.k * .9);
        const rows = 80, rowH = BH / rows;
        for (let r = 0; r < rows; r++) {
          const y = r * rowH;
          const wave = Math.sin(y * .045 + t * .8) + .6 * Math.sin(y * .11 - t * 1.25) + .35 * Math.sin(y * .23 + t * 2.1);
          const shift = wave * amp;
          const syTop = (y / BH) * art.naturalHeight / zoom + art.naturalHeight * (.5 - .5 / zoom) + (panY / side) * art.naturalHeight;
          const sx = art.naturalWidth * (.5 - .5 / zoom) + (panX / side) * art.naturalWidth;
          bctx.drawImage(art, sx, syTop, art.naturalWidth / zoom, Math.max(1, art.naturalHeight / zoom * (rowH / BH) * 1.15), shift - 8, y, BW + 16, rowH + 1);
        }
      }
      // slow colour-matched pools of light that swell with the music
      bctx.globalCompositeOperation = "screen";
      [[.25 + Math.sin(t * .13) * .12, .3 + Math.cos(t * .17) * .15, glow], [.75 + Math.cos(t * .11) * .12, .7 + Math.sin(t * .15) * .12, glow2]].forEach(([fx, fy, c]) => {
        const g = bctx.createRadialGradient(fx * BW, fy * BH, 0, fx * BW, fy * BH, BH * (.55 + swell * .2));
        g.addColorStop(0, rgba(c, .3 * s.k)); g.addColorStop(1, rgba(c, 0));
        bctx.fillStyle = g; bctx.fillRect(0, 0, BW, BH);
      });
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
      ctx.drawImage(buffer, 0, 0, w, h);
    });
  }

  window.BackdropLive = {
    signals, colour,
    mount(wrap, kind, url) {
      if (kind === "warp") mountWarp(wrap);
      else if (kind === "liquid") mountLiquid(wrap, url);
    },
  };
})();
