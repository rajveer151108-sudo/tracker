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

  // ---------------------------------------------------------------- Halo ring
  function mountHalo(wrap, url) {
    const canvas = document.createElement("canvas");
    canvas.className = "liveCanvas";
    wrap.appendChild(canvas);
    const art = new Image();
    let ready = false;
    art.onload = () => { ready = true; };
    art.src = url;
    const ripples = [];
    let spin = 0, wasHit = false, smoothPulse = 0;
    const BARS = 132;
    runLoop(canvas, (ctx, w, h, dpr, t, dt) => {
      const s = signals(t);
      const glow = colour("--glow", "255,120,140"), glow2 = colour("--glow2", "120,160,255");
      const cx = w / 2, cy = h * .36, base = Math.min(w, h) * .15;
      smoothPulse += (s.pulse - smoothPulse) * Math.min(1, dt * 14);
      const R = base * (1 + smoothPulse * .05 + s.drop * .05);
      spin += dt * (.05 + s.flow * .22);

      const hit = s.impact > .55;
      if (hit && !wasHit) ripples.push({ age: 0, power: Math.min(1, .5 + s.impact * .5) });
      wasHit = hit;
      for (let i = ripples.length - 1; i >= 0; i--) { ripples[i].age += dt; if (ripples[i].age > 1.5) ripples.splice(i, 1); }

      ctx.globalCompositeOperation = "lighter";
      const halo = ctx.createRadialGradient(cx, cy, R * .7, cx, cy, R * 2.6);
      halo.addColorStop(0, rgba(glow, .34 * s.k));
      halo.addColorStop(.45, rgba(glow2, .1 * s.k));
      halo.addColorStop(1, rgba(glow2, 0));
      ctx.fillStyle = halo; ctx.fillRect(0, 0, w, h);

      ripples.forEach((r) => {
        const p = r.age / 1.5;
        ctx.strokeStyle = rgba(glow, (1 - p) * .38 * r.power * s.k);
        ctx.lineWidth = Math.max(1, (3 - p * 2) * dpr);
        ctx.beginPath(); ctx.arc(cx, cy, R * (1.12 + p * 1.5), 0, Math.PI * 2); ctx.stroke();
      });

      ctx.lineCap = "round";
      for (let i = 0; i < BARS; i++) {
        const half = BARS / 2, m = i < half ? i : BARS - 1 - i;
        const band = Math.min(47, Math.floor((m / half) * 47));
        const level = Math.min(1, s.bands[band] * (1.1 + s.energy * .4));
        const angle = (i / BARS) * Math.PI * 2 - Math.PI / 2 + spin * .15;
        const r0 = R * 1.1 + smoothPulse * R * .05;
        const len = R * (.04 + level * .78 * (.35 + s.k * .9));
        const x0 = cx + Math.cos(angle) * r0, y0 = cy + Math.sin(angle) * r0;
        const x1 = cx + Math.cos(angle) * (r0 + len), y1 = cy + Math.sin(angle) * (r0 + len);
        ctx.lineWidth = Math.max(1.4, R * .028);
        ctx.strokeStyle = rgba(glow, .1 + level * .2); // soft glow underlay
        ctx.lineWidth *= 2.6;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        ctx.lineWidth = Math.max(1.4, R * .028);
        ctx.strokeStyle = rgba([255, 255, 255], (.34 + level * .6) * Math.min(1, .35 + s.k));
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      }

      // the planet: the cover turns slowly, shaded like a sphere
      ctx.globalCompositeOperation = "source-over";
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
      if (ready) {
        ctx.translate(cx, cy); ctx.rotate(spin);
        ctx.drawImage(art, -R * 1.18, -R * 1.18, R * 2.36, R * 2.36);
      } else {
        ctx.fillStyle = rgba(glow, .4); ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
      }
      ctx.restore();
      const shade = ctx.createRadialGradient(cx - R * .35, cy - R * .4, R * .1, cx, cy, R);
      shade.addColorStop(0, "rgba(255,255,255,.14)");
      shade.addColorStop(.55, "rgba(0,0,0,0)");
      shade.addColorStop(1, "rgba(0,0,0,.55)");
      ctx.fillStyle = shade; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = rgba([255, 255, 255], .26);
      ctx.lineWidth = Math.max(1, dpr); ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    });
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
  function mountLiquid(wrap, url) {
    const field = document.createElement("div");
    field.className = "liqField";
    const image = 'url("' + String(url).replace(/"/g, "%22") + '")';
    [["12% 18%", "a"], ["88% 24%", "b"], ["30% 86%", "c"], ["76% 80%", "d"]].forEach(([position, id]) => {
      const blob = document.createElement("div");
      blob.className = "liq liq-" + id;
      blob.style.backgroundImage = image;
      blob.style.backgroundPosition = position;
      field.appendChild(blob);
    });
    wrap.appendChild(field);
  }

  window.BackdropLive = {
    mount(wrap, kind, url) {
      if (kind === "halo") mountHalo(wrap, url);
      else if (kind === "warp") mountWarp(wrap);
      else if (kind === "liquid") mountLiquid(wrap, url);
    },
  };
})();
