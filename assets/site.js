/* Sentinel v2 site: the page's own behaviour. Everything visible here is driven by the shared synthetic courtyard
   (courtyard.js): the opening frame, the dashboard's scene director, the evidence plate and the hardware film. The
   doorway, chat and positioning examples have files of their own and are started at the end. */
(function () {
  "use strict";
  const cfg = Object.assign({ three: "assets/three.min.js", dashboard: "dashboard.html", posters: "posters/", trackLabel: (a) => "Track " + a.track }, window.SENTINEL_SITE || {});
  const yard = window.SentinelCourtyard, page = window.SentinelPage, calm = page.calm, seen = page.seen;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const sec = (t) => (t < 10 ? "0" : "") + (Math.abs(t * 10 - Math.round(t * 10)) < 1e-6 ? t.toFixed(1) : t.toFixed(2)) + " s";

  // ---------------------------------------------------------------- what the scripted events are called
  const SAY = {
    enter: (a) => (a === "b" ? "A second person comes in through the gate" : "A person comes in through the gate"),
    confirmed: (a) => "Followed as track " + yard.ACTORS[a].track,
    face_on: () => "Face toward the camera",
    zone_enter: () => "Inside Zone A · the rule starts counting",
    incident: () => "Inside for one second → a case opens",
    face_off: () => "Turns away · still the same track",
    zone_exit: () => "Leaves Zone A",
    leave: () => "Leaves the frame",
    stall_start: () => "The stream stalls · the picture goes stale",
    stall_end: () => "The stream resumes",
  };
  const said = (e) => (SAY[e.kind] ? SAY[e.kind](e.actor) : e.kind);
  // the script's events, with the recording's own times for the two that matter: the first frame inside the zone, and the
  // frame one second later that opens the case
  const recording = window.SentinelTrackReplay.recording;
  const EVENTS = yard.EVENTS.map((e) => (e.kind === "zone_enter" ? Object.assign({}, e, { t: recording.entered }) : e))
    .concat({ t: recording.opened, kind: "incident", actor: "a" }).sort((a, b) => a.t - b.t);
  const lastEvent = (t) => { let hit = null; for (const e of EVENTS) if (e.t <= t + 1e-6) hit = e; return hit; };
  const EXIT = EVENTS.find((e) => e.kind === "zone_exit").t;
  let pinned = { at: () => null, to() {} };      // the hardware sequence, once it is set up: how far the reader is in it
  function checked(t) {   // the point the rule checks, for track 73 at time t
    if (t < recording.entered || t >= EXIT) return { track: recording.track, state: "outside", dwell: 0 };
    return t < recording.opened ? { track: recording.track, state: "inside", dwell: t - recording.entered } : { track: recording.track, state: "case", dwell: 1 };
  }

  // ---------------------------------------------------------------- appearance, menu, small things
  page.apply();
  $(".track-replay canvas").dataset.palette = "dark";            // the replay shows the camera's picture, as the demo does
  {
    const menu = $("#menu"), term = $(".term"), openOnes = () => [menu, term].filter((d) => d.open);
    menu.addEventListener("click", (e) => { if (e.target.closest("a")) menu.open = false; });
    document.addEventListener("pointerdown", (e) => { for (const d of openOnes()) if (!d.contains(e.target)) d.open = false; });      // not "click": iPhones don't report a tap on plain paper as one
    document.addEventListener("keydown", (e) => { if (e.key !== "Escape") return; for (const d of openOnes()) { d.open = false; $("summary", d).focus({ preventScroll: true }); } });
    const reveal = () => { const id = location.hash.slice(1), at = id && document.getElementById(id), box = at && at.closest("details"); if (box && !box.open) { box.open = true; at.scrollIntoView(); } };
    window.addEventListener("hashchange", reveal); reveal();
    document.addEventListener("click", (e) => { const a = e.target.closest && e.target.closest('a[href^="#"]'); if (a && a.getAttribute("href") === location.hash) reveal(); });
    $$("[data-copy]").forEach((b) => b.addEventListener("click", async () => {
      const code = document.getElementById(b.dataset.copy), label = b.dataset.label || (b.dataset.label = b.textContent);
      let done = false; try { await navigator.clipboard.writeText(code.textContent); done = true; } catch (err) { const r = document.createRange(); r.selectNodeContents(code); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
      b.textContent = done ? "Copied" : "Selected. Copy it now."; clearTimeout(b._t); b._t = setTimeout(() => { b.textContent = label; }, 2600);
    }));
  }

  {  // on a phone held sideways the bar would cover a fifth of the screen: it steps aside while reading down and returns on the way up
    const bar = $("#top-bar"), menu = $("#menu"), low = window.matchMedia("(max-height: 520px) and (min-aspect-ratio: 21/20) and (max-width: 1059px)");
    let last = window.scrollY; const away = (v) => { if (bar.dataset.away !== v) bar.dataset.away = v; };
    window.addEventListener("scroll", () => { const y = window.scrollY, by = y - last; if (!low.matches || y < 60 || menu.open) away("0"); else if (Math.abs(by) > 4) away(by > 0 ? "1" : "0"); last = y; }, { passive: true });
    bar.addEventListener("focusin", () => away("0"));
  }

  // ---------------------------------------------------------------- entrances
  if (!calm) {
    const groups = [".sec-head > *", "#chain li", ".branch", ".try li", ".notes li", ".status-row", ".links li", ".pair > div", ".evidence-plate", ".deck", ".news-list li", ".setup", ".path", ".fit > div"];
    for (const g of groups) $$(g).forEach((n, i) => { n.classList.add("rv"); n.style.setProperty("--d", Math.min(i, 5) * 70 + "ms"); });
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
    $$(".rv").forEach((n) => io.observe(n));
  }
  {  // the section being read: several sections belong to "Demo"
    const under = { "whats-new": "whats-new", doorway: "doorway", dashboard: "doorway", evidence: "doorway", "visual-chat": "doorway", system: "system", hardware: "hardware", install: "install" };
    const links = $$('.top-nav a, .menu-sheet nav a[href^="#"]');
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) links.forEach((a) => { if (under[e.target.id] && a.getAttribute("href") === "#" + under[e.target.id]) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); }); }), { rootMargin: "-45% 0px -50% 0px" });
    $$("main > section[id]").forEach((s) => io.observe(s));
  }

  // ---------------------------------------------------------------- the opening frame
  {
    const canvas = $("#hero-canvas"), line = $("#hero-event"), bar = $("#hero-bar"), story = $$("#hero-story > div"), rule = $("#hero-rule"), record = $("#hero-case");
    const FIELD = yard.fieldView({ box: [0.0, 0.03, 1.0, 1.0] });
    const T0 = yard.EVENTS.find((e) => e.kind === "confirmed").t, T1 = 60;
    let t = calm ? recording.opened : 11.4, zone = 0, shownKey = "", ruleKey = "";
    const pic = page.picture(canvas, (ctx, p) => {
      yard.render(ctx, yard.sample(t), { view: FIELD, annotations: true, zoneStrength: calm ? 1 : zone, zoneFill: 0.13, zoneLabel: "ZONE A · DOORWAY", labelSize: Math.max(12, 11 / p.css), labelAt: "below", point: checked(t) });
    });
    function tell() {
      const e = lastEvent(t), key = e ? e.t + e.kind : "", at = checked(t), opened = t >= recording.opened;
      if (key !== shownKey) {
        shownKey = key; line.textContent = "";
        const b = document.createElement("b"), s = document.createElement("span"), fresh = e && t - e.t < 9;
        b.textContent = sec(fresh ? e.t : Math.round(t * 10) / 10); s.textContent = fresh ? said(e) : "Quiet · nothing to report"; line.append(b, s);
      }
      const rk = at.state + (at.state === "inside" ? at.dwell.toFixed(1) : "") + opened;
      if (rk !== ruleKey) {
        ruleKey = rk;
        rule.textContent = at.state === "inside" ? `Inside · ${at.dwell.toFixed(1)} of 1 s` : opened ? "Met at " + sec(recording.opened) : "Outside the zone";
        record.textContent = opened ? "Opened at " + sec(recording.opened) : "None yet";
        [true, at.state !== "outside" || opened, opened, opened].forEach((on, i) => { story[i].dataset.on = on ? "1" : "0"; });
      }
      bar.style.width = (clamp01((t - T0) / (T1 - T0)) * 100).toFixed(2) + "%";
    }
    const job = page.job(canvas, (dt) => {
      t += dt; if (t > T1) { t = T0; shownKey = ""; }
      const inside = t >= recording.entered && t < EXIT; zone += ((inside ? 1 : 0) - zone) * 0.12;
      tell(); pic.paint();
    });
    tell(); pic.paint();
    if (!calm) job.run(true);
  }

  // ---------------------------------------------------------------- how it works: the chain fills as it is read
  {
    const chain = $("#chain"), items = $$("li", chain);
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => { if (e.isIntersecting) e.target.classList.add("in"); });
      chain.style.setProperty("--fill", String(items.filter((n) => n.classList.contains("in")).length / items.length));
    }, { rootMargin: "0px 0px -30% 0px" });
    items.forEach((n) => io.observe(n));
  }

  // ---------------------------------------------------------------- the dashboard and its scene director
  {
    const deck = $("#deck"), frame = $("#deck-frame"), chipsBox = $("#deck-scenarios"), play = $("#deck-play"), range = $("#tape-range"), nowLine = $("#tape-now");
    const tap = $("#deck-tap"), fallback = $("#deck-fallback"), waiting = $("#deck-wait"), first = $("#deck-case");
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    let ready = false, playing = true, userPaused = false, dragging = false, started = false, inlined = false, shownKey = "", visible = false, atCase = false;
    // Messages go to, and are taken from, one frame and one origin. A page opened straight from disk has no origin to name.
    const own = window.origin && window.origin !== "null" ? window.origin : null;
    let theirs = own; try { const u = new URL(cfg.dashboard, document.baseURI); if (own && /^https?:$/.test(u.protocol)) theirs = u.origin; } catch (e) { /* a bad override: the page's own origin stays */ }
    const trusted = (ev) => ev.source === frame.contentWindow && (own ? ev.origin === theirs || (inlined && ev.origin === own) : ev.origin === "null" || ev.origin === "file://");
    const post = (msg) => { try { frame.contentWindow.postMessage(Object.assign({ source: "sentinel-site" }, msg), own ? (inlined ? own : theirs) : "*"); } catch (e) { /* not loaded yet */ } };
    $("#deck-open").href = cfg.dashboard; $$("a", fallback).forEach((a) => { a.href = cfg.dashboard; });
    const chips = yard.SCENARIOS.map((s) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "chip"; b.textContent = s.label; b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", () => { leaveCase(); post({ type: "scenario", id: s.id }); post({ type: "play" }); userPaused = false; setPlaying(true); showTime(s.t); });
      chipsBox.appendChild(b);
      return { s, b };
    });
    {  // the tape: who is in the frame when, and each scripted event
      const spans = $("#tape-spans"), L = yard.LOOP_S, open = {};
      const bar = (a, b, cls) => { const i = document.createElement("i"); if (cls) i.className = cls; i.style.left = (a / L) * 100 + "%"; i.style.width = ((b - a) / L) * 100 + "%"; spans.appendChild(i); };
      for (const e of EVENTS) {
        if (e.kind === "enter" || e.kind === "stall_start") open[e.actor || "stall"] = e.t;
        if (e.kind === "leave") bar(open[e.actor], e.t);
        if (e.kind === "stall_end") bar(open.stall, e.t, "stall");
        const m = document.createElement("b"); m.style.left = (e.t / L) * 100 + "%"; spans.appendChild(m);
      }
      range.max = String(L);
    }
    function setPlaying(v) {
      playing = v;
      play.setAttribute("aria-label", v ? "Pause the scene" : "Play the scene");
      play.firstElementChild.className = v ? "ico-pause" : "ico-play"; play.lastElementChild.textContent = v ? "Pause" : "Play";
    }
    function showTime(t) {
      if (!dragging) range.value = String(t);
      const e = lastEvent(t), key = (e ? e.t + e.kind : "") + "|" + Math.floor(t);
      if (key !== shownKey) {
        shownKey = key; nowLine.textContent = "";
        const b = document.createElement("b"), s = document.createElement("span"); b.textContent = t.toFixed(1).padStart(4, "0") + " s"; s.textContent = e && t - e.t < 12 ? said(e) : "Quiet · nothing in the frame"; nowLine.append(b, s);
        range.setAttribute("aria-valuetext", t.toFixed(0) + " seconds. " + (e ? said(e) : ""));
      }
      let current = null;
      for (const c of chips) if (c.s.t <= t + 0.6) current = c;
      chips.forEach((c) => c.b.setAttribute("aria-pressed", String(c === current)));
    }
    play.addEventListener("click", () => { userPaused = playing; setPlaying(!playing); post({ type: playing ? "play" : "pause" }); });

    // the first case, and the way back to the scene at the same moment
    const inside = () => { try { return frame.contentDocument && frame.contentWindow.SentinelDemo ? frame : null; } catch (e) { return null; } };      // null where the browser keeps the two pages apart
    function leaveCase() { atCase = false; first.dataset.on = "0"; first.textContent = "Open the first case"; }
    function openPreview(t, tries) {   // presses the demo's own Preview button, until the case that has just opened is the one shown: only that one offers the replay
      const at = atCase && tries > 0 && inside(); if (!at || at.contentDocument.querySelector("#inc-preview [data-track-replay]")) return;
      const now = at.contentWindow.SentinelDemo.state(), list = at.contentDocument.querySelectorAll("#incidents .peek[data-select]");
      if (Math.abs(now.t - t) < 0.2 && list.length && list.length >= now.incidents && list[0].getAttribute("aria-pressed") !== "true") list[0].click();
      setTimeout(openPreview, 150, t, tries - 1);
    }
    function stay(ms) {                // the demo scrolls inside its frame, and browsers pass that on: this page stays where the reader left it
      const y = window.scrollY, end = performance.now() + ms, own = ["wheel", "touchstart", "pointerdown", "keydown", "focusin"];
      let on = true; const stop = () => { on = false; own.forEach((n) => window.removeEventListener(n, stop)); };
      own.forEach((n) => window.addEventListener(n, stop, { passive: true }));
      const step = () => { if (!on) return; if (Math.abs(window.scrollY - y) > 1) window.scrollTo({ top: y, behavior: "instant" }); if (performance.now() < end) requestAnimationFrame(step); else stop(); };
      step();
    }
    first.addEventListener("click", () => {
      stay(700);
      if (atCase) { const at = inside(), close = at && at.contentDocument.querySelector("#inc-preview [data-close]"); if (close) close.click(); post({ type: "show", section: "live" }); leaveCase(); return; }
      atCase = true; first.dataset.on = "1"; first.textContent = "Back to the scene";
      tap.hidden = true; userPaused = true; setPlaying(false);
      const t = recording.opened + 0.6; post({ type: "seek", t }); post({ type: "pause" }); post({ type: "show", section: "incidents" }); showTime(t); setTimeout(openPreview, 80, t, 20);
    });

    // the demo starts in the page's appearance; a choice made here stays with the demo for this visit
    let override = null;
    const demoTheme = () => override || page.theme();
    function syncTheme() { const v = demoTheme(); $$("#deck-theme button").forEach((o) => o.setAttribute("aria-pressed", String(o.dataset.theme === v))); if (ready) post({ type: "theme", value: v }); $("#deck-poster").dataset.want = v; if (!fallback.hidden) poster(); }
    const poster = () => { $("#deck-poster").src = cfg.posters + (demoTheme() === "light" ? "dashboard-light.jpg" : "dashboard.jpg"); };
    $$("#deck-theme button").forEach((b) => b.addEventListener("click", () => { override = b.dataset.theme; syncTheme(); }));
    page.onTheme(() => { if (!override) syncTheme(); }); syncTheme();

    page.slide(range);
    range.addEventListener("input", () => { dragging = true; leaveCase(); post({ type: "seek", t: Number(range.value) }); showTime(Number(range.value)); });
    const release = () => { dragging = false; };
    range.addEventListener("change", release); range.addEventListener("pointerup", release); range.addEventListener("blur", release);
    window.addEventListener("message", (ev) => {
      const d = ev.data;
      if (!d || d.source !== "sentinel-dashboard" || !trusted(ev)) return;
      if (d.type === "ready") {
        if (ready) return;                      // the dashboard answers every hello with a ready: once is enough
        ready = true; deck.dataset.state = "live"; fallback.hidden = true; frame.hidden = false; tap.hidden = !coarse || deck.dataset.full === "1";
        post({ type: "embed", value: deck.dataset.full !== "1" }); syncTheme();
        if (!visible || userPaused) post({ type: "pause" });
      } else if (d.type === "tick") {
        if (typeof d.playing === "boolean" && d.playing !== playing && visible && !atCase) setPlaying(d.playing);
        if (typeof d.t === "number") showTime(d.t);
      }
    });

    // Shown inside another page, this one can't count on a second tab. There the full demo, with its own controls, fills the view instead.
    const back = $("#deck-back"), around = $$("body > :not(main):not(script), main > section:not(#dashboard), #dashboard > :not(#deck), #deck > :not(.deck-window)");
    let from = null;
    function fill(on) {
      deck.dataset.full = on ? "1" : "0"; back.hidden = !on; document.documentElement.classList.toggle("deck-full", on); around.forEach((n) => { n.inert = on; });
      if (ready) post({ type: "embed", value: !on });
      if (on) { if (!started) { started = true; begin(); } leaveCase(); tap.hidden = true; back.focus({ preventScroll: true }); } else { if (from) from.focus({ preventScroll: true }); from = null; if (coarse && ready) tap.hidden = false; }
    }
    if (window.top !== window) $$("a").filter((a) => a.getAttribute("href") === "dashboard.html" || a.getAttribute("href") === cfg.dashboard).forEach((a) => a.addEventListener("click", (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || !fallback.hidden) return; e.preventDefault(); from = a; fill(true); }));
    back.addEventListener("click", () => fill(false));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && deck.dataset.full === "1") fill(false); });

    // an embedded page first; the same page inlined if the frame loaded but never answered; a still picture last. It never just waits.
    function begin() {
      frame.src = cfg.dashboard;
      setTimeout(() => { if (!ready && fallback.hidden) { waiting.textContent = "Still loading. "; const a = document.createElement("a"); a.href = cfg.dashboard; a.target = "_blank"; a.rel = "noopener"; a.textContent = "Open the full demo in its own tab"; waiting.append(a); } }, 7000);
      setTimeout(giveUp, 26000);
    }
    frame.addEventListener("load", () => { if (ready || !started) return; post({ type: "hello" }); setTimeout(() => { if (!ready) { if (inlined) giveUp(); else inline(); } }, inlined ? 4000 : 2500); });
    frame.addEventListener("error", () => { if (!ready) giveUp(); });
    // An inlined page has no address of its own, so its section links, its history and its relative addresses get one here.
    // Only the copy in the frame is touched, and its security policy stays as it is.
    const ADDRESS = "<script>(" + function () {
      const put = history.replaceState, U = window.URL;
      history.replaceState = function () { try { put.apply(history, arguments); } catch (e) { /* there is no address to change */ } };
      window.URL = class extends U { constructor(u, b) { super(u, /^about:/.test(b) ? document.baseURI : b); } };
      document.addEventListener("click", (e) => {
        const a = !e.defaultPrevented && e.target.closest && e.target.closest('a[href^="#"]');
        if (!a) return;
        e.preventDefault(); const to = document.getElementById(a.getAttribute("href").slice(1)); if (to) to.scrollIntoView();
      });
    } + ")()</" + "script>";
    function inline() {
      fetch(cfg.dashboard).then((r) => (r.ok ? r.text() : Promise.reject(new Error("unavailable")))).then((html) => { if (!ready) { inlined = true; frame.removeAttribute("src"); frame.srcdoc = html.replace("<head>", "<head>" + ADDRESS); } }).catch(giveUp);
    }
    function giveUp() { if (ready || !fallback.hidden) return; deck.dataset.state = "fallback"; fallback.hidden = false; poster(); frame.hidden = true; tap.hidden = true; }
    seen(deck, (v) => { if (v && !started) { started = true; begin(); } }, { rootMargin: "900px 0px" });
    seen($(".deck-window"), (v) => {            // out of sight, the scene stops; back in sight, it goes on from the same place
      visible = v;
      if (ready) post({ type: v && !userPaused ? "play" : "pause" });
      if (!v && coarse && ready) tap.hidden = false;
    }, { threshold: 0.05 });
    if (coarse) { tap.hidden = false; tap.addEventListener("click", () => { tap.hidden = true; }); }
    showTime(0);
  }

  // ---------------------------------------------------------------- evidence: the moment, and the record of it
  {
    const T = recording.opened, state = yard.sample(T), a = state.actors.find((actor) => actor.track === recording.track);
    page.picture($("#ev-canvas"), (ctx, p) => yard.render(ctx, state, { view: yard.CAMERA, annotations: true, zoneStrength: 1, point: checked(T), labelSize: Math.max(11, 11 / p.css) })).paint();
    const G = yard.GEOM, Y = G.YARD, P = (x, y, z) => yard.project(x, y, z).map((v) => +v.toFixed(1)).join(",");
    const path = [];
    let crossed = null;
    for (let i = 0; 6.0 + i * 0.05 <= T + 1e-6; i += 1) {
      const t = 6.0 + i * 0.05, who = yard.sample(t).actors[0];
      if (!who) continue;
      const at = { t, x: who.foot[0] * yard.W, y: who.foot[1] * yard.H };
      if (who.inZone && !crossed) crossed = at;
      if (i % 4 === 0) path.push(at);
    }
    path.push({ t: T, x: a.foot[0] * yard.W, y: a.foot[1] * yard.H });
    const svg = $("#ev-diagram"), wide = () => svg.getBoundingClientRect().width || 760;
    const fitText = () => { const k = Math.min(3, Math.max(1, 1050 / wide())); svg.style.setProperty("--k", k.toFixed(2)); svg.dataset.dense = k > 1.5 ? "1" : "0"; };
    fitText(); window.addEventListener("resize", fitText);
    const zone = yard.ZONE.polygon.map(([u, v]) => (u * yard.W).toFixed(1) + "," + (v * yard.H).toFixed(1)).join(" ");
    const end = path[path.length - 1], top = a.box[1] * yard.H;
    const beats = path.filter((p) => Math.abs(p.t - Math.round(p.t)) < 0.01 && Math.round(p.t) % 2 === 0 && p.t < 13);
    const beside = { 6: [10, -8], 10: [14, 16], 12: [-20, -14] };       // where each time sits, clear of the path
    const line = (p, q) => { const [x1, y1] = p.split(","), [x2, y2] = q.split(","); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`; };
    svg.innerHTML = `
      <style>.dg-w{fill:none;stroke:var(--dim);stroke-opacity:.55}.dg-z{fill:rgba(var(--sage-rgb),.12);stroke:var(--sage);stroke-width:1.5;stroke-dasharray:9 7}.dg-p{fill:none;stroke:var(--ivory);stroke-width:1.6}.dg-b{fill:var(--ink2);stroke:var(--ivory);stroke-width:1.2}.dg-m{fill:none;stroke:var(--sage);stroke-width:1.6}.dg-d{fill:var(--sage)}
      .dg-t,.dg-s{font:500 calc(11px * var(--k, 1)) "IBM Plex Mono",ui-monospace,Menlo,Consolas,monospace;fill:var(--muted);letter-spacing:.06em}.dg-s{fill:var(--sage)}[data-dense="1"] .dg-x{display:none}</style>
      <g class="dg-w">
        <polyline points="${P(Y.left, 0, G.NEAR)} ${P(Y.left, 0, Y.back)} ${P(Y.right, 0, Y.back)} ${P(Y.right, 0, G.NEAR)}"/>
        <polyline points="${P(Y.left, Y.wallH, G.NEAR)} ${P(Y.left, Y.wallH, Y.back)} ${P(Y.right, Y.wallH, Y.back)} ${P(Y.right, Y.wallH, G.NEAR)}"/>
        ${line(P(Y.left, 0, Y.back), P(Y.left, Y.wallH, Y.back))}${line(P(Y.right, 0, Y.back), P(Y.right, Y.wallH, Y.back))}
        <polygon points="${P(G.GATE.x1, 0, Y.back)} ${P(G.GATE.x2, 0, Y.back)} ${P(G.GATE.x2, G.GATE.h, Y.back)} ${P(G.GATE.x1, G.GATE.h, Y.back)}"/>
        <polygon points="${P(Y.left, 0, G.DOOR.z1)} ${P(Y.left, 0, G.DOOR.z2)} ${P(Y.left, G.DOOR.h, G.DOOR.z2)} ${P(Y.left, G.DOOR.h, G.DOOR.z1)}"/>
      </g>
      <polygon class="dg-z" points="${zone}"/>
      <polyline class="dg-p" points="${path.map((p) => p.x.toFixed(1) + "," + p.y.toFixed(1)).join(" ")}"/>
      ${beats.map((p) => `<circle class="dg-b" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3"/>${beside[Math.round(p.t)] ? `<text x="${(p.x + beside[Math.round(p.t)][0]).toFixed(1)}" y="${(p.y + beside[Math.round(p.t)][1]).toFixed(1)}" class="dg-t${Math.round(p.t) === 6 ? "" : " dg-x"}">${sec(p.t)}</text>` : ""}`).join("")}
      <line class="dg-m" x1="${end.x.toFixed(1)}" y1="${end.y.toFixed(1)}" x2="${end.x.toFixed(1)}" y2="${top.toFixed(1)}"/><circle class="dg-d" cx="${end.x.toFixed(1)}" cy="${top.toFixed(1)}" r="4"/>
      <path class="dg-d" d="M${end.x.toFixed(1)} ${(end.y - 8).toFixed(1)}l8 8-8 8-8-8Z"/>
      ${crossed ? `<circle class="dg-m" cx="${crossed.x.toFixed(1)}" cy="${crossed.y.toFixed(1)}" r="10"/><text x="${(crossed.x + 18).toFixed(1)}" y="${(crossed.y + 26).toFixed(1)}" class="dg-s">INSIDE FROM ${sec(recording.entered).toUpperCase()}</text>` : ""}
      <text x="${(yard.ZONE.polygon[0][0] * yard.W + 16).toFixed(1)}" y="${(yard.ZONE.polygon[0][1] * yard.H + 24).toFixed(1)}" class="dg-s">ZONE A</text>
      <text x="${(end.x + 12).toFixed(1)}" y="${(top + 4).toFixed(1)}" class="dg-s">TRACK ${a.track}</text>
      <text x="24" y="40" class="dg-t dg-x">PATH OF ONE TRACK · ${sec(path[0].t)} TO ${sec(T)}</text>`;
    $("#ev-time").firstChild.textContent = T.toFixed(2) + " s ";
    const visit = $("#visit"), picks = $$("[data-visit]", $("#visit-pick"));
    visit.dataset.pick = "clean";
    picks.forEach((b) => b.addEventListener("click", () => { visit.dataset.pick = b.dataset.visit; picks.forEach((o) => o.setAttribute("aria-pressed", String(o === b))); }));
  }

  // ---------------------------------------------------------------- the hardware film
  {
    const section = $("#hardware"), track = $("#film-track"), stage = $("#film-stage"), canvas = $("#film-canvas"), caps = $$("#film-caps .cap"), stepsBox = $("#film-steps");
    const playBtn = $("#film-play"), BEATS = window.SentinelFilm.BEATS;
    let film = null, beat = -1, auto = 0, lost = false;      // lost: the browser has taken the 3D away, as phones do when memory is short
    const tone = () => (page.theme() === "light" ? "-light" : "");
    const total = () => Math.max(1, track.offsetHeight - stage.offsetHeight);
    const top = () => track.getBoundingClientRect().top + window.scrollY;
    const progress = () => clamp01((window.scrollY - top()) / total());
    const jump = (y) => { try { window.scrollTo({ top: y, behavior: "instant" }); } catch (e) { window.scrollTo(0, y); } };
    const steps = BEATS.map((b, i) => {
      const btn = document.createElement("button");
      btn.type = "button"; btn.setAttribute("aria-label", "Chapter " + (i + 1) + ": " + caps[i].querySelector("h3").textContent.trim());
      btn.title = caps[i].querySelector("h3").textContent.trim();
      btn.addEventListener("click", () => { stopAuto(); window.scrollTo({ top: top() + b.hold * total(), behavior: calm ? "auto" : "smooth" }); });
      btn.addEventListener("keydown", (e) => {
        const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
        if (!d) return;
        e.preventDefault(); const n = steps[Math.min(steps.length - 1, Math.max(0, i + d))]; n.focus(); n.click();
      });
      stepsBox.appendChild(btn);
      return btn;
    });
    function setBeat(i) {
      if (i === beat) return;
      beat = i; stage.dataset.beat = String(i);
      caps.forEach((c, j) => { c.classList.toggle("on", j === i); c.setAttribute("aria-hidden", String(j !== i)); });
      steps.forEach((s, j) => s.setAttribute("aria-current", String(j === i)));
      if (lost) poster();
    }
    const beatAt = (p) => { let i = 0; for (let j = 0; j < BEATS.length; j += 1) if (p >= BEATS[j].at - 0.012) i = j; return i; };
    function onScroll() { const p = progress(); if (film) film.setProgress(p); else setBeat(beatAt(p)); }
    function stopAuto() {
      if (!auto) return;
      cancelAnimationFrame(auto); auto = 0;
      playBtn.dataset.on = "0"; playBtn.setAttribute("aria-label", "Play the sequence"); playBtn.firstElementChild.className = "ico-play"; playBtn.lastElementChild.textContent = "Play the sequence";
    }
    playBtn.addEventListener("click", () => {
      if (auto) return stopAuto();
      let p = progress(); if (p > 0.985) p = 0;
      const from = p, t0 = performance.now(), span = (1 - from) * 30000;
      playBtn.dataset.on = "1"; playBtn.setAttribute("aria-label", "Pause the sequence"); playBtn.firstElementChild.className = "ico-pause"; playBtn.lastElementChild.textContent = "Pause";
      const step = (now) => {
        const k = clamp01((now - t0) / span);
        jump(top() + (from + (1 - from) * k) * total());
        if (k < 1) auto = requestAnimationFrame(step); else stopAuto();
      };
      auto = requestAnimationFrame(step);
    });
    ["wheel", "touchstart", "keydown"].forEach((n) => window.addEventListener(n, (e) => { if (n !== "keydown" || /^(Arrow|Page|Home|End| )/.test(e.key)) { if (!(e.target && e.target.closest && e.target.closest("#film-play"))) stopAuto(); } }, { passive: true }));
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    setBeat(0);

    let stills = [];
    function still() {  // no motion wanted, or no WebGL: the same seven beats as pictures
      if (section.dataset.static) return;
      section.dataset.static = "1";
      const list = $("#film-static"); list.hidden = false;
      const head = document.createElement("h2"); head.className = "kicker mono film-static-h"; head.textContent = "The hardware · shown as stills"; list.before(head);
      caps.forEach((c, i) => {
        const li = document.createElement("li"), img = document.createElement("img"), copy = c.cloneNode(true);
        img.src = cfg.posters + "film-" + (i + 1) + tone() + ".jpg"; img.alt = ""; img.loading = "lazy"; img.width = 1280; img.height = 720;
        copy.classList.add("on"); copy.removeAttribute("aria-hidden"); li.append(img, copy); list.appendChild(li); stills.push(img);
      });
    }
    function load(src) { return new Promise((ok, no) => { if (window.THREE) return ok(); const s = document.createElement("script"); s.src = src; s.onload = () => ok(); s.onerror = () => no(new Error("three.js did not load")); document.head.appendChild(s); }); }
    // the same two questions as site.css: picture above the caption, or beside it. Otherwise the caption lies over the picture.
    const above = window.matchMedia("(max-aspect-ratio: 21/20), (max-width: 899px) and (min-height: 600.02px)"), beside = window.matchMedia("(max-height: 600px) and (min-aspect-ratio: 21/20)");
    const small = () => above.matches || beside.matches, bar = $("#top-bar");
    let room = null;
    function measure() {   // what the bar and the small print take from the picture; a new object only when something changed
      const over = !small(), top = Math.round(bar.offsetHeight - parseFloat(getComputedStyle(bar).paddingBottom)), bottom = over ? 0 : 30;
      if (!room || room.over !== over || room.top !== top || room.bottom !== bottom) room = { over, top, bottom };
    }
    measure(); window.addEventListener("resize", measure);
    const poster = () => { const n = lost ? beat + 1 : 1; $("#film-poster").src = cfg.posters + "film-" + n + (n === 1 && small() ? "-m" : "") + tone() + ".jpg"; };
    poster();
    for (const q of [above, beside]) q.addEventListener("change", () => { measure(); poster(); });      // while "resize" runs, Safari still answers these with the old value
    page.onTheme((name) => { if (film) film.setPalette(name); poster(); stills.forEach((img, i) => { img.src = cfg.posters + "film-" + (i + 1) + tone() + ".jpg"; }); });
    if (calm) still();
    else {
      let begun = false;
      seen(section, (v) => {
        if (!v || begun) return;
        begun = true;
        load(cfg.three).then(() => {
          film = window.SentinelFilm.create({ THREE: window.THREE, courtyard: yard, hardware: window.SentinelHardware, canvas, overlay: $("#film-overlay"), palette: page.theme(), openAt: recording.opened,
            quality: Math.min(window.screen.width, window.screen.height) < 600 || (navigator.deviceMemory && navigator.deviceMemory <= 4) ? "low" : "high", room: () => room,
            trackLabel: cfg.filmTrackLabel, onFrame: (p) => setBeat(film.beatAt(p)) });
          window.sentinelFilm = film;
          film.setProgress(progress(), true); film.render();
          stage.dataset.ready = "1";
          canvas.addEventListener("webglcontextlost", () => { lost = true; stage.dataset.ready = "0"; poster(); });      // each chapter shows its still, in the same place, until the 3D is back
          canvas.addEventListener("webglcontextrestored", () => { lost = false; film.render(); stage.dataset.ready = "1"; poster(); });
          let inView = false;
          const run = () => (inView && !document.hidden ? film.start() : film.stop());
          seen(stage, (x) => { inView = x; run(); }, { rootMargin: "10% 0px" });
          document.addEventListener("visibilitychange", run);
        }).catch((e) => { console.warn("The hardware sequence is shown as stills:", e && e.message); film = null; still(); });
      }, { rootMargin: "150% 0px" });
    }
    onScroll();
    pinned = { at: () => { const r = track.getBoundingClientRect(); return !section.dataset.static && r.top <= 0 && r.bottom >= window.innerHeight ? progress() : null; }, to: (p) => { jump(top() + p * total()); if (film) film.setProgress(p, true); } };
  }

  // ---------------------------------------------------------------- turning a phone or tablet, or resizing a window: the reader keeps their place
  {
    const BLOCKS = "h1, h2, h3, p, li, figure, pre, form, summary, .deck-view, .deck-bar, .tape, .chips, .dw-stage, .dw-tools, dl > div";
    const across = () => document.documentElement.clientWidth, pinched = () => !!window.visualViewport && window.visualViewport.scale > 1.02;      // iPhones report a pinched page as a narrower window
    let width = across(), place = null, turning = false, wait = 0, steps = [];
    const line = () => window.innerHeight * 0.4;
    function note() {      // what is on the reading line: a chapter of the sequence, or the smallest block there
      if (turning || pinched() || across() !== width || document.documentElement.classList.contains("deck-full")) return;
      const p = pinned.at(); if (p !== null) { place = { p }; return; }
      const y = line(), here = $$("main > section[id]").find((s) => { const r = s.getBoundingClientRect(); return r.top <= y && r.bottom > y; });
      let best = null, cost = Infinity;
      if (here) for (const n of $$(BLOCKS, here)) { const r = n.getBoundingClientRect(); if (!r.height) continue; const c = (r.top > y ? r.top - y : r.bottom < y ? y - r.bottom : 0) * 1e3 + r.height; if (c < cost) { cost = c; best = { n, k: (y - r.top) / r.height }; } }
      place = best;
    }
    function back() {
      if (!place) return; if (place.p !== undefined) { pinned.to(place.p); return; }
      const r = place.n.getBoundingClientRect(); if (r.height) window.scrollBy({ top: r.top + Math.min(1.5, Math.max(-0.5, place.k)) * r.height - line(), behavior: "instant" });
    }
    const settle = () => { steps.forEach(clearTimeout); steps = []; turning = false; };
    window.addEventListener("scroll", () => { if (turning) return; clearTimeout(wait); wait = setTimeout(note, 140); }, { passive: true });
    window.addEventListener("resize", () => {
      if (across() === width || pinched()) return;                 // a phone's own bars coming and going change the height only
      width = across(); if (window.scrollY < 2) return;
      settle(); turning = true; back(); steps = [30, 160, 420].map((ms) => setTimeout(back, ms)); steps.push(setTimeout(() => { settle(); note(); }, 460));      // phones settle in steps
    });
    ["touchstart", "wheel", "keydown", "pointerdown"].forEach((n) => window.addEventListener(n, () => { if (turning) settle(); }, { passive: true }));
    note();
  }

  // ---------------------------------------------------------------- the Beta 2 examples
  const start = (name, fn) => { try { return fn(); } catch (e) { console.error(name, e); return null; } };   // one example failing must not take the page with it
  window.sentinelExamples = {
    doorway: start("doorway", () => window.SentinelDoorway.mount($("#dw"), page)),
    ask: start("ask", () => window.SentinelAsk.mount($("#ask"), page)),
    positioning: start("positioning", () => window.SentinelPositioning.mount($("#ptz"), page)),
  };
})();
