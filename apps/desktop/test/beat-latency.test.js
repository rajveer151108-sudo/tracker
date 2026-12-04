const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const read = (...parts) => fs.readFileSync(path.join(__dirname, "..", ...parts), "utf8");

// These guard the beat -> glow latency work: a hit must not wait for the
// regular send slot, and the overlay must draw a fresh hit on its next frame.
test("beat hits are sent immediately and keep their peak", () => {
  const src = read("src/renderer/components/beat.js");
  assert.match(src, /if \(beatHit \|\| \(dropFlash > 0\.35 && prevDropFlash <= 0\.35\)\) sendUrgent = true;/);
  assert.match(src, /tNow - lastSend > \(sendUrgent \? 8 : 33\)/);
  assert.match(src, /if \(sendPeak > motion\.impact\) motion\.impact = sendPeak;/);
});

test("overlay draws a fresh hit without waiting for the frame limiter", () => {
  const src = read("src/overlay/app.js");
  assert.match(src, /onsetPending = true;/);
  assert.match(src, /if \(!onsetPending && tNow - lastFrameT < wantedMs - 1\) return;/);
});
