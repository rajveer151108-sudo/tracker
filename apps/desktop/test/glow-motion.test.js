const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const read = (...parts) => fs.readFileSync(path.join(__dirname, "..", ...parts), "utf8");

test("glow overlay keeps two layers so styles can crossfade", () => {
  const html = read("overlay.html");
  assert.match(html, /id="layerA"/);
  assert.match(html, /id="layerB"/);
  const app = read("src/overlay/app.js");
  assert.match(app, /function setStyle\(next\)/);
  assert.match(app, /hideLayer\(outgoing, false\)/);
  const css = read("src/overlay/styles.css");
  assert.match(css, /\.layer\.shown \{ opacity: 1;/);
});

test("rotation speed rides a smoothed playback rate instead of changing durations", () => {
  const app = read("src/overlay/app.js");
  assert.match(app, /const rateOf = \(t\) =>/);
  assert.match(app, /updatePlaybackRate/);
  assert.doesNotMatch(app, /animationDuration/);
});

test("tempo and pull travel from the analyser to the glow window", () => {
  assert.match(read("src/renderer/components/beat.js"), /tempo: motionTempo/);
  assert.match(read("src/renderer/components/beat.js"), /pull: Math\.min\(1, motionPull/);
  assert.match(read("main.js"), /"sibilance", "tempo", "pull"/);
  assert.match(read("src/overlay/app.js"), /motion\.tempo/);
});

test("Flow streak and Prism facets keep their original treatments", () => {
  const css = read("src/overlay/styles.css");
  assert.match(css, /\.frame\[data-mode="flowline"\] \.flow \{ opacity: var\(--streak-o, \.98\); stroke-width: var\(--frame-w, 10px\);/);
  assert.match(css, /conic-gradient\(from var\(--prism-turn,0deg\), rgba\(var\(--atmo-a\),\.98\), transparent 13%, rgba\(255,255,255,\.64\) 21%/);
});
