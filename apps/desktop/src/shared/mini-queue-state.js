// Pure helpers for the mini queue's retained list. Clicking a song moves the
// marker; it never rebuilds or reorders the list.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MiniQueueState = api;
})(typeof window !== "undefined" ? window : globalThis, function createMiniQueueState() {
  const HISTORY = 2, UPCOMING = 7;

  function buildSnapshot(played, current, upcoming) {
    if (!current?.uri) return null;
    const before = (played || []).filter((t) => t?.uri && t.uri !== current.uri).slice(-HISTORY);
    const after = (upcoming || []).filter((t) => t?.uri && t.uri !== current.uri).slice(0, UPCOMING);
    return { items: [...before, current, ...after], index: before.length };
  }

  // The list is kept while the playing song is one we already show; only an unknown song asks for a rebuild.
  function follow(snapshot, uri) {
    if (!snapshot || !uri) return { snapshot, rebuild: !!uri };
    if (snapshot.items[snapshot.index]?.uri === uri) return { snapshot, rebuild: false };
    const found = snapshot.items.findIndex((t) => t.uri === uri);
    if (found < 0) return { snapshot, rebuild: true };
    return { snapshot: { ...snapshot, index: found }, rebuild: false };
  }

  function target(snapshot, direction) {
    if (!snapshot) return null;
    const index = snapshot.index + direction;
    if (index < 0 || index >= snapshot.items.length) return null;
    return { index, track: snapshot.items[index] };
  }

  function select(snapshot, index) {
    if (!snapshot || index < 0 || index >= snapshot.items.length) return snapshot;
    return { ...snapshot, index };
  }

  return { HISTORY, UPCOMING, buildSnapshot, follow, target, select };
});
