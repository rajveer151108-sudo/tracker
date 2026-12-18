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

  // "Rays" style: the disc stays and every song is written along a line fanning out from it, like sun rays. The fan can
  // point any way round the disc (`fan.angle`, in degrees: 0 = right, 90 = down, 180 = left), so it can turn as the window
  // is dragged and always have room.
  const RAY_FROM = -40, RAY_TO = 50;   // the rays fan from RAY_FROM to RAY_TO degrees either side of the fan angle
  const RAY_START = .29;               // where a ray starts, from the disc centre, as a fraction of the queue height
  const TEXT_HEIGHT = .07, EDGE = .02; // the name sits this far to one side of its line; keep this far from the edges
  const DEFAULT_FAN = { angle: 0, cx: DISC_X, cy: .5, w: WIDTH, h: 1 };

  // Direction (`a`, the angle to turn the row by), whether the row is turned round to keep its text upright (`back`)
  // and how long the line can be (`len`, a fraction of the queue height) for the song `offset` places on.
  // The disc is at (fan.cx, fan.cy) in a box fan.w wide and fan.h high (all in units of the queue height).
  function rayPos(offset, fan = DEFAULT_FAN) {
    const f = { ...DEFAULT_FAN, ...fan };
    const rel = RAY_FROM + Math.max(0, Math.min(COUNT - 1, offset)) * ((RAY_TO - RAY_FROM) / (COUNT - 1));
    const forward = Math.cos(f.angle * Math.PI / 180) >= 0;        // fans that point left run in the opposite sense so the order still reads top to bottom
    let deg = f.angle + (forward ? rel : -rel);
    deg = ((deg + 180) % 360 + 360) % 360 - 180;                    // (-180, 180]
    const rad = deg * Math.PI / 180, ux = Math.cos(rad), uy = Math.sin(rad);
    const back = ux < 0;
    // the text sits to the left of the line's direction when it reads forwards, to the right when the row is turned round
    const nx = (back ? -1 : 1) * uy * TEXT_HEIGHT, ny = (back ? -1 : 1) * -ux * TEXT_HEIGHT;
    const px = f.cx + nx, py = f.cy + ny;
    let reach = Infinity;
    if (ux > 1e-6) reach = Math.min(reach, (f.w - EDGE - px) / ux); else if (ux < -1e-6) reach = Math.min(reach, (EDGE - px) / ux);
    if (uy > 1e-6) reach = Math.min(reach, (f.h - EDGE - py) / uy); else if (uy < -1e-6) reach = Math.min(reach, (EDGE - py) / uy);
    const css = back ? deg + (deg > 0 ? -180 : 180) : deg;          // turned by this, the text reads left to right
    return { deg: +css.toFixed(2), back, len: +Math.max(.22, Math.min(1, reach - RAY_START)).toFixed(3) };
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
    let fan = { ...DEFAULT_FAN };
    const rows = new Map();
    // Turn every row to its place on the fan.
    function layoutRays() {
      container.style.setProperty("--cx", String(fan.cx));
      container.style.setProperty("--cy", String(fan.cy));
      container.style.setProperty("--mq-w", String(fan.w));
      container.style.setProperty("--mq-h", String(fan.h));
      for (const row of rows.values()) {
        const ray = rayPos(row._offset ?? 0, fan);
        row.style.setProperty("--a", String(ray.deg));
        row.style.setProperty("--len", String(ray.len));
        row.classList.toggle("is-back", ray.back);
      }
    }
    // The disc on the left or right with the fan pointing across the box (the in-app corners and the circle style).
    const setSide = (side) => {
      container.classList.toggle("mq-flip", side === "right");
      fan = side === "right" ? { angle: 180, cx: WIDTH - DISC_X, cy: .5, w: WIDTH, h: 1 } : { ...DEFAULT_FAN };
      layoutRays();
    };
    // The disc in the middle of a free box, with the fan pointing any way round it.
    const setFan = (next) => { fan = { ...DEFAULT_FAN, ...next }; layoutRays(); };
    const setStyle = (style) => container.classList.toggle("mq-rays", style !== "circles");
    setStyle("rays");
    cd.addEventListener("click", () => onAction("toggle"));
    cd.addEventListener("dblclick", () => onAction("refresh"));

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
        row._offset = offset;
        const ray = rayPos(offset, fan);
        row.style.setProperty("--a", String(ray.deg));
        row.style.setProperty("--len", String(ray.len));
        row.classList.toggle("is-back", ray.back);
        row.classList.toggle("is-current", offset === 0);
        row.style.zIndex = String(10 - Math.min(9, Math.abs(offset)));
      });
      for (const [key, row] of rows) {
        if (!keep.has(key)) { row.remove(); rows.delete(key); }
      }
    }
    return { update, setSide, setFan, setStyle };
  }

  return { slotPos, rayPos, create, COUNT, WIDTH, DISC_X };
});
