const assert = require("node:assert/strict");
const test = require("node:test");
const F = require("../src/shared/lyric-fonts");

test("every floating-lyrics font has a name, a fallback stack and a sensible weight", () => {
  assert.ok(F.FONTS.length >= 25);
  const seen = new Set();
  for (const font of F.FONTS) {
    assert.ok(!seen.has(font.key), "duplicate key " + font.key);
    seen.add(font.key);
    assert.ok(font.label && font.css.includes(","), font.key);
    assert.ok([400, 700, 800].includes(font.weight), font.key);
  }
});

test("follow uses the font Afterglow is using, and unknown keys fall back to sans", () => {
  assert.equal(F.resolve("follow", "serif").family, F.byKey("serif").css);
  assert.equal(F.resolve("futura", "serif").family, F.byKey("futura").css);
  assert.equal(F.resolve("nonsense", "nonsense").family, F.byKey("sans").css);
  assert.equal(F.options()[0][0], "follow");
});
