// =====================================================================
// Scenery mode: a quiet, full-window place to lie back and listen.
// A slow animated scene (or the person's own picture) fills the window, the
// Halo ring sits in the middle and a few lines of lyrics rest at the side.
// Open with C or the moon button; Esc or the × closes it.
// =====================================================================
(() => {
  const root = $("scenery");
  if (!root) return;
  const sceneCanvas = root.querySelector(".scnScene");
  const haloCanvas = root.querySelector(".scnHalo");
  const lyricBox = root.querySelector(".scnLyrics");
  const nameEl = root.querySelector(".scnSceneName");
  const songEl = root.querySelector(".scnSong");
  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const live = () => window.BackdropLive;
  const SCENES = [["lake", "Night lake"], ["rain", "Rainy window"], ["clouds", "Drifting clouds"], ["forest", "Misty forest"], ["custom", "Your picture"]];
  const sceneIndex = { lake: 0, rain: 1, clouds: 2, forest: 3, custom: 4 };

  // ------------------------------------------------------------------ scene shader
  const VERT = `#version 300 es
in vec2 a; out vec2 vUv;
void main(){ vUv = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }`;
  const FRAG = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform float uTime, uAspect, uEnergy, uPulse, uReact, uTint, uHasPic, uPicAspect;
uniform int uScene;
uniform vec3 uGlow, uGlow2;
uniform sampler2D uPic;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++){ v += a * noise(p); p = p * 2.02 + vec2(1.7, 9.2); a *= .5; } return v; }
vec3 tint(vec3 c, vec3 album){ return mix(c, c * (.55 + album * .9), uTint * .45); }

float stars(vec2 p, float t){
  vec2 g = p * 70.; vec2 id = floor(g);
  float h = hash(id);
  float tw = .55 + .45 * sin(t * (1. + h * 3.) + h * 40.);
  return smoothstep(.992, 1., h) * smoothstep(.5, .0, length(fract(g) - .5)) * tw;
}

// ---- Night lake: stars and a moon over dark hills, mirrored in slow water
vec3 lakeSky(vec2 p, float t, vec2 moon, float disc){
  vec3 top = tint(vec3(.02, .03, .09), uGlow2), hor = tint(vec3(.1, .12, .24), uGlow);
  vec3 col = mix(hor, top, smoothstep(-.05, .55, p.y));
  col += stars(p + vec2(t * .002, 0.), t) * vec3(.85, .9, 1.) * smoothstep(0., .25, p.y);
  float d = length((p - moon) * vec2(1., 1.));
  col += vec3(1., .97, .9) * smoothstep(.062, .055, d) * disc;
  col += vec3(.7, .78, 1.) * exp(-d * 9.) * .35 + tint(vec3(.4, .45, .7), uGlow2) * exp(-d * 3.) * .12;
  return col;
}
vec3 lake(vec2 uv, float t){
  vec2 p = vec2((uv.x - .5) * uAspect, uv.y - .42);
  vec2 moon = vec2(.32 * uAspect * .5, .32);
  if (p.y > 0.) {
    vec3 col = lakeSky(p, t, moon, 1.);
    float hill2 = .015 + .035 * fbm(vec2(p.x * 3. + 11., 2.));
    if (p.y < hill2) col = tint(vec3(.008, .012, .025), uGlow2);
    return col;
  }
  // water: the sky reflected, broken up by long slow ripples
  float depth = -p.y;
  float w = fbm(vec2(p.x * 3., depth * 28. / (depth + .08) - t * .35)) - .5;
  w += (fbm(vec2(p.x * 9., depth * 70. - t * .8)) - .5) * .5;
  w *= .9 + uPulse * uReact * .8;
  vec2 rp = vec2(p.x + w * .04 * (depth + .1) * 3., depth + w * .012);
  vec3 col = lakeSky(rp, t, moon, 0.) * .62;
  float hill = .015 + .035 * fbm(vec2(rp.x * 3. + 11., 2.));
  if (rp.y < hill) col = tint(vec3(.006, .01, .02), uGlow2);
  // the moon's path across the water
  float path = exp(-pow((p.x - moon.x + w * .05) * 9., 2.)) * smoothstep(-.6, 0., p.y);
  float glints = smoothstep(.55, .9, fbm(vec2(p.x * 22., depth * 120. - t * 1.4)));
  col += vec3(1., .96, .88) * path * glints * (.55 + uEnergy * uReact * .4);
  col *= 1. - depth * .5;
  return col;
}

