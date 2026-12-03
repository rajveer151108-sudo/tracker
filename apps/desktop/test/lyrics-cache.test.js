const assert = require("node:assert/strict");
const test = require("node:test");
const { boundedCache } = require("../src/main/lyrics-service");

test("lyric caches drop their oldest entries past the limit", () => {
  const cache = boundedCache(3);
  for (const key of ["a", "b", "c", "d"]) cache.set(key, key.toUpperCase());
  assert.equal(cache.size, 3);
  assert.equal(cache.has("a"), false);
  assert.equal(cache.get("d"), "D");
});

test("re-setting a key keeps it as the newest entry", () => {
  const cache = boundedCache(2);
  cache.set("a", 1).set("b", 2).set("a", 3).set("c", 4);
  assert.equal(cache.has("b"), false);
  assert.equal(cache.get("a"), 3);
});
