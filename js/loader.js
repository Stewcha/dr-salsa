// Loading screen (#loadingScreen in index.html, styles in style.css "loading screen").
// Loaded FIRST, before every other script. Other scripts report what they load:
//   SalsaLoader.track(promise, maxWaitMs?)  — count something that is loading
//   SalsaLoader.ready()                     — game.js: "everything is registered"
// The screen fades out when everything tracked has finished (or given up waiting), and
// never stays longer than SAFETY_MS — a slow or missing file must not lock the game out.
(function () {
  "use strict";
  const MIN_SHOW_MS = 700;     // don't flash on/off when everything is cached
  const SAFETY_MS = 15000;     // hard limit, no matter what
  const LINE_EVERY_MS = 1400;  // how often the little status line changes
  const DEFAULT_LINES = ["Brewing potions…", "Grinding herbs…", "Waking up the mushrooms…", "Polishing Salsa's glasses…"];

  const startedAt = performance.now();
  let total = 0, done = 0, registered = false, closing = false, shown = 0;

  const $ = (id) => document.getElementById(id);
  const screen = $("loadingScreen");

  function update() {
    // Ease toward the real value so the flask fills smoothly instead of jumping.
    const target = total ? done / total : 0;
    shown += (target - shown) * 0.25;
    if (Math.abs(target - shown) < 0.002) shown = target;
    const pct = Math.round(shown * 100);
    const liquid = $("loadingLiquid"), clip = $("loadingLiquidClip"), text = $("loadingPct");
    // Flask liquid area runs from y=112 (bottom) up to y=34 (neck) in the SVG viewBox.
    const h = shown * 78;
    for (const r of [liquid, clip]) if (r) { r.setAttribute("y", (112 - h).toFixed(1)); r.setAttribute("height", h.toFixed(1)); }
    if (text) text.textContent = pct + "%";
  }
  const tick = setInterval(update, 50);

  // Rotating status lines (from config once it has loaded, else the defaults).
  const lineTimer = setInterval(() => {
    const el = $("loadingLine");
    const cfg = window.SALSA_CONFIG;
    const lines = (cfg && cfg.loadingLines && cfg.loadingLines.length) ? cfg.loadingLines : DEFAULT_LINES;
    if (el) el.textContent = lines[Math.floor(Math.random() * lines.length)];
  }, LINE_EVERY_MS);

  function maybeFinish() {
    if (closing || !registered || done < total) return;
    closing = true;
    const wait = Math.max(0, MIN_SHOW_MS - (performance.now() - startedAt));
    setTimeout(hide, wait);
  }
  function hide() {
    done = total;
    shown = 1;
    update();
    clearInterval(tick);
    clearInterval(lineTimer);
    if (!screen) return;
    const line = $("loadingLine");
    if (line) line.textContent = "Ready!";
    setTimeout(() => {
      screen.classList.add("done");                       // CSS fade-out
      setTimeout(() => screen.remove(), 650);
      window.dispatchEvent(new Event("salsa:loaded"));
    }, 250);
  }

  // Resolves when `p` settles OR after maxWaitMs, whichever is first — never rejects.
  function settleWithin(p, maxWaitMs) {
    return new Promise((res) => {
      let t = null;
      if (maxWaitMs) t = setTimeout(res, maxWaitMs);
      Promise.resolve(p).then(() => { clearTimeout(t); res(); }, () => { clearTimeout(t); res(); });
    });
  }

  window.SalsaLoader = {
    track(p, maxWaitMs = 8000) {
      if (closing) return p;
      total++;
      settleWithin(p, maxWaitMs).then(() => { done++; maybeFinish(); });
      return p;
    },
    ready() { registered = true; maybeFinish(); },
    get progress() { return total ? done / total : 0; }, // debug
  };

  // Fonts are part of the look — wait for them too (but not forever: offline = Georgia).
  if (document.fonts && document.fonts.ready) window.SalsaLoader.track(document.fonts.ready, 5000);

  setTimeout(() => { if (!closing) { registered = true; done = total; maybeFinish(); } }, SAFETY_MS);
})();
