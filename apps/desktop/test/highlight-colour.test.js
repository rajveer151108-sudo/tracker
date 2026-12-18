const assert = require("node:assert/strict");
const test = require("node:test");
const H = require("../src/shared/highlight-colour");

test("the album's primary colour is used when it stands out from the text", () => {
  assert.deepEqual(H.pick("#ffffff", [255, 120, 140], [120, 160, 255]), [255, 120, 140]);
});

test("a primary colour that matches white text gives way to the secondary", () => {
  assert.deepEqual(H.pick("#ffffff", [250, 250, 250], [120, 160, 255]), [120, 160, 255]);
});

test("when both match the text a contrasting colour is made", () => {
  const c = H.pick("#ffffff", [250, 250, 250], [245, 245, 240]);
  assert.ok(H.distance(c, [255, 255, 255]) >= H.MIN_DISTANCE);
  const dark = H.pick("#101010", [20, 20, 20], [10, 10, 10]);
  assert.ok(H.distance(dark, [16, 16, 16]) >= H.MIN_DISTANCE);
});

test("missing album colours still give a usable colour", () => {
  const c = H.pick("#ffffff", null, null);
  assert.ok(H.distance(c, [255, 255, 255]) >= H.MIN_DISTANCE);
});
