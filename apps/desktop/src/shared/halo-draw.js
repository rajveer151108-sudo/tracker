// Halo ring drawing shared by the in-app layer and the floating window outside Afterglow.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.HaloDraw = api;
})(typeof window !== "undefined" ? window : globalThis, function createHaloDraw() {
  const TAU = Math.PI * 2;
  const SHAPES = ["circle", "squircle", "hexagon", "diamond", "flower"];

  // Distance from the centre to the outline at angle `a`, as a multiple of the base radius.
  function shapeRadius(shape, a) {
    const c = Math.cos(a), s = Math.sin(a);
    switch (shape) {
      case "squircle": return 1.12 / Math.pow(Math.pow(Math.abs(c), 4) + Math.pow(Math.abs(s), 4), .25);
      case "diamond": return 1.2 / (Math.abs(c) + Math.abs(s));
      case "hexagon": {
        const sector = Math.PI / 3;
        const local = ((a % sector) + sector) % sector - sector / 2;
        return 1.07 * Math.cos(sector / 2) / Math.cos(local);
      }
      case "flower": return 1 + .13 * Math.cos(a * 6);
      default: return 1;
    }
  }

  function outlinePath(ctx, shape, cx, cy, R, steps = 120) {
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * TAU;
      const r = R * shapeRadius(shape, a);
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${Math.max(0, Math.min(1, a)).toFixed(3)})`;

  function create() {
    const ripples = [];
    let spin = 0, wasHit = false, smoothPulse = 0;
    const BARS = 132;

    // cfg: { cx, cy, R, shape, k (0..1), cover (bool), art (image|null), glow, glow2 }
    // sig: { bands (48), pulse, impact, drop, energy, flow }
    function draw(ctx, w, h, dpr, dt, cfg, sig) {
      const { cx, cy, R: baseR, shape, k, glow, glow2 } = cfg;
      smoothPulse += (sig.pulse - smoothPulse) * Math.min(1, dt * 14);
      const R = baseR * (1 + smoothPulse * .05 + sig.drop * .05);
      spin += dt * (.05 + sig.flow * .22);

      const hit = sig.impact > .55;
      if (hit && !wasHit) ripples.push({ age: 0, power: Math.min(1, .5 + sig.impact * .5) });
      wasHit = hit;
      for (let i = ripples.length - 1; i >= 0; i--) { ripples[i].age += dt; if (ripples[i].age > 1.5) ripples.splice(i, 1); }

      // Floating windows sit on any desktop, so they use normal blending (additive light vanishes on a
      // bright wallpaper). No dark backing: the ring should float with no shadow or outline around it.
      ctx.globalCompositeOperation = cfg.window ? "source-over" : "lighter";
      if (!cfg.window) {
        const halo = ctx.createRadialGradient(cx, cy, R * .7, cx, cy, R * 2.6);
        halo.addColorStop(0, rgba(glow, .34 * k));
        halo.addColorStop(.45, rgba(glow2, .1 * k));
        halo.addColorStop(1, rgba(glow2, 0));
        ctx.fillStyle = halo;
        ctx.fillRect(cx - R * 2.7, cy - R * 2.7, R * 5.4, R * 5.4);
      }

      ripples.forEach((r) => {
        const p = r.age / 1.5;
        ctx.strokeStyle = rgba(glow, (1 - p) * .38 * r.power * k);
        ctx.lineWidth = Math.max(1, (3 - p * 2) * dpr);
        outlinePath(ctx, shape, cx, cy, R * (1.12 + p * 1.5), 90);
        ctx.stroke();
      });

      ctx.lineCap = "round";
      for (let i = 0; i < BARS; i++) {
        const half = BARS / 2, m = i < half ? i : BARS - 1 - i;
        const band = Math.min(47, Math.floor((m / half) * 47));
        const level = Math.min(1, (sig.bands[band] || 0) * (1.1 + sig.energy * .4));
        const angle = (i / BARS) * TAU - Math.PI / 2;
        const edge = R * shapeRadius(shape, angle) * 1.1 + smoothPulse * R * .05;
        const len = R * (.04 + level * .78 * (.35 + k * .9));
        const dx = Math.cos(angle), dy = Math.sin(angle);
        const x0 = cx + dx * edge, y0 = cy + dy * edge, x1 = cx + dx * (edge + len), y1 = cy + dy * (edge + len);
        const core = Math.max(1.4, R * .028);
        ctx.lineWidth = core * 2.6;
        // the ring uses both album colours, a few lines in one and then a few in the other (no blending)
        const barColour = Math.floor(m / 2) % 2 === 0 ? glow : glow2;
        // floating lines use deeper shades of the colours; the white core becomes a lighter tint of the same colour
        const edge2 = cfg.window ? barColour.map((v) => v * .72) : barColour;
        ctx.strokeStyle = rgba(edge2, cfg.window ? .85 + level * .15 : .1 + level * .2);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        ctx.lineWidth = core;
        const coreColour = cfg.window ? barColour.map((v) => v * .75 + 255 * .25) : [255, 255, 255];
        ctx.strokeStyle = rgba(coreColour, (cfg.window ? .7 + level * .25 : .34 + level * .6) * Math.min(1, .35 + k));
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      }

      ctx.globalCompositeOperation = "source-over";
      if (cfg.cover !== false) {
        ctx.save();
        outlinePath(ctx, shape, cx, cy, R);
        ctx.clip();
        if (cfg.art) {
          ctx.translate(cx, cy); ctx.rotate(spin);
          ctx.drawImage(cfg.art, -R * 1.45, -R * 1.45, R * 2.9, R * 2.9);
        } else {
          ctx.fillStyle = rgba(glow, .4); ctx.fillRect(cx - R * 1.5, cy - R * 1.5, R * 3, R * 3);
        }
        ctx.restore();
        const shade = ctx.createRadialGradient(cx - R * .35, cy - R * .4, R * .1, cx, cy, R * 1.1);
        shade.addColorStop(0, "rgba(255,255,255,.14)");
        shade.addColorStop(.55, "rgba(0,0,0,0)");
        shade.addColorStop(1, cfg.window ? "rgba(0,0,0,0)" : "rgba(0,0,0,.55)");
        ctx.fillStyle = shade; outlinePath(ctx, shape, cx, cy, R); ctx.fill();
      }
      if (!cfg.window) {
        ctx.strokeStyle = rgba([255, 255, 255], .26);
        ctx.lineWidth = Math.max(1, dpr);
        outlinePath(ctx, shape, cx, cy, R);
        ctx.stroke();
      }
    }
    return { draw };
  }

  return { SHAPES, shapeRadius, outlinePath, create };
});
