// =====================================================================
// Live backgrounds: Liquid melt, Pearl gel, Water, Warp drive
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


  // -------------------------------------------------------------------- Water
  // The cover seen through a clear water surface. A small wave simulation (height and velocity, two textures
  // swapped every step) runs on the GPU: the cursor leaves a wake, a click drops a stone, rain and the beat add
  // quiet rings, and waves bounce off the edges and fade away. The surface bends the cover and catches light.
  const FRAG_WATER_SIM = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uS; uniform vec2 uTexel; uniform float uDamp, uSpeed, uAspect; uniform int uN; uniform vec4 uDrops[8];
void main(){
  vec4 c = texture(uS, vUv);
  float avg = (texture(uS, vUv - vec2(uTexel.x, 0.)).r + texture(uS, vUv + vec2(uTexel.x, 0.)).r + texture(uS, vUv - vec2(0., uTexel.y)).r + texture(uS, vUv + vec2(0., uTexel.y)).r) * .25;
  float v = (c.g + (avg - c.r) * uSpeed) * uDamp;
  float h = (c.r + v) * (1. - .0008);
  for (int i = 0; i < 8; i++) {
    if (i >= uN) break;
    vec4 d = uDrops[i];
    vec2 q = (vUv - d.xy) * vec2(uAspect, 1.);
    float r2 = dot(q, q) / (d.z * d.z);
    // a ring with no net volume, so a splash settles instead of raising the whole surface
    h += d.w * (exp(-r2) - .5 * exp(-r2 * .5));
  }
  o = vec4(h, v, 0., 1.);
}`;
  const FRAG_WATER = FRAG_HEAD + `