// ---- Rainy window: soft city lights out of focus, raindrops on the glass
vec3 bokeh(vec2 p, float t){
  vec3 col = mix(tint(vec3(.03, .04, .08), uGlow2), tint(vec3(.09, .07, .12), uGlow), smoothstep(.9, -.2, p.y));
  for (int i = 0; i < 3; i++){
    float s = 5. + float(i) * 3.;
    vec2 g = p * s + vec2(float(i) * 7.3, t * .01 * float(i + 1));
    vec2 id = floor(g); vec2 f = fract(g) - .5;
    float h = hash(id + float(i) * 13.);
    if (h > .45) {
      vec2 off = vec2(hash(id + 3.), hash(id + 7.)) - .5;
      float d = length(f - off * .5);
      vec3 c = h > .8 ? vec3(1., .72, .4) : h > .62 ? uGlow : uGlow2;
      c = mix(c, vec3(1., .8, .55), .35);
      float flick = .75 + .25 * sin(t * (.5 + h) + h * 30.);
      col += c * smoothstep(.36, .25, d) * .22 * flick / (1. + float(i) * .6) * smoothstep(-.3, .3, p.y + .3);
    }
  }
  return col;
}
vec2 drops(vec2 uv, float t, float scale){
  vec2 g = uv * vec2(scale * uAspect, scale * .5);
  vec2 id = floor(g); float h = hash(id);
  g.y += t * (.15 + h * .2) + h * 9.;            // each column slides at its own pace
  id = floor(g); vec2 f = fract(g) - .5; h = hash(id);
  vec2 c = vec2((h - .5) * .6, (fract(h * 41.) - .5) * .7);
  vec2 d = (f - c) * vec2(1., 2.);
  float r = .14 + .1 * fract(h * 7.);
  float m = smoothstep(r, r * .6, length(d)) * step(.5, h);
  // a thin trail behind the moving drop
  float trail = smoothstep(.05, .0, abs(f.x - c.x)) * smoothstep(c.y, c.y + .5, f.y) * step(.5, h) * .4;
  return vec2(m, trail) ;
}
vec3 rain(vec2 uv, float t){
  vec2 p = vec2((uv.x - .5) * uAspect, uv.y - .5);
  vec2 d1 = drops(uv, t, 7.), d2 = drops(uv + 3.7, t * .8, 12.);
  // static beads of water
  vec2 sg = uv * vec2(40. * uAspect, 40.); vec2 sid = floor(sg);
  float sh = hash(sid); float bead = smoothstep(.22, .1, length(fract(sg) - .5 - (vec2(hash(sid + 1.), hash(sid + 2.)) - .5) * .4)) * step(.88, sh);
  float m = clamp(d1.x + d2.x * .7 + bead * .8, 0., 1.);
  vec2 bend = (d1.x + d2.x) > .01 ? vec2(-.12, .18) * (d1.x + d2.x) : vec2(0.);
  vec3 blurry = bokeh(p, t) * .9;
  vec3 sharp = bokeh(p * 2.2 + bend, t) * 1.7 + vec3(.02, .025, .04);
  vec3 col = mix(blurry, sharp, m);
  col *= 1. - m * (1. - m) * 1.2;                 // a darker rim round each drop
  col += vec3(.9, .95, 1.) * smoothstep(.9, 1., m) * .06;
  col += vec3(.7, .8, 1.) * (d1.y + d2.y * .5) * .05;
  col += vec3(1.) * m * .03;
  col *= .85 + uPulse * uReact * .15;
  return col;
}

