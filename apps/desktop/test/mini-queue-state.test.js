const assert = require("node:assert/strict");
const test = require("node:test");
const Q = require("../src/shared/mini-queue-state");

const t = (n) => ({ uri: "spotify:track:" + n, title: "T" + n });

test("the snapshot lists recent songs, the current song and what is next", () => {
  const s = Q.buildSnapshot([t(1), t(2), t(3)], t(4), [t(5), t(6), t(4), t(7)]);
  assert.deepEqual(s.items.map((x) => x.title), ["T2", "T3", "T4", "T5", "T6", "T7"]);
  assert.equal(s.index, 2);
});

test("clicking a song moves the marker and keeps the list exactly as it was", () => {
  const s = Q.buildSnapshot([t(1)], t(2), [t(3), t(4), t(5)]);
  const clicked = Q.select(s, 3);
  assert.equal(clicked.index, 3);
  assert.deepEqual(clicked.items, s.items);
  const followed = Q.follow(clicked, "spotify:track:5");
  assert.equal(followed.rebuild, false);
  assert.deepEqual(followed.snapshot.items, s.items);
});

test("the list follows playback inside it and only rebuilds for an unknown song", () => {
  const s = Q.buildSnapshot([], t(1), [t(2), t(3)]);
  assert.equal(Q.follow(s, "spotify:track:3").snapshot.index, 2);
  assert.equal(Q.follow(s, "spotify:track:99").rebuild, true);
});

test("back and next stop at the ends of the list", () => {
  const s = Q.buildSnapshot([], t(1), [t(2)]);
  assert.equal(Q.target(s, -1), null);
  assert.equal(Q.target(s, 1).track.title, "T2");
  assert.equal(Q.target(Q.select(s, 1), 1), null);
});

test("the list is topped up with new songs without moving the ones already shown", () => {
  const snap = { items: [t(1), t(2), t(3), t(4), t(5)], index: 3 };
  assert.equal(Q.remaining(snap), 1);
  assert.equal(Q.needsTopUp(snap), true);
  const next = Q.extend(snap, [t(5), t(6), t(7), t(3), t(8)]);
  assert.deepEqual(next.items.map((x) => x.title), ["T2", "T3", "T4", "T5", "T6", "T7", "T8"]);
  assert.equal(next.items[next.index].title, "T4");
  assert.equal(Q.needsTopUp({ items: Array.from({ length: 10 }, (_, i) => t(i)), index: 2 }), false);
  assert.equal(Q.extend(null, [t(1)]), null);
});