uniform sampler2D uS; uniform vec2 uTexel; uniform float uGain;
void main(){
  vec2 uv = vUv;
  float h = texture(uS, uv).r;
  float hl = texture(uS, uv - vec2(uTexel.x, 0.)).r, hr = texture(uS, uv + vec2(uTexel.x, 0.)).r;
  float hd = texture(uS, uv - vec2(0., uTexel.y)).r, hu = texture(uS, uv + vec2(0., uTexel.y)).r;
  vec2 s = vec2(hr - hl, hu - hd) * .5 * uGain;
  float lap = (hl + hr + hd + hu - 4. * h) * uGain;
  // a faint resting swell, a little livelier with the music
  vec2 p = (uv - .5) * vec2(uAspect, 1.) * 2.6;
  float t = uTime;
  vec2 amb = vec2(fbm3(p + vec2(t * .07, t * .03)) - fbm3(p + vec2(.06, 0.) + vec2(t * .07, t * .03)), fbm3(p + vec2(0., t * .05) + 3.1) - fbm3(p + vec2(0., .06) + vec2(0., t * .05) + 3.1)) * (.6 + uEnergy * .5);
  s += amb * .5;
  vec3 n = normalize(vec3(-s * 1.5, 1.));
  vec2 cuv = coverUv(uv, .78) - s * .9;
  vec3 art = uHas > .5 ? texture(uArt, clamp(cuv, .001, .999), .6).rgb : mix(uGlow, uGlow2, uv.y) * .6;
  float depth = length(s) * 3.;
  vec3 col = art * (.86 - .05 * depth);
  col = mix(col, col * mix(vec3(.82, .93, 1.), vec3(1.), .4), .5);
  col *= 1. + clamp(-lap * 5., -.35, .6);             // light gathers where the surface dips, thins where it rises
  col += uGlow2 * .035 * uK;
  vec3 L = normalize(vec3(-.4 + .15 * sin(uTime * .2), .6, .72));
  float spec = pow(max(dot(n, normalize(L + vec3(0., 0., 1.))), 0.), 160.) * (.6 + uPulse * .4);
  float wide = pow(max(dot(n, normalize(L + vec3(0., 0., 1.))), 0.), 24.) * .09;
  float fres = pow(1. - max(n.z, 0.), 3.);
  col += vec3(1., .98, .94) * (spec * .95 + wide) * (.4 + .6 * uK);
  col += mix(uGlow2, vec3(.85, .92, 1.), .55) * fres * .55 * uK;
  col *= 1. - .3 * smoothstep(.4, 1.1, length(uv - .5) * 1.5);
  o = vec4(col, 1.);
}`;

  function mountWater(wrap, url) {
    const canvas = document.createElement("canvas");
    canvas.className = "liveCanvas waterCanvas";
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "low-power", preserveDrawingBuffer: false });
    if (!gl || !(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"))) return false;
    let simProg, drawProg;
    try { simProg = glProgram(gl, FRAG_WATER_SIM); drawProg = glProgram(gl, FRAG_WATER); } catch (error) { console.warn("Water shader failed", error); return false; }
    wrap.appendChild(canvas);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const uniforms = (prog, names) => { const out = {}; for (const name of names) out[name] = gl.getUniformLocation(prog, name); return out; };
    const SU = uniforms(simProg, ["uS", "uTexel", "uDamp", "uSpeed", "uAspect", "uN", "uDrops"]);
    const DU = uniforms(drawProg, ["uArt", "uHas", "uTime", "uAspect", "uEnergy", "uPulse", "uK", "uArtAspect", "uGlow", "uGlow2", "uS", "uTexel", "uGain"]);
    const bindQuad = (prog) => { const loc = gl.getAttribLocation(prog, "a"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0); };

    // the cover
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([10, 10, 14, 255]));
    let has = 0, artAspect = 1;
    if (url) {
      const art = new Image();
      art.crossOrigin = "anonymous";
      art.onload = () => {
        try {
          gl.activeTexture(gl.TEXTURE0);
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
        } catch (error) { console.warn("Water could not use the cover", error); }
      };
      art.src = url;
    }

    // the wave state: red = height, green = velocity, swapped every step
    let simW = 0, simH = 0, cur = 0;
    const states = [0, 1].map(() => ({ tex: gl.createTexture(), fbo: gl.createFramebuffer() }));
    const sizeSim = (aspect) => {
      const h = document.body.dataset.performance === "battery" ? 128 : 176;
      const w = Math.max(96, Math.min(420, Math.round(h * aspect)));
      if (w === simW && h === simH) return;
      simW = w; simH = h;
      for (const st of states) {
        gl.bindTexture(gl.TEXTURE_2D, st.tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, simW, simH, 0, gl.RGBA, gl.HALF_FLOAT, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.bindFramebuffer(gl.FRAMEBUFFER, st.fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, st.tex, 0);
        gl.viewport(0, 0, simW, simH); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    };

    // things that disturb the water, in uv units
    const queue = [];
    const drop = (x, y, radius, strength) => { if (queue.length < 8) queue.push(x, y, radius, strength); };
    const settings = () => ({ ripple: num("--water-ripple", .6), linger: num("--water-linger", .55), rain: num("--water-rain", 1) > .5, touch: num("--water-touch", 1) > .5 });
    let lastPoint = null, lastAt = 0;
    const toUv = (event) => {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      const x = (event.clientX - r.left) / r.width, y = 1 - (event.clientY - r.top) / r.height;
      return x < -.02 || x > 1.02 || y < -.02 || y > 1.02 ? null : { x, y };
    };
    const onMove = (event) => {
      if (reduced() || !canvas.isConnected) return;
      const { ripple, touch } = settings();
      if (!touch || document.hidden) return;
      const p = toUv(event), now = performance.now();
      if (!p) { lastPoint = null; return; }
      if (lastPoint && now - lastAt < 250) {
        const dx = (p.x - lastPoint.x) * (canvas.clientWidth / Math.max(1, canvas.clientHeight)), dy = p.y - lastPoint.y;
        const dist = Math.hypot(dx, dy), speed = dist / Math.max(.008, (now - lastAt) / 1000);
        const steps = Math.min(5, Math.max(1, Math.round(dist / .03)));
        // a quick sweep makes a stronger wake than a slow drift
        const power = Math.min(1, .25 + speed * .5) * ripple * .16;
        for (let i = 1; i <= steps; i++) drop(lastPoint.x + (p.x - lastPoint.x) * i / steps, lastPoint.y + (p.y - lastPoint.y) * i / steps, .02, -power / Math.sqrt(steps));
      }
      lastPoint = p; lastAt = now;
    };
    const onDown = (event) => {
      if (reduced() || !canvas.isConnected) return;
      const { ripple, touch } = settings();
      if (!touch) return;
      const p = toUv(event);
      if (p) drop(p.x, p.y, .05, -ripple * 1.5);
    };
    const onLeave = () => { lastPoint = null; };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    const cleanup = () => { window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerdown", onDown); document.removeEventListener("pointerleave", onLeave); };

    let phase = 0, swell = 0, last = performance.now(), frame = 0, skip = false, acc = 0, nextRain = 1.2, wasPulse = false, clock = 0;
    const norm = (c) => c.map((v) => v / 255);
    const draw = (now, calm) => {
      const s = signals(now / 1000);
      const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now;
      clock += dt;
      const { ripple, linger, rain } = settings();
      swell += ((s.energy * .7 + s.pulse * .4 + s.drop * .8) - swell) * Math.min(1, dt * 2);
      phase += dt * (.5 + swell * .5) * (.45 + s.k * .6);
      const battery = document.body.dataset.performance === "battery";
      const scale = battery ? .45 : .7;
      const w = Math.max(2, Math.round(canvas.clientWidth * scale)), h = Math.max(2, Math.round(canvas.clientHeight * scale));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      sizeSim(w / h);

      if (!calm) {
        // rain, and a quiet ring when the music hits
        if (rain && clock > nextRain) { drop(.08 + Math.random() * .84, .1 + Math.random() * .8, .03 + Math.random() * .02, -(.22 + Math.random() * .3) * ripple); nextRain = clock + 1.3 + Math.random() * 2.2; }
        const pulsing = s.pulse > .55;
        if (pulsing && !wasPulse) drop(.15 + Math.random() * .7, .2 + Math.random() * .6, .035, -(.1 + .35 * Math.min(1, swell)) * ripple * s.k);
        wasPulse = pulsing;
        acc = Math.min(3, acc + dt * 60);
      } else acc = 0;
      const steps = Math.floor(acc); acc -= steps;
      const damp = .985 + linger * .0145;                     // how long ripples last
      gl.useProgram(simProg); bindQuad(simProg);
      gl.activeTexture(gl.TEXTURE1);
      for (let i = 0; i < steps; i++) {
        const from = states[cur], to = states[1 - cur];
        gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo);
        gl.viewport(0, 0, simW, simH);
        gl.bindTexture(gl.TEXTURE_2D, from.tex);
        gl.uniform1i(SU.uS, 1); gl.uniform2f(SU.uTexel, 1 / simW, 1 / simH);
        gl.uniform1f(SU.uDamp, damp); gl.uniform1f(SU.uSpeed, 1.7); gl.uniform1f(SU.uAspect, w / h);
        const n = i === 0 ? queue.length / 4 : 0;
        gl.uniform1i(SU.uN, n);
        if (n) { const data = new Float32Array(32); data.set(queue.slice(0, 32)); gl.uniform4fv(SU.uDrops, data); }
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        cur = 1 - cur;
      }
      if (steps) queue.length = 0;
      else if (queue.length > 24) queue.length = 24;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      gl.useProgram(drawProg); bindQuad(drawProg);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, states[cur].tex);
      gl.uniform1i(DU.uArt, 0); gl.uniform1i(DU.uS, 1); gl.uniform2f(DU.uTexel, 1 / simW, 1 / simH);
      gl.uniform1f(DU.uHas, has); gl.uniform1f(DU.uTime, phase); gl.uniform1f(DU.uAspect, w / h);
      gl.uniform1f(DU.uEnergy, Math.min(1.5, swell)); gl.uniform1f(DU.uPulse, Math.min(1, s.pulse));
      gl.uniform1f(DU.uK, .25 + s.k * .9); gl.uniform1f(DU.uArtAspect, artAspect); gl.uniform1f(DU.uGain, 7);
      gl.uniform3fv(DU.uGlow, norm(colour("--glow", "255,120,140"))); gl.uniform3fv(DU.uGlow2, norm(colour("--glow2", "120,160,255")));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const tick = (now) => {
      if (!canvas.isConnected) { cleanup(); return; }
      frame = requestAnimationFrame(tick);
      if (document.hidden) { last = now; return; }
      if (document.body.dataset.performance === "battery") { skip = !skip; if (skip) return; }
      draw(now, false);
    };
    canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); cancelAnimationFrame(frame); cleanup(); });
    window.__waterDebug = { drop, draw: (ms) => draw(ms, false), canvas };
    if (reduced()) { cleanup(); requestAnimationFrame((now) => { phase = 3; draw(now, true); }); return true; }
    frame = requestAnimationFrame(tick);
    return true;
  }

  // --------------------------------------------------------- Visualiser, Glitch
  // Both read the live spectrum as a 48x1 texture plus a smoothed "feel" of the song:
  // pace (slow ballad 0 .. fast and busy 1) and brightness (dark, bass-heavy 0 .. bright, airy 1).
  const FRAG_VIS = FRAG_HEAD + `
