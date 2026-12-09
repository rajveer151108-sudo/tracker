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
  // A film of oil lying over the screen. A slow flow field warps and stretches the cover underneath it,
  // the film's thickness paints soft rainbow colours across the surface, and a highlight slides over the
  // ripples. Bass quickens the flow and pulses brighten the sheen. WebGL does the work; if it is not
  // available a calmer canvas version of the same idea is drawn instead.
  const VERT = `#version 300 es
in vec2 a; out vec2 vUv;
void main(){ vUv = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }`;
  const FRAG_HEAD = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uArt; uniform float uHas, uTime, uAspect, uEnergy, uPulse, uK, uArtAspect;
uniform vec3 uGlow, uGlow2;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 4; i++){ v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= .5; } return v; }
float fbm3(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 3; i++){ v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= .5; } return v; }
vec3 rainbow(float x){ return .5 + .5 * cos(6.28318 * (x + vec3(0., .33, .67))); }
vec2 coverUv(vec2 uv, float zoom){ vec2 c = uv - .5; c.x *= uAspect / max(uArtAspect, .2); return c * zoom + .5; }
`;

  // Liquid melt: a thin film of oil. Slow flow, soft rainbow sheen, a highlight sliding over the ripples.
  const FRAG_OIL = FRAG_HEAD + `
float film(vec2 p){
  float t = uTime;
  vec2 q = vec2(fbm(p * .8 + vec2(0., t * .05)), fbm(p * .8 + vec2(5.2, 1.3) - vec2(t * .04, 0.)));
  vec2 r = vec2(fbm(p * 1.0 + 1.8 * q + vec2(1.7, 9.2) + t * .035), fbm(p * 1.0 + 1.8 * q + vec2(8.3, 2.8) - t * .03));
  return fbm(p * .9 + 2.0 * r + vec2(t * .025, -t * .02));
}
void main(){
  vec2 uv = vUv;
  vec2 p = (uv - .5) * vec2(uAspect, 1.) * .85;
  float e = .02;
  float h = film(p);
  vec2 g = vec2(film(p + vec2(e, 0.)) - h, film(p + vec2(0., e)) - h) / e;
  vec3 n = normalize(vec3(-g * (.4 + uEnergy * .18), 1.));
  vec2 cuv = coverUv(uv, .62);
  cuv = (cuv - .5) * (1. + .18 * (h - .5)) + .5;
  cuv += g * (.028 + .012 * uEnergy) * (.4 + uK);
  vec3 art = uHas > .5 ? texture(uArt, clamp(cuv, .001, .999), 1.5).rgb : mix(uGlow, uGlow2, uv.y) * .6;
  art = mix(art, vec3(dot(art, vec3(.299, .587, .114))), .12);
  float thick = h * 1.5 + length(g) * .16 + uTime * .012;
  vec3 irid = rainbow(thick);
  irid = mix(irid, mix(uGlow, uGlow2, .5 + .5 * sin(thick * 6.28)), .62);
  float edge = smoothstep(.02, .7, length(g));
  vec3 col = art * (.62 + .2 * h);
  col = mix(col, col * (.62 + irid * .85), (.24 + .3 * edge) * uK);
  col += irid * edge * .07 * uK;
  vec3 L = normalize(vec3(-.45 + .2 * sin(uTime * .15), .55, .7));
  float spec = pow(max(dot(n, L), 0.), 46.) * (.5 + uPulse * .5);
  float spec2 = pow(max(dot(n, normalize(vec3(.5, -.4, .75))), 0.), 22.) * .2;
  col += (spec * vec3(1., .97, .92) + spec2 * mix(uGlow2, vec3(1.), .5)) * (.35 + .65 * uK);
  col *= 1. - .35 * smoothstep(.4, 1.1, length(uv - .5) * 1.5);
  o = vec4(col, 1.);
}`;

  // Pearl gel: something thicker than oil, like translucent shampoo. Big slow bulges, the cover showing
  // through as a milky tint, and mostly white light running along the curves (only a trace of pastel colour).
  const FRAG_PEARL = FRAG_HEAD + `
