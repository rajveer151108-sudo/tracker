// Fonts for the floating lyrics box. Every one of them ships with macOS, so nothing has to be bundled, and each has a
// fallback stack in case a font is missing. "follow" uses whatever font Afterglow itself is using.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.LyricFonts = api;
})(typeof window !== "undefined" ? window : globalThis, function createLyricFonts() {
  const SANS = 'ui-sans-serif, system-ui, -apple-system, sans-serif';
  const SERIF = 'ui-serif, Georgia, "Times New Roman", serif';
  const stack = (names, generic) => names.map((n) => `"${n}"`).join(", ") + ", " + generic;

  // key, label, css font-family, weight (and optional style)
  const FONTS = [
    { key: "sans", label: "System sans", css: SANS, weight: 800 },
    { key: "round", label: "Rounded", css: 'ui-rounded, "SF Pro Rounded", system-ui, sans-serif', weight: 800 },
    { key: "helvetica", label: "Helvetica Neue", css: stack(["Helvetica Neue", "Helvetica"], "Arial, sans-serif"), weight: 700 },
    { key: "avenir", label: "Avenir Next", css: stack(["Avenir Next", "Avenir"], "sans-serif"), weight: 700 },
    { key: "futura", label: "Futura", css: stack(["Futura"], "sans-serif"), weight: 700 },
    { key: "gillsans", label: "Gill Sans", css: stack(["Gill Sans"], "sans-serif"), weight: 700 },
    { key: "optima", label: "Optima", css: stack(["Optima"], "sans-serif"), weight: 700 },
    { key: "trebuchet", label: "Trebuchet", css: stack(["Trebuchet MS"], "sans-serif"), weight: 700 },
    { key: "verdana", label: "Verdana", css: stack(["Verdana"], "sans-serif"), weight: 700 },
    { key: "impact", label: "Impact", css: stack(["Impact", "Haettenschweiler"], "sans-serif"), weight: 400 },
    { key: "serif", label: "System serif", css: SERIF, weight: 700 },
    { key: "georgia", label: "Georgia", css: stack(["Georgia"], "serif"), weight: 700 },
    { key: "palatino", label: "Palatino", css: stack(["Palatino", "Palatino Linotype"], "serif"), weight: 700 },
    { key: "baskerville", label: "Baskerville", css: stack(["Baskerville"], "serif"), weight: 700 },
    { key: "didot", label: "Didot", css: stack(["Didot"], "serif"), weight: 700 },
    { key: "bodoni", label: "Bodoni", css: stack(["Bodoni 72", "Bodoni MT"], "serif"), weight: 700 },
    { key: "hoefler", label: "Hoefler Text", css: stack(["Hoefler Text"], "serif"), weight: 700 },
    { key: "times", label: "Times", css: stack(["Times New Roman", "Times"], "serif"), weight: 700 },
    { key: "rockwell", label: "Rockwell", css: stack(["Rockwell"], "serif"), weight: 700 },
    { key: "typewriter", label: "Typewriter", css: stack(["American Typewriter"], "serif"), weight: 700 },
    { key: "copperplate", label: "Copperplate", css: stack(["Copperplate"], "serif"), weight: 700 },
    { key: "snell", label: "Snell Roundhand", css: stack(["Snell Roundhand"], "cursive"), weight: 700 },
    { key: "brush", label: "Brush Script", css: stack(["Brush Script MT"], "cursive"), weight: 400, style: "italic" },
    { key: "bradley", label: "Bradley Hand", css: stack(["Bradley Hand"], "cursive"), weight: 700 },
    { key: "noteworthy", label: "Noteworthy", css: stack(["Noteworthy"], "cursive"), weight: 700 },
    { key: "markerfelt", label: "Marker Felt", css: stack(["Marker Felt"], "fantasy"), weight: 400 },
    { key: "chalkboard", label: "Chalkboard", css: stack(["Chalkboard SE", "Chalkboard"], "sans-serif"), weight: 700 },
    { key: "chalkduster", label: "Chalkduster", css: stack(["Chalkduster"], "fantasy"), weight: 400 },
    { key: "papyrus", label: "Papyrus", css: stack(["Papyrus"], "fantasy"), weight: 400 },
    { key: "mono", label: "Mono", css: 'ui-monospace, "SF Mono", Menlo, monospace', weight: 700 },
    { key: "courier", label: "Courier", css: stack(["Courier New", "Courier"], "monospace"), weight: 700 },
  ];

  const keys = () => FONTS.map((f) => f.key);
  const byKey = (key) => FONTS.find((f) => f.key === key) || null;
  // `follow` is the default: use the same font as the rest of Afterglow.
  const options = () => [["follow", "Same as Afterglow"], ...FONTS.map((f) => [f.key, f.label])];
  // CSS for a key; `fallbackKey` is the font Afterglow itself is using ("sans", "serif" or "round").
  function resolve(key, fallbackKey) {
    const font = byKey(key === "follow" || !key ? fallbackKey : key) || byKey("sans");
    return { family: font.css, weight: font.weight, style: font.style || "normal" };
  }
  return { FONTS, keys, byKey, options, resolve };
});