uniform sampler2D uBands; uniform float uPace, uBright, uBass, uTreble, uRing, uAlbum, uDrop;
vec3 pal(float x, float pace, float bright){
  // calm, slow songs live in deep blues and violets with a little teal; lively, bright songs open into
  // magenta, orange, gold and cyan. The music decides where on that range the colours sit.
  vec3 calmA = vec3(.05, .08, .28), calmB = vec3(.18, .1, .48), calmC = vec3(.05, .42, .55);
  vec3 hotA = vec3(.95, .2, .55), hotB = vec3(1., .55, .12), hotC = vec3(.15, .85, 1.);
  float m = clamp(pace * .6 + bright * .55, 0., 1.);
  vec3 a = mix(calmA, hotA, m), b = mix(calmB, hotB, m), c = mix(calmC, hotC, m);
  float f = fract(x);
  vec3 col = f < .333 ? mix(a, b, f * 3.) : f < .666 ? mix(b, c, (f - .333) * 3.) : mix(c, a, (f - .666) * 3.);
  return col;
}
float band(float x){ return texture(uBands, vec2(clamp(x, 0., 1.), .5)).r; }
void main(){
  vec2 uv = vUv;
  vec2 p = (uv - .5) * vec2(uAspect, 1.);
  float r = length(p), ang = atan(p.y, p.x);
  float t = uTime;
  // flowing ink: slow and wide for calm songs, tighter and quicker swirls for busy ones
  float zoom = mix(1.1, 2.2, uPace);
  vec2 q = p * zoom;
  vec2 w1 = vec2(fbm(q + vec2(t * .05, -t * .04)), fbm(q + vec2(3.1, 1.7) - t * .045));
  vec2 w2 = vec2(fbm(q + 2.2 * w1 + vec2(1.3, 8.1) + t * .03), fbm(q + 2.2 * w1 + vec2(6.2, 2.4) - t * .035));
  float ink = fbm(q + 2.6 * w2 + uBass * .6);
  // the spectrum as a soft bloom around the middle, mirrored so it stays balanced
  float sx = abs(ang) / 3.14159;
  float avg = (band(.1) + band(.3) + band(.5) + band(.7)) * .25;
  float spec = mix(avg, band(sx * .85), smoothstep(.03, .22, r));     // no spokes meeting in the middle
  float bloomR = .16 + spec * (.22 + .2 * uEnergy) + uBass * .08;
  float bloom = smoothstep(bloomR + .18, bloomR - .05, r) * (.35 + spec);
  // a ring rolls outward on each beat
  float ring = smoothstep(.035, 0., abs(r - uRing * .9)) * (1. - uRing) * (.4 + uEnergy * .6);
  vec3 c1 = pal(ink * 1.4 + t * .02, uPace, uBright);
  vec3 c2 = pal(ink * 1.4 + .33 + sx * .4 + t * .02, uPace, uBright);
  vec3 alb = mix(uGlow, uGlow2, ink);
  vec3 col = mix(c1, c2, smoothstep(.35, .75, w2.x));
  col = mix(col, mix(col, alb, .75), uAlbum);
  col *= .35 + ink * .9;
  col += mix(c2, vec3(1.), .25 + .3 * uBright) * bloom * (.5 + .5 * uK);
  col += mix(c1, vec3(1.), .5) * ring;
  // treble sparkles: few and slow when calm, many when the song is bright
  vec2 g = uv * vec2(uAspect, 1.) * 26.;
  float sp = hash(floor(g) + floor(t * (1. + uPace * 4.)));
  float star = smoothstep(.985 - uTreble * .03, 1., sp) * smoothstep(.45, 0., length(fract(g) - .5));
  col += star * mix(vec3(.6, .7, 1.), vec3(1., .9, .7), uBright) * (.4 + uTreble);
  col += vec3(1.) * uDrop * .08;
  col = col / (1. + col * .45) * 1.25;                                 // soft roll-off so loud songs glow instead of clipping white
  col *= 1. - .35 * smoothstep(.45, 1.15, length(uv - .5) * 1.5);
  // the cover glows faintly through when there is one, so each song keeps its own character
  if (uHas > .5) col = mix(col, col * (.7 + texture(uArt, coverUv(uv, .9), 5.).rgb * .8), .35);
  o = vec4(col, 1.);
}`;

  const FRAG_GLITCH = FRAG_HEAD + `
