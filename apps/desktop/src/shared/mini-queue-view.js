// Mini queue: a disc with the queue curving around it. Every song is a circle filled with its cover and its name
// next to it; pressing a circle plays that song. Used in the app and in the floating window.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MiniQueueView = api;
})(typeof window !== "undefined" ? window : globalThis, function createMiniQueueView() {
  const COUNT = 7;       // the playing song plus the six after it
  const SWEEP = 64;      // the songs sit on an arc from -SWEEP to +SWEEP degrees around the disc
  const RADIUS = .46;    // arc radius as a fraction of the queue height
  const DISC_X = .3;     // disc centre, as a fraction of the queue height, from the side it is anchored to
  const WIDTH = 1.75;    // queue width as a multiple of its height

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };

  // Position of the song `offset` places after the playing one, as fractions of the queue height measured from the
  // disc centre: x outwards (away from the side the disc is on), y downwards. The songs are spread evenly
  // around a circle, so no two touch.
  function slotPos(offset) {
    // the playing song has an extra line ("NOW PLAYING"), so the next one is set a little further round
    const GAP = 27, step = (2 * SWEEP - GAP) / (COUNT - 2);
    const deg = offset <= 0 ? -SWEEP : -SWEEP + GAP + (offset - 1) * step;
    const angle = deg * Math.PI / 180;
    return { x: +(Math.cos(angle) * RADIUS).toFixed(4), y: +(Math.sin(angle) * RADIUS).toFixed(4) };
  }

  // "Rays" style: the disc stays and every song name is written along a line fanning out from it, like sun rays.
  const RAY_FROM = -40, RAY_TO = 50;   // the rays fan from RAY_FROM to RAY_TO degrees (the names sit above their lines, so the fan leans down a little)
  const RAY_START = .29;  // where a ray starts, from the disc centre, as a fraction of the queue height
  // Angle (degrees, clockwise) and length (fraction of the queue height) of the ray for the song `offset` places on.
  // Steep rays have less room above or below, so they are shorter and the flat ones can run long.
  function rayPos(offset) {
    const deg = RAY_FROM + Math.max(0, Math.min(COUNT - 1, offset)) * ((RAY_TO - RAY_FROM) / (COUNT - 1));
    const rad = deg * Math.PI / 180, sin = Math.abs(Math.sin(rad));
    // an upward ray also needs room for the name written above it
    const lift = deg < 0 ? .056 * Math.cos(rad) : 0;
    const room = sin < .05 ? 1 : (.455 - lift - RAY_START * sin) / sin;
    return { deg: +deg.toFixed(2), len: +Math.max(.22, Math.min(1, room)).toFixed(3) };
  }

  function create(container, onAction) {
    container.classList.add("mq");
    container.replaceChildren();
    const cd = el("div", "mq-cd");
    const label = el("div", "mq-label");
    const hole = el("i", "mq-hole");
    cd.append(label, hole);
    cd.title = "Play / pause";
    const list = el("div", "mq-list");
    container.append(cd, list);
    const setSide = (side) => container.classList.toggle("mq-flip", side === "right");
    const setStyle = (style) => container.classList.toggle("mq-rays", style !== "circles");
    setStyle("rays");
    cd.addEventListener("click", () => onAction("toggle"));
    cd.addEventListener("dblclick", () => onAction("refresh"));

    const rows = new Map();

    function update(state) {
      const items = state?.items || [];
      const index = Math.max(0, Math.min(items.length - 1, state?.index || 0));
      const current = items[index];
      container.classList.toggle("is-playing", !!state?.playing);
      container.classList.toggle("is-empty", !current);
      if (state?.glow) container.style.setProperty("--mq-glow", state.glow);
      label.style.backgroundImage = current?.image ? `url("${String(current.image).replace(/"/g, "%22")}")` : "";
      const keep = new Set();
      items.forEach((track, i) => {
        const offset = i - index;
        if (offset < 0 || offset >= COUNT) return;
        const key = track.uri;
        keep.add(key);
        let row = rows.get(key);
        if (!row) {
          row = el("button", "mq-row");
          row.type = "button";
          const img = el("img"); img.alt = "";
          const dot = el("span", "mq-dot"); dot.append(img);
          const text = el("span", "mq-text");
          text.append(el("strong"), el("small"));
          row.append(dot, text);
          row.addEventListener("click", () => onAction("jump", row._index));
          rows.set(key, row);
          list.append(row);
        }
        row._index = i;
        const img = row.querySelector("img");
        if (img.getAttribute("src") !== (track.image || "")) img.setAttribute("src", track.image || "");
        row.querySelector("strong").textContent = track.title || "Unknown track";
        row.querySelector("small").textContent = track.artist || "";
        row.title = `${track.title} - ${track.artist}`;
        const pos = slotPos(offset);
        row.style.setProperty("--x", String(pos.x));
        row.style.setProperty("--y", String(pos.y));
        row.style.setProperty("--d", String(Math.min(6, Math.abs(offset))));
        const ray = rayPos(offset);
        row.style.setProperty("--a", String(ray.deg));
        row.style.setProperty("--len", String(ray.len));
        row.classList.toggle("is-current", offset === 0);
        row.style.zIndex = String(10 - Math.min(9, Math.abs(offset)));
      });
      for (const [key, row] of rows) {
        if (!keep.has(key)) { row.remove(); rows.delete(key); }
      }
    }
    return { update, setSide, setStyle };
  }

  return { slotPos, rayPos, create, COUNT, WIDTH, DISC_X };
});
