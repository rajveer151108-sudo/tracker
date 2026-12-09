// Picks the colour for the sung part of the floating lyrics: the album's primary colour, unless that is too close to the
// text colour to be seen, then the secondary, and if both are too close a contrasting colour made from the primary.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.HighlightColour = api;
})(typeof window !== "undefined" ? window : globalThis, function createHighlightColour() {
  const MIN_DISTANCE = 110; // out of about 441 (black to white): closer than this and the colours read as the same

  const parseHex = (hex) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
    if (!m) return [255, 255, 255];
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const toArray = (c) => (Array.isArray(c) && c.length >= 3 ? c.slice(0, 3).map((v) => Math.max(0, Math.min(255, Number(v) || 0))) : null);
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const luminance = (c) => (.2126 * c[0] + .7152 * c[1] + .0722 * c[2]) / 255;

  function hslToRgb(h, s, l) {
    const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return [f(0) * 255, f(8) * 255, f(4) * 255].map(Math.round);
  }
  function rgbToHue(c) {
    const [r, g, b] = c.map((v) => v / 255), max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    if (!d) return 0;
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  }

  // `text` is the text colour (hex); `primary` and `secondary` are [r, g, b] arrays (either may be missing).
  function pick(text, primary, secondary) {
    const t = parseHex(text), p = toArray(primary), s = toArray(secondary);
    if (p && distance(p, t) >= MIN_DISTANCE) return p;
    if (s && distance(s, t) >= MIN_DISTANCE) return s;
    // both match the text: turn the hue half way round and set the lightness so it stands out from the text
    const hue = (rgbToHue(p || s || [255, 122, 144]) + 180) % 360;
    const light = luminance(t) > .55 ? .5 : .68;
    const other = hslToRgb(hue, .85, light);
    if (distance(other, t) >= MIN_DISTANCE) return other;
    return luminance(t) > .55 ? [255, 122, 144] : [60, 200, 255];
  }
  return { pick, distance, parseHex, MIN_DISTANCE };
});
