/* Sentinel site: what the page's parts share. The appearance (dark, or light if the visitor picks it), one animation loop for every
   canvas on the page, and canvases that match the screen's pixels. No storage is needed for any of it to work. */
(function (root) {
  "use strict";
  const html = document.documentElement, yard = root.SentinelCourtyard, KEY = "sentinel-site-theme";
  const reduced = root.matchMedia("(prefers-reduced-motion: reduce)");
  const calm = reduced.matches || /[?&]calm=1/.test(location.search);
  const store = {
    get(key) { try { return root.localStorage.getItem(key); } catch (e) { return null; } },
    set(key, value) { try { if (value == null) root.localStorage.removeItem(key); else root.localStorage.setItem(key, value); } catch (e) { /* private window, or storage is off: the choice lasts for this visit */ } },
  };

  // ---------------------------------------------------------------- the appearance
  // Dark is the default on every device, whatever its own setting is. Light is the visitor's choice, and it is remembered.
  const listeners = [];
  let choice = store.get(KEY) === "light" ? "light" : "dark", shown = "";
  const theme = () => choice;
  function apply() {
    if (choice === "light") html.dataset.look = "light"; else delete html.dataset.look;
    document.querySelector('meta[name="theme-color"]').content = choice === "light" ? "#f3efe6" : "#080d0d";
    document.querySelectorAll("[data-look-choice]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lookChoice === choice)));
    if (choice === shown) return;
    shown = choice; yard.setPalette(choice);
    listeners.forEach((fn) => fn(choice));
  }
  function choose(value) { choice = value === "light" ? "light" : "dark"; store.set(KEY, choice === "light" ? "light" : null); apply(); }
  document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("[data-look-choice]"); if (b) choose(b.dataset.lookChoice); });

  // ---------------------------------------------------------------- one loop: it runs only while something visible is moving
  const jobs = [];
  let raf = 0, last = 0;
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
    let busy = false;
    for (const j of jobs) if (j.wanted && j.visible) { busy = true; j.step(dt, now); }
    if (busy && !document.hidden) raf = root.requestAnimationFrame(frame);
  }
  function wake() { if (raf || document.hidden) return; last = root.performance.now(); raf = root.requestAnimationFrame(frame); }
  const seen = (el, fn, options) => { const io = new IntersectionObserver((es) => es.forEach((e) => fn(e.isIntersecting, e)), options || {}); io.observe(el); return io; };
  function job(el, step) {   // step(dt) is called while run(true) was asked for and el is on screen
    const j = { step, wanted: false, visible: false, run(v) { j.wanted = !!v; if (v && j.visible) wake(); } };
    jobs.push(j);
    seen(el, (v) => { j.visible = v; if (v && j.wanted) wake(); }, { rootMargin: "80px 0px" });
    return j;
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); });

  // ---------------------------------------------------------------- a 960 by 540 picture at the screen's own density
  const pictures = [];
  function picture(canvas, paint) {
    const p = { canvas, ctx: canvas.getContext("2d"), scale: 1, css: 1, paint() {
      const css = canvas.clientWidth || 960, k = Math.min(2, Math.max(0.5, (css * Math.min(2.5, root.devicePixelRatio || 1)) / yard.W));
      const w = Math.round(yard.W * k), h = Math.round(yard.H * k);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      p.scale = w / yard.W; p.css = css / yard.W;
      p.ctx.setTransform(p.scale, 0, 0, p.scale, 0, 0);
      paint(p.ctx, p);
    } };
    pictures.push(p);
    return p;
  }
  const repaint = () => pictures.forEach((p) => p.paint());
  let late = 0;
  root.addEventListener("resize", () => { clearTimeout(late); late = setTimeout(repaint, 120); });
  listeners.push(repaint);
  if (document.fonts && document.fonts.load) {
    document.fonts.load('500 12px "IBM Plex Mono"').then((got) => { if (got.length) { yard.setFont('"IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace'); repaint(); } }).catch(() => {});
  }

  // ---------------------------------------------------------------- a line to slide along with a finger
  // iPhones and iPads move a slider only when its handle is touched, and these handles are hairlines. So a finger can land anywhere
  // on the line: it goes there, and follows. A mouse and a keyboard keep the browser's own behaviour.
  function slide(range) {
    let id = null, from = 0, going = false;
    const say = (name) => range.dispatchEvent(new Event(name, { bubbles: true }));
    const to = (x) => { const r = range.getBoundingClientRect(), lo = Number(range.min) || 0; range.value = String(lo + Math.min(1, Math.max(0, (x - r.left) / r.width)) * (Number(range.max) - lo)); say("input"); };
    const end = (e, landed) => { if (e.pointerId !== id) return; id = null; if (landed && !going) to(e.clientX); if (landed || going) say("change"); };
    range.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch" && e.isPrimary && !range.disabled) { id = e.pointerId; from = e.clientX; going = false; } });
    range.addEventListener("pointermove", (e) => { if (e.pointerId === id && (going || Math.abs(e.clientX - from) > 3)) { going = true; to(e.clientX); } });
    range.addEventListener("pointerup", (e) => end(e, true));
    range.addEventListener("pointercancel", (e) => end(e, false));      // the finger was scrolling the page
  }

  root.SentinelPage = { calm, store, theme, choose, get choice() { return choice; }, onTheme(fn) { listeners.push(fn); }, apply, job, picture, seen, slide, repaint };
})(window);