uniform sampler2D uBands; uniform float uHit, uGlitch, uSeed, uBass;
void main(){
  vec2 uv = vUv;
  float amt = uGlitch * (.15 + uHit * 1.1 + uBass * .2);
  // tear the picture into horizontal slices that jump sideways on hits
  float rows = mix(14., 46., hash(vec2(uSeed, 3.)));
  float row = floor(uv.y * rows);
  float hr = hash(vec2(row, uSeed));
  float shift = (hr - .5) * step(1. - amt * .6, hash(vec2(row * 1.7, uSeed + 1.))) * amt * .32;
  // big blocks that drift for a moment
  vec2 blk = floor(uv * vec2(8., 6.));
  float hb = hash(blk + uSeed * 7.1);
  float hitAmt = uGlitch * uHit;
  vec2 bshift = step(1. - hitAmt * .3, hb) * (vec2(hash(blk + 2.), hash(blk + 5.)) - .5) * .12 * amt;
  vec2 g = uv + vec2(shift, 0.) + bshift;
  float split = (.002 + amt * .018) * (1. + uBass);
  vec2 cu = coverUv(g, .72);
  vec3 col;
  if (uHas > .5) {
    col.r = texture(uArt, clamp(cu + vec2(split, 0.), .001, .999), .4).r;
    col.g = texture(uArt, clamp(cu, .001, .999), .4).g;
    col.b = texture(uArt, clamp(cu - vec2(split, split * .4), .001, .999), .4).b;
  } else {
    col = mix(uGlow, uGlow2, g.y) * .7;
  }
  // colour-quantised blocks on strong hits
  float q = step(1. - hitAmt * .2, hash(blk * 3.3 + uSeed));
  col = mix(col, floor(col * 4.) / 4. * mix(vec3(1.), uGlow / max(.2, max(uGlow.r, max(uGlow.g, uGlow.b))), .5), q);
  // scanlines, a rolling bright band and grain
  float scan = .9 + .1 * sin(uv.y * 900.);
  float roll = smoothstep(.04, 0., abs(fract(uv.y - uTime * .08) - .5)) * .08 * uGlitch;
  float grain = (hash(uv * 800. + uTime) - .5) * .08 * uGlitch;
  col = col * scan + roll + grain;
  // loud bands flash thin lines of digital noise across the picture
  float b = texture(uBands, vec2(fract(row / rows * 3.7 + uSeed), .5)).r;
  col += step(.985 - b * .02 * uHit, hash(vec2(row, floor(uTime * 24.)))) * mix(uGlow2, vec3(1.), .4) * .5 * uGlitch;
  col *= .8 + .2 * uK;
  col *= 1. - .3 * smoothstep(.45, 1.15, length(uv - .5) * 1.5);
  o = vec4(col, 1.);
}`;

  function mountReactive(wrap, url, kind) {
    const canvas = document.createElement("canvas");
    canvas.className = "liveCanvas reactiveCanvas " + kind + "Canvas";
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "low-power", preserveDrawingBuffer: false });
    if (!gl) return false;
    let prog;
    try { prog = glProgram(gl, kind === "glitch" ? FRAG_GLITCH : FRAG_VIS); } catch (error) { console.warn(kind + " shader failed", error); return false; }
    wrap.appendChild(canvas);
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = {};
    for (const name of ["uArt", "uHas", "uTime", "uAspect", "uEnergy", "uPulse", "uK", "uArtAspect", "uGlow", "uGlow2", "uBands",
      "uPace", "uBright", "uBass", "uTreble", "uRing", "uAlbum", "uDrop", "uHit", "uGlitch", "uSeed"]) U[name] = gl.getUniformLocation(prog, name);
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([10, 10, 14, 255]));
    let has = 0, artAspect = 1;
    if (url) {
      const art = new Image();
      art.crossOrigin = "anonymous";
      art.onload = () => {
        try {
          gl.activeTexture(gl.TEXTURE0);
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
        } catch (error) { console.warn(kind + " could not use the cover", error); }
      };
      art.src = url;
    }
    const bandTex = gl.createTexture();
    const bandBytes = new Uint8Array(48 * 4);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, bandTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 48, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, bandBytes);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const norm = (c) => c.map((v) => v / 255);
    let last = performance.now(), frame = 0, skip = false, phase = 0, swell = 0;
    let pace = .4, bright = .4, bass = 0, treble = 0, ring = 1, wasPulse = false, hit = 0, seed = 1, nextSeed = 0;
    const draw = (now) => {
      const t = now / 1000;
      const s = signals(t);
      const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now;
      const sp = window.AfterglowSpectrum || {};
      // the feel of the song, eased slowly so the colours drift rather than jump
      let lo = 0, mid = 0, hi = 0;
      for (let i = 0; i < 48; i++) { const v = s.bands[i]; if (i < 10) lo += v; else if (i < 30) mid += v; else hi += v; }
      lo /= 10; mid /= 20; hi /= 18;
      const bpm = Number(sp.bpm) || 0;
      const tempo = bpm ? Math.max(0, Math.min(1, (bpm - 70) / 80)) : .4;
      const busy = Math.max(0, Math.min(1, Number(sp.density) || 0));
      const paceTarget = Math.max(0, Math.min(1, tempo * .45 + busy * .3 + s.energy * .35 + s.flow * .1));
      const brightTarget = Math.max(0, Math.min(1, (hi * 2.2 + mid * .6) / Math.max(.15, lo + mid + hi) * .9 + s.energy * .25 - .15));
      pace += (paceTarget - pace) * Math.min(1, dt * .35);
      bright += (brightTarget - bright) * Math.min(1, dt * .35);
      bass += (lo - bass) * Math.min(1, dt * (lo > bass ? 14 : 4));
      treble += (hi - treble) * Math.min(1, dt * 6);
      swell += ((s.energy * .7 + s.pulse * .4 + s.drop * .8) - swell) * Math.min(1, dt * 2);
      const pulsing = s.pulse > .5 || s.impact > .6;
      if (pulsing && !wasPulse) { ring = 0; hit = Math.min(1.4, hit + .6 + s.impact * .5); seed = Math.random() * 100; }
      wasPulse = pulsing;
      ring = Math.min(1, ring + dt * (.7 + pace * .9));
      hit = Math.max(0, hit - dt * 3.2);
      if (kind === "glitch" && now > nextSeed) { seed = hit > .1 ? Math.random() * 100 : seed; nextSeed = now + 60 + Math.random() * 120; }
      phase += dt * (.35 + pace * .9 + swell * .3) * (.45 + s.k * .6);
      const battery = document.body.dataset.performance === "battery";
      const scale = battery ? .4 : kind === "glitch" ? .75 : .55;
      const w = Math.max(2, Math.round(canvas.clientWidth * scale)), h = Math.max(2, Math.round(canvas.clientHeight * scale));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      for (let i = 0; i < 48; i++) bandBytes[i * 4] = Math.max(0, Math.min(255, s.bands[i] * 255));
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, bandTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 48, 1, gl.RGBA, gl.UNSIGNED_BYTE, bandBytes);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(U.uArt, 0); gl.uniform1i(U.uBands, 1);
      gl.uniform1f(U.uHas, has); gl.uniform1f(U.uTime, phase); gl.uniform1f(U.uAspect, w / h);
      gl.uniform1f(U.uEnergy, Math.min(1.5, swell)); gl.uniform1f(U.uPulse, Math.min(1, s.pulse));
      gl.uniform1f(U.uK, .25 + s.k * .9); gl.uniform1f(U.uArtAspect, artAspect);
      gl.uniform3fv(U.uGlow, norm(colour("--glow", "255,120,140"))); gl.uniform3fv(U.uGlow2, norm(colour("--glow2", "120,160,255")));
      gl.uniform1f(U.uPace, pace); gl.uniform1f(U.uBright, bright); gl.uniform1f(U.uBass, Math.min(1, bass * 1.4)); gl.uniform1f(U.uTreble, Math.min(1, treble * 2));
      gl.uniform1f(U.uRing, ring); gl.uniform1f(U.uDrop, Math.min(1, s.drop));
      gl.uniform1f(U.uAlbum, num("--vis-album", 0) > .5 ? 1 : 0);
      gl.uniform1f(U.uHit, Math.min(1, hit)); gl.uniform1f(U.uGlitch, num("--glitch-amount", .6) * (.4 + s.k * .7)); gl.uniform1f(U.uSeed, seed);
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
    window.__reactiveDebug = { draw };
    if (reduced()) { requestAnimationFrame((now) => { phase = 3; hit = 0; draw(now); }); return true; }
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
      else if (kind === "visualiser" || kind === "glitch") { if (!mountReactive(wrap, url, kind)) mountLiquidCanvas(wrap, url); }
      else if (kind === "water") { if (!mountWater(wrap, url)) mountLiquidCanvas(wrap, url); }
    },
  };
})();
