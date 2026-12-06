// Mini queue: a disc with the queue curving around it. Every song is a circle filled with its cover and its name
// next to it; pressing a circle plays that song. Used in the app and in the floating window.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MiniQueueView = api;
})(typeof window !== "undefined" ? window : globalThis, function createMiniQueueView() {
  const PITCH = .105;   // gap between songs, as a fraction of the queue height
  const BREAK = .04;    // extra room around the song that is playing
  const FIRST = -1, LAST = 6; // how many songs before / after the playing one are shown
  const RADIUS = .5;    // the songs sit on a circle around the disc

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };

  // Position of a song `offset` places from the playing one, as fractions of the queue height measured from the
  // disc centre: x to the right, y downwards. The songs follow a curve around the disc.
  function slotPos(offset) {
    const y = offset * PITCH + Math.sign(offset) * BREAK - .265;
    const x = Math.sqrt(Math.max(.02, RADIUS * RADIUS - y * y));
    return { x: +x.toFixed(4), y: +y.toFixed(4) };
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
        if (offset < FIRST || offset > LAST) return;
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
        row.classList.toggle("is-current", offset === 0);
        row.classList.toggle("is-past", offset < 0);
        row.style.zIndex = String(10 - Math.min(9, Math.abs(offset)));
      });
      for (const [key, row] of rows) {
        if (!keep.has(key)) { row.remove(); rows.delete(key); }
      }
    }
    return { update };
  }

  return { slotPos, create, FIRST, LAST };
});
