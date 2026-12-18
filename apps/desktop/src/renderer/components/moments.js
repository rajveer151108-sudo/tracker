// =====================================================================
// Little moments.
// - Needle drop: starting music after a silence dims the window, a soft
//   crackle plays and the song blooms in.
// - Late night: after midnight the app warms its colours, dims a little and
//   the lamp on the Vinyl player glows brighter.
// - Credits: as a song ends naturally its title, artist and album roll up
//   like film credits, and the next song's cover slides in.
// Each one has its own switch under Settings > Little moments.
// =====================================================================
(() => {
  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const on = (key) => typeof settings === "undefined" || settings[key] !== false;
  const el = (tag, cls) => { const node = document.createElement(tag); if (cls) node.className = cls; return node; };

  const veil = el("div", "momentVeil"); veil.setAttribute("aria-hidden", "true");
  const warm = el("div", "momentWarm"); warm.setAttribute("aria-hidden", "true");
  const credits = el("div", "momentCredits"); credits.setAttribute("aria-hidden", "true");
  const nextCard = el("div", "momentNext"); nextCard.setAttribute("aria-hidden", "true");
  document.body.append(warm, veil, credits, nextCard);

  // ------------------------------------------------------------- needle drop
  let audio = null;
  function crackle() {
    if (!on("momentNeedleSound")) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const ctx = audio, now = ctx.currentTime, len = 1.4, rate = ctx.sampleRate;
      const buffer = ctx.createBuffer(1, Math.floor(rate * len), rate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const t = i / rate;
        // faint surface hiss plus sparse dust pops, fading out as the song arrives
        let v = (Math.random() * 2 - 1) * .035;
        if (Math.random() < .0016) v += (Math.random() * 2 - 1) * .8;
        data[i] = v * Math.max(0, 1 - t / len);
      }
      const src = ctx.createBufferSource(); src.buffer = buffer;
      const band = ctx.createBiquadFilter(); band.type = "bandpass"; band.frequency.value = 2400; band.Q.value = .6;
      const gain = ctx.createGain(); gain.gain.value = .32;
      src.connect(band).connect(gain).connect(ctx.destination);
      // the needle touching down: a soft low thump
      const thump = ctx.createOscillator(), tg = ctx.createGain();
      thump.frequency.setValueAtTime(90, now); thump.frequency.exponentialRampToValueAtTime(40, now + .12);
      tg.gain.setValueAtTime(.0001, now); tg.gain.exponentialRampToValueAtTime(.18, now + .01); tg.gain.exponentialRampToValueAtTime(.0001, now + .22);
      thump.connect(tg).connect(ctx.destination);
      thump.start(now); thump.stop(now + .25);
      src.start(now + .05);
    } catch (error) { /* sound is a nicety; never let it break playback */ }
  }
  function needleDrop() {
    if (!on("momentNeedleDrop")) return;
    crackle();
    if (reduced()) return;
    veil.classList.remove("drop");
    void veil.offsetWidth;
    veil.classList.add("drop");
  }

  // ------------------------------------------------------------- late night
  function lateNightNow(date = new Date()) {
    const start = Number(settings?.lateNightStart ?? 0), end = Number(settings?.lateNightEnd ?? 5), h = date.getHours();
    return start === end ? false : start < end ? h >= start && h < end : h >= start || h < end;
  }
  function updateLateNight() {
    document.body.classList.toggle("late-night", on("momentLateNight") && lateNightNow());
  }

  // ------------------------------------------------------------- credits
  let rolledFor = "", rolling = false, creditTimer = 0, nextTimer = 0;
  const trackKey = () => `${$("title")?.textContent || ""}|${$("artist")?.textContent || ""}`;
  function rollCredits(remaining) {
    const title = $("title")?.textContent || "", artist = $("artist")?.textContent || "", album = $("album")?.textContent || "";
    credits.replaceChildren();
    const roll = el("div", "momentRoll");
    const line = (cls, text) => { if (!text) return; const node = el("div", cls); node.textContent = text; roll.appendChild(node); };
    line("mcSmall", "you were listening to");
    line("mcTitle", title);
    line("mcArtist", artist);
    line("mcAlbum", album);
    credits.appendChild(roll);
    credits.style.setProperty("--roll", Math.max(3, remaining).toFixed(2) + "s");
    credits.classList.remove("show"); void credits.offsetWidth; credits.classList.add("show");
    document.body.classList.add("credits-on");
    rolling = true;
    clearTimeout(creditTimer);
    creditTimer = setTimeout(endCredits, Math.max(3, remaining) * 1000 + 1500);
  }
  function endCredits() {
    rolling = false;
    credits.classList.remove("show");
    document.body.classList.remove("credits-on");
  }
  function showNext() {
    const art = $("cover")?.src || "";
    nextCard.replaceChildren();
    const img = el("img"); img.alt = ""; if (art) img.src = art;
    const text = el("div", "mnText");
    const label = el("span"); label.textContent = "up now";
    const title = el("strong"); title.textContent = $("title")?.textContent || "";
    const artist = el("small"); artist.textContent = $("artist")?.textContent || "";
    text.append(label, title, artist);
    nextCard.append(img, text);
    nextCard.classList.remove("show"); void nextCard.offsetWidth; nextCard.classList.add("show");
    clearTimeout(nextTimer);
    nextTimer = setTimeout(() => nextCard.classList.remove("show"), 3600);
  }

  // ------------------------------------------------------------- watch playback
  let wasPlaying = null, pausedAt = performance.now() - 60000, lastKey = "";
  function tick() {
    const now = performance.now();
    const isPlaying = typeof playing !== "undefined" && !!playing;
    const key = trackKey();
    const pos = typeof posSec !== "undefined" ? posSec + (isPlaying && typeof syncAt !== "undefined" ? (now - syncAt) / 1000 : 0) : 0;
    const duration = typeof durSec !== "undefined" ? durSec : 0;

    // a new song
    if (key !== lastKey) {
      const naturalEnd = rolling;
      if (rolling) endCredits();
      if (lastKey && naturalEnd && isPlaying && on("momentCredits")) showNext();
      lastKey = key;
    }
    // music starting after a silence (or the first song of the session)
    if (wasPlaying !== null && isPlaying && !wasPlaying && now - pausedAt > 2500 && (!duration || pos < duration - 3)) needleDrop();
    if (!isPlaying && wasPlaying) pausedAt = now;
    wasPlaying = isPlaying;

    // the end of a song, once the last lyric line is done
    if (on("momentCredits") && isPlaying && duration > 40 && !rolling && rolledFor !== key) {
      const remaining = duration - pos;
      const lyricLines = typeof sourceLines !== "undefined" && Array.isArray(sourceLines) ? sourceLines : [];
      const lastLine = lyricLines.length ? lyricLines[lyricLines.length - 1].t : 0;
      if (remaining > 2.5 && remaining <= 9 && pos > lastLine + 2.5) { rolledFor = key; rollCredits(remaining); }
    }
    if (rolling && !isPlaying) endCredits();
    if (!on("momentCredits") && rolling) endCredits();
  }
  setInterval(tick, 200);
  updateLateNight();
  setInterval(updateLateNight, 30000);
  window.AfterglowMoments = { needleDrop, rollCredits, showNext, updateLateNight, lateNightNow };
})();
