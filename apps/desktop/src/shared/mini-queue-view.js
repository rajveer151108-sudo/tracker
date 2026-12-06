// Mini queue: a small CD with the queue lined up around it. Used in the app and in the floating window.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MiniQueueView = api;
})(typeof window !== "undefined" ? window : globalThis, function createMiniQueueView() {
  const SLOT_DEG = 38;
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };

  // Angle (degrees from the top, clockwise) for a song that is `offset` places from the current one.
  function slotAngle(offset) {
    if (offset > 0) return -68 + (offset - 1) * SLOT_DEG;
    return -112 + (offset + 1) * SLOT_DEG;
  }

  function create(container, onAction) {
    container.classList.add("mq");
    container.replaceChildren();
    const ring = el("div", "mq-ring");
    const cd = el("div", "mq-cd");
    const label = el("div", "mq-label");
    const hole = el("i", "mq-hole");
    cd.append(label, hole);
    const controls = el("div", "mq-controls");
    const back = el("button", "mq-btn", "⏮"); back.title = "Back"; back.type = "button";
    const toggle = el("button", "mq-btn mq-play", "▶"); toggle.title = "Play / pause"; toggle.type = "button";
    const next = el("button", "mq-btn", "⏭"); next.title = "Next"; next.type = "button";
    controls.append(back, toggle, next);
    const title = el("div", "mq-title");
    const name = el("strong"), artist = el("small");
    title.append(name, artist);
    container.append(ring, cd, controls, title);

    back.addEventListener("click", () => onAction("back"));
    next.addEventListener("click", () => onAction("next"));
    toggle.addEventListener("click", () => onAction("toggle"));
    cd.addEventListener("dblclick", () => onAction("refresh"));

    const buttons = new Map();

    function update(state) {
      const items = state?.items || [];
      const index = Math.max(0, Math.min(items.length - 1, state?.index || 0));
      const current = items[index];
      container.classList.toggle("is-playing", !!state?.playing);
      container.classList.toggle("is-empty", !current);
      if (state?.glow) container.style.setProperty("--mq-glow", state.glow);
      toggle.textContent = state?.playing ? "⏸" : "▶";
      label.style.backgroundImage = current?.image ? `url("${String(current.image).replace(/"/g, "%22")}")` : "";
      name.textContent = current?.title || "Nothing queued";
      artist.textContent = current?.artist || "Start a song in Spotify";
      const keep = new Set();
      items.forEach((track, i) => {
        const offset = i - index;
        if (offset === 0) return;
        const key = track.uri;
        keep.add(key);
        let button = buttons.get(key);
        if (!button) {
          button = el("button", "mq-item");
          button.type = "button";
          const img = el("img"); img.alt = "";
          button.append(img);
          button.addEventListener("click", () => onAction("jump", button._index));
          buttons.set(key, button);
          ring.append(button);
        }
        button._index = i;
        const img = button.firstChild;
        if (img.getAttribute("src") !== (track.image || "")) img.setAttribute("src", track.image || "");
        button.title = `${track.title} - ${track.artist}`;
        button.style.setProperty("--a", slotAngle(offset) + "deg");
        button.classList.toggle("is-past", offset < 0);
        button.style.setProperty("--d", String(Math.min(6, Math.abs(offset))));
        button.classList.remove("is-gone");
      });
      for (const [key, button] of buttons) {
        if (!keep.has(key)) { button.remove(); buttons.delete(key); }
      }
    }
    return { update };
  }

  return { slotAngle, create };
});
