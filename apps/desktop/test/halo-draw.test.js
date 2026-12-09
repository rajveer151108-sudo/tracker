const assert = require("node:assert/strict");
const test = require("node:test");
const { SHAPES, shapeRadius, mixColour } = require("../src/shared/halo-draw");

test("every halo shape has a sane, closed outline", () => {
  for (const shape of SHAPES) {
    for (let i = 0; i < 360; i++) {
      const r = shapeRadius(shape, (i / 360) * Math.PI * 2);
      assert.ok(Number.isFinite(r) && r > .7 && r < 1.7, `${shape} at ${i}: ${r}`);
    }
    assert.ok(Math.abs(shapeRadius(shape, 0) - shapeRadius(shape, Math.PI * 2)) < 1e-9, shape + " closes");
  }
});

test("the circle is exactly round and the diamond points up and out", () => {
  assert.equal(shapeRadius("circle", 1.234), 1);
  assert.ok(shapeRadius("diamond", 0) > shapeRadius("diamond", Math.PI / 4));
});

test("mixColour blends between the two album colours", () => {
  assert.deepEqual(mixColour([255, 0, 0], [0, 0, 255], 0), [255, 0, 0]);
  assert.deepEqual(mixColour([255, 0, 0], [0, 0, 255], 1), [0, 0, 255]);
  assert.deepEqual(mixColour([200, 100, 0], [0, 100, 200], .5), [100, 100, 100]);
});
