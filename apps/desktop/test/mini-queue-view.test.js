const assert = require("node:assert/strict");
const test = require("node:test");
const V = require("../src/shared/mini-queue-view");

test("rays never run out of room, whichever way the fan points", () => {
  for (let angle = -180; angle <= 180; angle += 15) {
    for (let offset = 0; offset < V.COUNT; offset++) {
      const ray = V.rayPos(offset, { angle, cx: .875, cy: .875, w: 1.75, h: 1.75 });
      assert.ok(ray.len >= .22 && ray.len <= 1, `angle ${angle} offset ${offset}: ${ray.len}`);
      assert.ok(ray.deg >= -90 && ray.deg <= 90, `text stays upright at ${angle}/${offset}: ${ray.deg}`);
    }
  }
});

test("a fan pointing right reads top to bottom, and pointing left it is mirrored", () => {
  const right = Array.from({ length: V.COUNT }, (_, i) => V.rayPos(i, { angle: 0 }).deg);
  assert.deepEqual([...right].sort((a, b) => a - b), right);
  assert.ok(right.every((d) => d > -90 && d < 90));
  const left = Array.from({ length: V.COUNT }, (_, i) => V.rayPos(i, { angle: 180, cx: 1.45 }));
  assert.ok(left.every((r) => r.back && r.len > .22));
  assert.deepEqual(left.map((r) => r.deg), right.map((d) => -d));
});

test("rays that point towards a nearby edge are kept short", () => {
  const near = V.rayPos(3, { angle: 0, cx: 1.5, cy: .5, w: 1.75, h: 1 });
  const far = V.rayPos(3, { angle: 0, cx: .3, cy: .5, w: 1.75, h: 1 });
  assert.ok(near.len < far.len);
});
