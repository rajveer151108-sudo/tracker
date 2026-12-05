// A single highlight that glides between the header's view buttons, instead of each button
// lighting up on its own. It only reads state (which button is active); it never changes views.
(() => {
  const nav = document.getElementById("viewNav");
  if (!nav) return;
  const thumb = document.createElement("span");
  thumb.className = "navThumb";
  thumb.setAttribute("aria-hidden", "true");
  nav.prepend(thumb);
  nav.classList.add("has-thumb");

  let frame = 0;
  function place() {
    frame = 0;
    const trackerOpen = document.getElementById("trackerPanel")?.classList.contains("open");
    const target = trackerOpen ? document.getElementById("trackerBtn") : nav.querySelector(".navbtn.active");
    if (!target || !target.offsetWidth) { thumb.style.opacity = "0"; return; }
    thumb.style.opacity = "1";
    thumb.style.width = `${target.offsetWidth}px`;
    thumb.style.height = `${target.offsetHeight}px`;
    thumb.style.transform = `translate(${target.offsetLeft}px, ${target.offsetTop}px)`;
  }
  const schedule = () => { if (!frame) frame = requestAnimationFrame(place); };

  new MutationObserver(schedule).observe(nav, { subtree: true, attributes: true, attributeFilter: ["class"] });
  const panel = document.getElementById("trackerPanel");
  if (panel) new MutationObserver(schedule).observe(panel, { attributes: true, attributeFilter: ["class"] });
  window.addEventListener("resize", schedule);
  document.fonts?.ready?.then(schedule);
  schedule();
})();