float gel(vec2 p){
  // the gel is slow and heavy, but it should visibly roll and drift: time runs faster here than in the oil
  float t = uTime * 8.;
  p += vec2(sin(t * .06), cos(t * .05)) * .35;
  vec2 q = vec2(fbm3(p * .55 + vec2(0., t * .03)), fbm3(p * .55 + vec2(4.1, 2.3) - vec2(t * .025, 0.)));
  return fbm3(p * .6 + 1.7 * q + vec2(t * .02, -t * .015));
}
float fogAt(vec2 p){
  // a second, slower field decides where the gel thins out to nearly clear and where it clouds over again
  float t = uTime * 8.;
  return fbm3(p * .85 + vec2(cos(t * .045), sin(t * .038)) * 1.7 + vec2(t * .018, -t * .012) + 9.3);
}
void main(){
  vec2 uv = vUv;
  vec2 p = (uv - .5) * vec2(uAspect, 1.) * .9;
  float e = .035;
  float h = gel(p);
  float clear = smoothstep(.57, .69, fogAt(p));          // 1 where the gel has thinned out, 0 where it is thick fog
  vec2 g = vec2(gel(p + vec2(e, 0.)) - h, gel(p + vec2(0., e)) - h) / e;
  vec3 n = normalize(vec3(-g * (.9 + uEnergy * .25), 1.));
  // the cover seen through thick, cloudy gel: soft and shifted a little by the bulges
  vec2 cuv = coverUv(uv, .7) + g * .05;
  vec3 art = uHas > .5 ? texture(uArt, clamp(cuv, .001, .999), 4.5 - 3.1 * clear).rgb : mix(uGlow, uGlow2, uv.y) * .6;
  float depth = smoothstep(.32, .74, h);                 // thicker gel is milkier
  depth = depth * (1. - .9 * clear) + (1. - clear) * .14;
  vec3 tint = art * (.62 + .38 * clear);
  vec3 col = mix(tint, mix(tint, vec3(.78, .8, .86), .55), depth);
  col *= .8 + .35 * h;
  // soft pearl colour, kept faint
  col = mix(col, col * (.8 + .5 * rainbow(h * 1.3 + n.x * .6)), .14 * uK);
  col += (uGlow * .12 + uGlow2 * .08) * (1. - depth) * uK;
  // light along the curves: a wide creamy glow, a tight bright line and a bright rim where the gel turns away
  vec3 L = normalize(vec3(-.4 + .3 * sin(uTime * .9), .6 + .15 * cos(uTime * .7), .75));
  vec3 V = vec3(0., 0., 1.);
  float wide = pow(max(dot(n, L), 0.), 7.);
  float tight = pow(max(dot(n, normalize(L + V)), 0.), 120.);
  float rim = pow(1. - max(n.z, 0.), 2.4);
  col += vec3(1., .99, .97) * (wide * .16 + tight * (.7 + uPulse * .4) + rim * .24) * (.4 + .7 * uK) * (1. - .45 * clear);
  col += vec3(.9, .95, 1.) * pow(max(dot(n, normalize(vec3(.55, -.35, .7))), 0.), 30.) * .12;
  col *= 1. - .3 * smoothstep(.45, 1.15, length(uv - .5) * 1.5);
  o = vec4(col, 1.);
}`;

  function glProgram(gl, frag) {
    const make = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
    const prog = gl.createProgram();
    gl.attachShader(prog, make(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, make(gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    return prog;
  }

  function mountLiquidGL(wrap, url, kind) {
    const canvas = document.createElement("canvas");
    canvas.className = "liveCanvas liquidCanvas" + (kind === "pearl" ? " pearlCanvas" : "");
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "low-power", preserveDrawingBuffer: false });
    if (!gl) return false;
    let prog;
    try { prog = glProgram(gl, kind === "pearl" ? FRAG_PEARL : FRAG_OIL); } catch (error) { console.warn("Liquid melt shader failed", error); return false; }
    wrap.appendChild(canvas);
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = {};
    for (const name of ["uArt", "uHas", "uTime", "uAspect", "uEnergy", "uPulse", "uK", "uArtAspect", "uGlow", "uGlow2"]) U[name] = gl.getUniformLocation(prog, name);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([10, 10, 14, 255]));
    let has = 0, artAspect = 1;
    if (url) {
      const art = new Image();
      art.crossOrigin = "anonymous";
      art.onload = () => {
        try {
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art);
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
          artAspect = (art.naturalWidth || 1) / (art.naturalHeight || 1);
          has = 1;
        } catch (error) { console.warn("Liquid melt could not use the cover", error); }
      };
      art.src = url;
    }
    let phase = 0, swell = 0, last = performance.now(), frame = 0, skip = false;
    const norm = (c) => c.map((v) => v / 255);
    const draw = (now) => {
      const t = now / 1000;
      const s = signals(t);
      const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now;
      swell += ((s.energy * .7 + s.pulse * .4 + s.drop * .8) - swell) * Math.min(1, dt * 2);
      // calm by default, only a little quicker when the music is
      phase += dt * (.26 + swell * .55 + s.flow * .2) * (.45 + s.k * .6);
      const battery = document.body.dataset.performance === "battery";
      const scale = battery ? .4 : .6;
      const w = Math.max(2, Math.round(canvas.clientWidth * scale)), h = Math.max(2, Math.round(canvas.clientHeight * scale));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(U.uArt, 0); gl.uniform1f(U.uHas, has); gl.uniform1f(U.uTime, phase);
      gl.uniform1f(U.uAspect, w / h); gl.uniform1f(U.uEnergy, Math.min(1.5, swell)); gl.uniform1f(U.uPulse, Math.min(1, s.pulse));
      gl.uniform1f(U.uK, .25 + s.k * .9); gl.uniform1f(U.uArtAspect, artAspect);
      gl.uniform3fv(U.uGlow, norm(colour("--glow", "255,120,140"))); gl.uniform3fv(U.uGlow2, norm(colour("--glow2", "120,160,255")));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const tick = (now) => {
      if (!canvas.isConnected) return;
      frame = requestAnimationFrame(tick);
      if (document.hidden) { last = now; return; }
      if (document.body.dataset.performance === "battery") { skip = !skip; if (skip) return; }
      draw(now);
    };
    canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); cancelAnimationFrame(frame); });
    if (reduced()) { requestAnimationFrame((now) => { phase = 3; draw(now); }); return true; }
    frame = requestAnimationFrame(tick);
    return true;
  }

  // Calmer fallback: the cover, blurred and slowly turning in a few overlapping layers.
  function mountLiquidCanvas(wrap, url) {
    const canvas = document.createElement("canvas");
    canvas.className = "liveCanvas liquidCanvas";
    wrap.appendChild(canvas);
    const art = new Image();
    let ready = false;
    art.onload = () => { ready = true; };
    if (url) art.src = url;
    let swell = 0;
    runLoop(canvas, (ctx, w, h, dpr, t, dt) => {
      const s = signals(t);
      const glow = colour("--glow", "255,120,140"), glow2 = colour("--glow2", "120,160,255");
      swell += ((s.energy * .8 + s.pulse * .6 + s.drop) - swell) * Math.min(1, dt * 6);
      ctx.fillStyle = "#05050a"; ctx.fillRect(0, 0, w, h);
      if (ready) {
        ctx.filter = `blur(${Math.round(22 * dpr)}px) saturate(1.3)`;
        const side = Math.max(w, h) * 1.5;
        for (let i = 0; i < 3; i++) {
          ctx.save();
          ctx.globalAlpha = i === 0 ? 1 : .45;
          ctx.translate(w / 2 + Math.sin(t * (.05 + i * .03) + i) * w * .12, h / 2 + Math.cos(t * (.04 + i * .035) + i * 2) * h * .12);
          ctx.rotate(Math.sin(t * .03 * (i + 1)) * .5 + i * 1.1);
          ctx.drawImage(art, -side / 2, -side / 2, side, side);
          ctx.restore();
        }
        ctx.filter = "none";
      }
      ctx.globalCompositeOperation = "screen";
      [[.3 + Math.sin(t * .13) * .15, .35, glow], [.72 + Math.cos(t * .11) * .15, .7, glow2]].forEach(([fx, fy, c]) => {
        const g = ctx.createRadialGradient(fx * w, fy * h, 0, fx * w, fy * h, h * (.6 + swell * .25));
        g.addColorStop(0, rgba(c, .25 * s.k)); g.addColorStop(1, rgba(c, 0));
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      });
      ctx.globalCompositeOperation = "source-over";
    });
  }

  function mountLiquid(wrap, url, kind = "liquid") {
    if (!mountLiquidGL(wrap, url, kind)) mountLiquidCanvas(wrap, url);
  }

  window.BackdropLive = {
    signals, colour,
    mount(wrap, kind, url) {
      if (kind === "warp") mountWarp(wrap);
      else if (kind === "liquid" || kind === "pearl") mountLiquid(wrap, url, kind);
    },
  };
})();