// ---- Drifting clouds: a dusk sky with slow layered clouds and a low sun
vec3 clouds(vec2 uv, float t){
  vec2 p = vec2((uv.x - .5) * uAspect, uv.y);
  vec3 top = tint(vec3(.16, .2, .42), uGlow2), mid = tint(vec3(.62, .42, .55), uGlow), low = tint(vec3(1., .66, .42), uGlow);
  vec3 col = mix(low, mid, smoothstep(.0, .35, p.y));
  col = mix(col, top, smoothstep(.3, 1., p.y));
  vec2 sun = vec2(-.25 * uAspect * .5, .16);
  float sd = length(p - sun);
  col += vec3(1., .85, .6) * (exp(-sd * 14.) * .9 + exp(-sd * 3.5) * .25) * (1. + uEnergy * uReact * .2);
  for (int i = 0; i < 3; i++){
    float fi = float(i);
    float sp = .006 + fi * .006;
    vec2 q = p * vec2(1.2 + fi * .6, 2.6 + fi * 1.2) + vec2(t * sp + fi * 17., fi * 3.);
    float c = fbm(q);
    float dens = smoothstep(.48 - fi * .03, .78, c) * smoothstep(.05, .35 + fi * .15, p.y + fi * .06);
    float lit = clamp(.5 + (c - fbm(q + vec2(.03, -.05))) * 6., 0., 1.);
    vec3 cc = mix(mix(mid, top, .45) * .8, mix(low, vec3(1.), .4), lit * (1. - smoothstep(.2, .9, p.y) * .5));
    col = mix(col, cc, dens * (.75 - fi * .12));
  }
  return col;
}

// ---- Misty forest: layers of pine-covered hills with fog between and a few fireflies
float pines(float x, float seed, float scale){
  float h = fbm(vec2(x * .8 + seed, seed)) * .5;
  float tx = x * scale;
  float tree = abs(fract(tx) - .5) * 2.;
  float th = hash(vec2(floor(tx), seed));
  return h + (1. - tree) * (.05 + th * .07) * step(.25, th);
}
vec3 forest(vec2 uv, float t){
  vec2 p = vec2((uv.x - .5) * uAspect, uv.y);
  vec3 sky = mix(tint(vec3(.62, .68, .72), uGlow), tint(vec3(.28, .36, .46), uGlow2), smoothstep(.3, 1., p.y));
  vec3 col = sky;
  vec3 fogC = tint(vec3(.66, .7, .74), uGlow);
  for (int i = 0; i < 5; i++){
    float fi = float(i);
    float drift = t * .004 * (fi + 1.);
    float base = .62 - fi * .12;
    float y = base + pines(p.x + drift + fi * 5., fi * 7.1, 14. + fi * 6.) * (.22 + fi * .05) - .1;
    vec3 layer = mix(tint(vec3(.12, .2, .2), uGlow2), vec3(.02, .04, .05), fi / 4.);
    float inside = smoothstep(y + .002, y - .002, p.y);
    col = mix(col, layer, inside);
    // fog lying in the valley in front of this layer
    float fog = fbm(vec2(p.x * 1.5 - t * .01 * (fi + 1.), p.y * 4. + fi)) ;
    col = mix(col, fogC, smoothstep(base + .02, base - .2, p.y) * .28 * (.6 + fog * .8) * (1. - fi * .12));
  }
  // fireflies in the foreground
  for (int i = 0; i < 14; i++){
    float fi = float(i);
    vec2 fp = vec2(hash(vec2(fi, 1.)) - .5, hash(vec2(fi, 2.)) * .38 + .03);
    fp.x *= uAspect;
    fp += vec2(sin(t * .3 + fi * 2.1) * .05, sin(t * .4 + fi) * .03);
    float blink = pow(.5 + .5 * sin(t * (.7 + hash(vec2(fi, 3.))) + fi * 5.), 4.);
    float d = length(p - fp);
    col += vec3(1., .9, .45) * exp(-d * 90.) * blink * (.8 + uEnergy * uReact * .8);
    col += vec3(1., .85, .4) * exp(-d * 22.) * blink * .1;
  }
  return col;
}

