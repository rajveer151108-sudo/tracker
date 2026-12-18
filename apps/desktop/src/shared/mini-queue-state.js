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

  // How many songs are still ahead of the marker in the retained list.
  function remaining(snapshot) {
    return snapshot ? Math.max(0, snapshot.items.length - 1 - snapshot.index) : 0;
  }

  // The list should always have a full set of songs to show ahead of the playing one.
  function needsTopUp(snapshot, want = UPCOMING) {
    return !snapshot || remaining(snapshot) < want;
  }

  // Add the songs Spotify now says are coming up to the end of the retained list. Songs already in the list keep their
  // place, only the ones we do not have yet are added, and old history is trimmed so the list does not grow for ever.
  function extend(snapshot, upcoming) {
    if (!snapshot) return snapshot;
    const known = new Set(snapshot.items.map((t) => t.uri));
    const fresh = [];
    for (const track of upcoming || []) {
      if (!track?.uri || known.has(track.uri)) continue;
      known.add(track.uri); fresh.push(track);
    }
    const start = Math.max(0, snapshot.index - HISTORY);
    const items = [...snapshot.items.slice(start), ...fresh];
    return { items, index: snapshot.index - start };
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

  return { HISTORY, UPCOMING, buildSnapshot, follow, remaining, needsTopUp, extend, target, select };
});
