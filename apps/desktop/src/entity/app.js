// Floating Halo ring / mini queue window (outside Afterglow).
(() => {
  const kind = new URLSearchParams(location.search).get("kind") === "queue" ? "queue" : "halo";
  document.body.dataset.kind = kind;
  const num = (value, fallback) => (Number.isFinite(value) ? value : fallback);

  if (kind === "queue") {
    const box = document.getElementById("entityQueue");
    box.hidden = false;
    const view = window.MiniQueueView.create(box, (action, index) => window.entity.action(action, index));
    const fit = () => box.style.setProperty("--mq-size", Math.min(window.innerWidth, window.innerHeight) + "px");
    fit(); window.addEventListener("resize", fit);
    window.entity.onQueue((state) => view.update(state));
    return;
  }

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
    const bands = fresh ? sig.bands : sig.bands.map((_, i) => Math.max(0, .14 + .12 * Math.sin(t * 1.3 + i * .5) * Math.sin(t * .7 + i * .21)));
    halo.draw(ctx, w, h, dpr, dt, {
      cx: w / 2, cy: h / 2, R: Math.min(w, h) * .235, shape: config.haloShape || "circle", k: num(config.haloIntensity, 70) / 100,
      cover: config.haloCover !== false, art, glow: sig.glow, glow2: sig.glow2,
    }, { bands, flow: fresh ? sig.flow : .2, pulse: fresh ? sig.pulse : 0, impact: fresh ? sig.impact : 0, drop: fresh ? sig.drop : 0, energy: fresh ? sig.energy : 0 });
  }
  requestAnimationFrame(frame);
})();