// ---- The person's own picture, drifting very slowly, with dust in the light
vec3 picture(vec2 uv, float t){
  vec2 c = uv - .5;
  float zoom = 1.08 + .04 * sin(t * .05);
  vec2 fit = uAspect > uPicAspect ? vec2(1., uPicAspect / uAspect) : vec2(uAspect / uPicAspect, 1.);
  c = c * fit / zoom + vec2(sin(t * .03), cos(t * .027)) * .015;
  vec3 col = uHasPic > .5 ? texture(uPic, c + .5).rgb : vec3(.05, .06, .1);
  for (int i = 0; i < 18; i++){
    float fi = float(i);
    vec2 fp = vec2(hash(vec2(fi, 4.)), fract(hash(vec2(fi, 5.)) + t * (.004 + .006 * hash(vec2(fi, 6.)))));
    fp.x += sin(t * .2 + fi) * .02;
    float d = length((uv - fp) * vec2(uAspect, 1.));
    col += vec3(1., .95, .85) * exp(-d * 260.) * .35;
  }
  return col;
}

void main(){
  vec2 uv = vUv;
  float t = uTime;
  vec3 col;
  if (uScene == 0) col = lake(uv, t);
  else if (uScene == 1) col = rain(uv, t);
  else if (uScene == 2) col = clouds(uv, t);
  else if (uScene == 3) col = forest(uv, t);
  else col = picture(uv, t);
  col *= 1. - .28 * smoothstep(.5, 1.2, length((uv - .5) * vec2(1.2, 1.)) * 1.4);
  col += (hash(uv * 900. + fract(t)) - .5) * .012;   // a little grain so gradients do not band
  o = vec4(col, 1.);
}`;

  let gl = null, prog = null, U = {}, picTex = null, picUrl = "", picAspect = 1, hasPic = 0;
  function setupGL() {
    if (gl) return !!prog;
    gl = sceneCanvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) return false;
    try {
      const make = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
      prog = gl.createProgram();
      gl.attachShader(prog, make(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, make(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    } catch (error) { console.warn("Scenery shader failed", error); prog = null; return false; }
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const name of ["uTime", "uAspect", "uEnergy", "uPulse", "uReact", "uTint", "uHasPic", "uPicAspect", "uScene", "uGlow", "uGlow2", "uPic"]) U[name] = gl.getUniformLocation(prog, name);
    picTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, picTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([12, 14, 24, 255]));
    return true;
  }
  function loadPicture() {
    const url = settings.sceneryCustomPicture || "";
    if (!gl || url === picUrl) return;
    picUrl = url; hasPic = 0;
    if (!url) return;
    const image = new Image();
    image.onload = () => {
      if (picUrl !== url) return;
      gl.bindTexture(gl.TEXTURE_2D, picTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
      picAspect = (image.naturalWidth || 1) / (image.naturalHeight || 1);
      hasPic = 1;
    };
    image.src = url;
  }
  function currentScene() {
    const want = settings.sceneryScene || "lake";
    return want === "custom" && !settings.sceneryCustomPicture ? "lake" : want;
  }

  // ------------------------------------------------------------------ lyrics at the side
  let shownKey = "", wordEls = [], snap = null;
  function renderLyrics() {
    if (settings.sceneryLyrics === false || typeof window.floatingLyricsSnapshot !== "function") { lyricBox.hidden = true; return; }
    lyricBox.hidden = false;
    snap = window.floatingLyricsSnapshot();
    const key = [snap.track, snap.idx, snap.cur?.text || snap.idle].join("|");
    if (key !== shownKey) {
      shownKey = key;
      const block = document.createElement("div");
      block.className = "scnBlock";
      const prev = document.createElement("div"); prev.className = "scnPrev"; prev.textContent = snap.prev || "";
      const cur = document.createElement("div"); cur.className = "scnCur";
      const next = document.createElement("div"); next.className = "scnNext"; next.textContent = snap.next || "";
      wordEls = [];
      if (snap.cur) {
        const words = Array.isArray(snap.cur.words) && snap.cur.words.length ? snap.cur.words : [{ text: snap.cur.text, t: snap.cur.t, end: snap.cur.end }];
        words.forEach((word, i) => {
          const span = document.createElement("span");
          span.className = "w";
          span.textContent = word.text + (i < words.length - 1 ? " " : "");
          cur.appendChild(span);
          wordEls.push({ el: span, t: word.t, end: Math.max(word.t + .05, word.end) });
        });
      } else cur.textContent = snap.idle || "♪";
      block.append(prev, cur, next);
      lyricBox.querySelectorAll(".scnBlock").forEach((old) => {
        if (reduced()) { old.remove(); return; }
        old.classList.add("out");
        setTimeout(() => old.remove(), 900);
      });
      lyricBox.appendChild(block);
    }
    const t = snap.t;
    for (const w of wordEls) {
      const p = Math.max(0, Math.min(1, (t - w.t) / (w.end - w.t)));
      w.el.style.setProperty("--p", p.toFixed(3));
    }
  }

  // ------------------------------------------------------------------ halo in the middle
  const halo = window.HaloDraw.create();
  const hctx = haloCanvas.getContext("2d");
  let art = null, artUrl = "";
  function ensureArt() {
    const url = (typeof trackerLiveNow !== "undefined" && trackerLiveNow?.artwork) || (typeof lastArtwork !== "undefined" ? lastArtwork : "") || "";
    if (url === artUrl) return;
    artUrl = url; art = null;
    if (!url) return;
    const image = new Image();
    image.onload = () => { if (artUrl === url) art = image; };
    image.src = url;
  }

  // ------------------------------------------------------------------ loop
  let open = false, raf = 0, last = performance.now(), phase = 0, energy = 0, skip = false;
  const norm = (c) => c.map((v) => v / 255);
  function frame(now) {
    if (!open) return;
    if (!reduced()) raf = requestAnimationFrame(frame);
    const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now;
    if (document.hidden) return;
    const sig = live() ? live().signals(now / 1000) : { bands: new Float32Array(48), flow: 0, pulse: 0, impact: 0, drop: 0, energy: 0 };
    const react = (settings.sceneryMusic ?? 40) / 100;
    energy += ((sig.energy * .7 + sig.flow * .3) - energy) * Math.min(1, dt * 1.5);
    phase += dt * (1 + energy * react * .4);
    renderLyrics();
    songEl.textContent = (typeof trackerLiveNow !== "undefined" && trackerLiveNow?.title) ? `${trackerLiveNow.title}${trackerLiveNow.artist ? " · " + trackerLiveNow.artist : ""}` : $("title")?.textContent || "";
    // the scene is slow, so half the frame rate is plenty and keeps the Mac cool
    skip = !skip;
    if (prog && (!skip || reduced())) {
      loadPicture();
      const battery = document.body.dataset.performance === "battery";
      const scale = battery ? .4 : .6;
      const w = Math.max(2, Math.round(sceneCanvas.clientWidth * scale)), h = Math.max(2, Math.round(sceneCanvas.clientHeight * scale));
      if (sceneCanvas.width !== w || sceneCanvas.height !== h) { sceneCanvas.width = w; sceneCanvas.height = h; }
      gl.viewport(0, 0, w, h);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, picTex);
      gl.uniform1i(U.uPic, 0);
      gl.uniform1f(U.uTime, reduced() ? 20 : phase); gl.uniform1f(U.uAspect, w / h);
      gl.uniform1f(U.uEnergy, Math.min(1, energy)); gl.uniform1f(U.uPulse, Math.min(1, sig.pulse)); gl.uniform1f(U.uReact, react);
      gl.uniform1f(U.uTint, settings.sceneryAlbumTint === false ? 0 : 1);
      gl.uniform1f(U.uHasPic, hasPic); gl.uniform1f(U.uPicAspect, picAspect);
      gl.uniform1i(U.uScene, sceneIndex[currentScene()] ?? 0);
      gl.uniform3fv(U.uGlow, norm(live()?.colour("--glow", "255,120,140") || [255, 120, 140]));
      gl.uniform3fv(U.uGlow2, norm(live()?.colour("--glow2", "120,160,255") || [120, 160, 255]));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    // halo
    const dpr = Math.min(document.body.dataset.performance === "battery" ? 1 : 1.5, window.devicePixelRatio || 1);
    const hw = Math.round(haloCanvas.clientWidth * dpr), hh = Math.round(haloCanvas.clientHeight * dpr);
    if (haloCanvas.width !== hw || haloCanvas.height !== hh) { haloCanvas.width = hw; haloCanvas.height = hh; }
    hctx.clearRect(0, 0, hw, hh);
    if (settings.sceneryHalo !== false) {
      ensureArt();
      const side = settings.sceneryLyricsSide === "right" ? -1 : 1;
      const lyricsOn = settings.sceneryLyrics !== false;
      // the ring sits in the middle; with lyrics on one side it leans a little towards the other so neither crowds
      const cx = hw * (lyricsOn ? .5 + side * .1 : .5), cy = hh * .5;
      halo.draw(hctx, hw, hh, dpr, dt, {
        cx, cy, R: Math.min(hw, hh) * .15, shape: settings.haloShape || "circle", k: Math.min(1, (settings.haloIntensity ?? 70) / 100 * (.6 + react * .6)),
        cover: settings.haloCover !== false, art, glow: live()?.colour("--glow", "255,120,140"), glow2: live()?.colour("--glow2", "120,160,255"),
      }, sig);
    }
  }

  // ------------------------------------------------------------------ open / close
  let idleTimer = 0;
  function wake() {
    root.classList.add("awake");
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => root.classList.remove("awake"), 2600);
  }
  function applySettings() {
    root.dataset.side = settings.sceneryLyricsSide === "right" ? "right" : "left";
    const scene = currentScene();
    root.dataset.scene = scene;
    nameEl.textContent = (SCENES.find(([key]) => key === scene) || SCENES[0])[1];
  }
  function openScenery() {
    if (open) return;
    if ($("settings").classList.contains("open")) closeSettings();
    if ($("queuePanel")?.classList.contains("open")) closeQueuePanel();
    open = true;
    setupGL();
    applySettings();
    shownKey = "";
    lyricBox.querySelectorAll(".scnBlock").forEach((old) => old.remove());
    root.hidden = false;
    void root.offsetWidth;
    root.classList.add("open");
    document.body.classList.add("scenery-open");
    wake();
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function closeScenery() {
    if (!open) return;
    open = false;
    cancelAnimationFrame(raf);
    root.classList.remove("open");
    document.body.classList.remove("scenery-open");
    setTimeout(() => { if (!open) root.hidden = true; }, 700);
  }
  function stepScene(dir) {
    const keys = SCENES.map(([key]) => key).filter((key) => key !== "custom" || settings.sceneryCustomPicture);
    const i = Math.max(0, keys.indexOf(currentScene()));
    window.tracker.setSettings({ sceneryScene: keys[(i + dir + keys.length) % keys.length] });
  }
  async function chooseSceneryPicture() {
    const result = await window.tracker.chooseLyricsBackground().catch((error) => ({ ok: false, error: error?.message }));
    if (result?.canceled) return;
    if (!result?.ok) { showToast(`SCENERY: ${result?.error || "IMPORT FAILED"}`); return; }
    window.tracker.setSettings({ sceneryCustomPicture: result.url, sceneryScene: "custom" });
    showToast("SCENERY PICTURE READY");
  }
  function clearSceneryPicture() {
    window.tracker.setSettings({ sceneryCustomPicture: "", ...(settings.sceneryScene === "custom" ? { sceneryScene: "lake" } : {}) });
  }

  root.addEventListener("mousemove", wake);
  root.querySelector(".scnClose").addEventListener("click", closeScenery);
  root.querySelector(".scnPrevScene").addEventListener("click", () => stepScene(-1));
  root.querySelector(".scnNextScene").addEventListener("click", () => stepScene(1));
  root.querySelector(".scnPlay").addEventListener("click", () => window.tracker.control("playpause"));
  $("sceneryBtn")?.addEventListener("click", openScenery);
  window.addEventListener("keydown", (e) => {
    if (e.target && (["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName) || e.target.isContentEditable)) return;
    if (open && e.key === "Escape") { e.stopImmediatePropagation(); closeScenery(); return; }
    if (e.key === "c" || e.key === "C") { if (e.metaKey || e.ctrlKey) return; open ? closeScenery() : openScenery(); e.stopImmediatePropagation(); return; }
    if (open && e.key === "ArrowUp") { stepScene(-1); e.preventDefault(); e.stopImmediatePropagation(); }
    if (open && e.key === "ArrowDown") { stepScene(1); e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  window.Scenery = { open: openScenery, close: closeScenery, isOpen: () => open, applySettings, choosePicture: chooseSceneryPicture, clearPicture: clearSceneryPicture };
})();
