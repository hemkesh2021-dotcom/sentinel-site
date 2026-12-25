/* Sentinel site: the visual-chat example (Beta 2, scripted).
   Every answer is written in advance for the frame it is about: what a frame answer says is drawn in that frame, what a
   record answer says is in the scripted case, and each one keeps its own source and time. No model, no request, no
   storage. Questions never operate anything. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./courtyard.js"));
  else root.SentinelAsk = factory(root.SentinelCourtyard);
})(typeof self !== "undefined" ? self : this, function (yard) {
  "use strict";
  const W = yard.W, H = yard.H, OPENED = 227 / 15;           // the recording's own opening frame (assets/track-replay.js)
  const MOMENTS = [
    { id: "arrival", label: "Arrival", times: [8.6, 9.8, 11.0], who: "One person is walking across the yard, away from the gate." },
    { id: "zone", label: "Zone event", times: [OPENED, 17.6, 19.2], who: "One person is on the marked floor near the side door." },
    { id: "retained", label: "Looks away", times: [22.4, 24.0, 27.0], who: "One person is by the side door, turned away from the camera." },
    { id: "visitor", label: "Unknown visitor", times: [47.6, 49.6, 52.0], who: "One person is beside the bench on the right." },
    { id: "stall", label: "Stream stalls", times: [65.5], stale: true, who: "" },
  ];
  const REGION = { box: [0.055, 0.42, 0.415, 0.78], name: "the side door" };       // same shape as the picture, so a crop of it fills the frame
  const SCAN = [["Top left", [0, 0, 0.5263, 0.5263], "The tree and the top of the side door."], ["Top right", [0.4737, 0, 1, 0.5263], "The gate in the back wall."],
    ["Bottom left", [0, 0.4737, 0.5263, 1], "The threshold of the side door, and Zone A."], ["Bottom right", [0.4737, 0.4737, 1, 1], "The bench and the potted plant."]];
  const QUESTIONS = [
    { id: "why", text: "Why did this case open?" }, { id: "see", text: "What can you see here?" }, { id: "door", text: "Is the door open?" },
    { id: "threshold", text: "Show me the threshold." }, { id: "count", text: "How many people entered?" }, { id: "move", text: "Can you move the camera?" }, { id: "now", text: "What is happening now?" },
  ];
  const KIND = { why: "records", count: "records", now: "records", see: "frame", door: "frame", threshold: "frame", scan: "frame", move: "system" };
  const secs = (t) => (t < 10 ? "0" : "") + t.toFixed(2) + " s";

  // ---------------------------------------------------------------- the script: a pure function of the question, the frame and the examples that are on
  function reply(id, moment, t, on) {
    const o = on || {}, m = MOMENTS.find((x) => x.id === moment), hasCase = t >= OPENED - 1e-6, kind = KIND[id];
    if (id === "move") return { kind: "system", text: "I can explain the picture. Use the separate positioning controls to move a compatible camera." };
    if (kind === "frame" && o.memory) return { kind: "system", text: "Visual questions are paused because memory is low. Monitoring continues. You can still ask about the records.", acts: ["records"] };
    if (kind === "frame" && m.stale) return { kind: "system", t, stale: true, text: "The last picture is stale. Return to Arrival for a fresh demo frame.", acts: ["arrival"] };
    if (id === "now") {
      if (m.stale) return { kind: "system", t, stale: true, text: "The last picture is stale. Return to Arrival for a fresh demo frame.", acts: ["arrival"] };
      const s = yard.sample(t), who = s.actors.find((a) => a.confirmed), inside = who && t >= 212 / 15 && who.inZone;
      return { kind: "records", t, text: (who ? `One person is being followed as Track ${who.track}, ${inside ? "inside" : "outside"} Zone A. ` : "Nobody is being followed. ") + (hasCase ? "The latest case opened at 15.13 s." : "No case is open yet.") };
    }
    if (id === "why" || id === "count") {
      if (!hasCase) return { kind: "records", t, text: "There’s no case yet at this moment. The first one opens at 15.13 s, in Zone event.", acts: ["zone"] };
      if (id === "why") return { kind: "records", t: OPENED, text: "Track 73 met the one-second rule inside Zone A at 15.13 s.", acts: ["replay"] };
      return { kind: "records", t: OPENED, text: "The case records visits and gaps. It can’t tell how many different people entered.", lines: ["At least one visit", "No uncertain return in this case"] };
    }
    if (id === "see") return { kind: "frame", t, text: `${m.who} There’s a tree in a planter, a bench, a potted plant, a gate and a side door.` + (o.smoke ? " There may be smoke near the bench." : ""), acts: ["door", "threshold"] };
    if (id === "door") return { kind: "frame", t, text: "The doorway is visible, but this angle doesn’t show whether the door is open.", acts: ["threshold"] };
    if (id === "threshold") return { kind: "frame", t, region: true, text: "This is the threshold, cut out of the same held picture. It’s a digital crop. The camera didn’t move.", acts: ["whole"] };
    if (id === "scan") {
      const s = yard.sample(t), lines = SCAN.map(([name, box, what]) => { const here = s.actors.some((a) => best(a.box) === name); return `${name}: ${what}${here ? " One person." : ""}`; });
      return { kind: "frame", t, text: "Four parts of the same picture, one after another. It can’t look behind the camera.", lines };
    }
    return null;
  }
  function best(box) {   // the part of the scan that holds most of a person
    let top = "", area = 0;
    for (const [name, b] of SCAN) { const a = Math.max(0, Math.min(box[2], b[2]) - Math.max(box[0], b[0])) * Math.max(0, Math.min(box[3], b[3]) - Math.max(box[1], b[1])); if (a > area) { area = a; top = name; } }
    return top;
  }
  function route(words) {   // which example a typed question means, or null
    const q = " " + words.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ").trim() + " ";
    if (/\b(move|pan|tilt|turn|rotate|zoom)\b.*\b(camera|it|left|right|up|down)\b|\bptz\b/.test(q)) return "move";
    if (/\bhow many\b|\bcount\b|\bnumber of\b/.test(q)) return "count";
    if (/\bwhy\b|\breason\b|\bwhat (opened|triggered|caused)\b/.test(q)) return "why";
    if (/\bdoor(way)?\b.*\b(open|closed|shut)\b|\b(open|closed|shut)\b.*\bdoor(way)?\b/.test(q)) return "door";
    if (/\bthreshold\b|\bzoom\b|\bcloser\b|\bdoorway\b/.test(q)) return "threshold";
    if (/\bnow\b|\bhappening\b|\bcurrent(ly)?\b/.test(q)) return "now";
    if (/\bscan\b|\bwhole (view|picture)\b/.test(q)) return "scan";
    if (/\bwhat\b.*\b(see|visible|there|here|picture)\b|\bdescribe\b|\banyone\b|\bwho is\b/.test(q)) return "see";
    return null;
  }
  const script = { MOMENTS, QUESTIONS, SCAN, REGION, OPENED, reply, route, KIND };
  if (typeof document === "undefined") return { script };

  // ================================================================ the page's part
  function smoke(ctx, pal, t) {   // a drawn wisp near the bench: dots on a slow curl, only for the warning example
    ctx.fillStyle = `rgba(${pal.label},1)`;
    for (let i = 0; i < 260; i += 1) {
      const r = Math.sin(i * 91.7 + 17.3) * 43758.5453, u = r - Math.floor(r), q = Math.sin(i * 57.1 + 3.7) * 9631.17, v = q - Math.floor(q);
      const h = u * u * 0.6 + u * 0.4, x = 0.725 + Math.sin(h * 7 + t) * 0.018 + (v - 0.5) * (0.018 + h * 0.07), y = 0.5 - h * 0.34;
      ctx.globalAlpha = 0.6 * (1 - h) + 0.06; ctx.fillRect(x * W - 1, y * H - 1, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  function mount(el, page) {
    const $ = (s) => el.querySelector(s), $$ = (s) => Array.from(el.querySelectorAll(s)), make = (name, cls, text) => { const n = document.createElement(name); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    const icon = (id) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), u = document.createElementNS("http://www.w3.org/2000/svg", "use"); s.setAttribute("aria-hidden", "true"); u.setAttribute("href", "#i-" + id); s.append(u); return s; };
    const log = $("#ask-log"), over = $("#ask-over"), chips = $("#ask-chips"), form = $("#ask-form"), input = $("#ask-input"), simSay = $("#ask-sim-say"), calm = page.calm;
    const S = { moment: "zone", shot: 0, held: false, crop: false, busy: false, memory: false, smoke: false, tile: -1 }, later = [];
    const moment = () => MOMENTS.find((m) => m.id === S.moment), time = () => moment().times[S.shot], wait = (ms, fn) => { later.push(setTimeout(fn, calm ? Math.min(ms, 40) : ms)); };

    // ---- the picture: whole, or a digital crop of the same frame
    const cam = { k: 0 };
    function draw(ctx, t, box, k, scale) {      // k = 0: the whole picture; k = 1: only the crop
      const [x0, y0, x1] = box, z = 1 + (1 / (x1 - x0) - 1) * k;
      ctx.save(); ctx.scale(z, z); ctx.translate(-x0 * W * k, -y0 * H * k);
      yard.render(ctx, yard.sample(t), { view: yard.CAMERA, annotations: true, zoneStrength: t >= 212 / 15 && t < 31.5 ? 1 : 0, zoneFill: 0.05, labelSize: Math.max(11, 11 / (scale || 1)) });
      if (S.smoke) smoke(ctx, yard.paletteFor(ctx), t);
      ctx.restore();
    }
    const pic = page.picture($("#ask-canvas"), (ctx, p) => draw(ctx, time(), REGION.box, cam.k, p.css * (1 + 1.7 * cam.k)));
    const job = page.job($("#ask-stage"), (dt) => { const goal = S.crop ? 1 : 0; cam.k += (goal - cam.k) * (1 - Math.exp(-dt * 9)); if (Math.abs(goal - cam.k) < 0.004) { cam.k = goal; job.run(false); } pic.paint(); });
    function outline(box, label, cls) { const i = make("i", cls); Object.assign(i.style, { left: box[0] * 100 + "%", top: box[1] * 100 + "%", width: (box[2] - box[0]) * 100 + "%", height: (box[3] - box[1]) * 100 + "%" }); if (label) i.append(make("span", "mono", label)); return i; }
    function marks() {
      over.textContent = "";
      if (S.crop) { const map = make("div", "ask-map"); map.append(outline(REGION.box, "", "")); over.append(map); }
      if (S.tile >= 0) { const [name, box] = SCAN[S.tile]; over.append(outline(box, `Part ${S.tile + 1} of 4 · ${name}`, "ask-tile")); }
    }
    function status() {
      const m = moment(), t = time();
      el.dataset.stale = m.stale ? "1" : "0";
      $("#ask-state").textContent = m.stale ? "Stale · last picture" : S.held ? "Held frame" : "Fresh frame"; $("#ask-time").textContent = "Source time " + secs(t);
      $("#ask-canvas").setAttribute("aria-label", "The courtyard as the camera sees it, at " + secs(t) + ". " + (m.stale ? "The stream has stalled and this picture is stale." : m.who));
      $("#ask-note").textContent = m.stale ? "The stream has stalled. This picture is old, so it isn’t used for new visual answers." : S.crop ? "A digital crop of the held picture. The camera didn’t move." : S.held ? "This picture is held. Follow-up questions use it until you refresh." : "New questions use this picture.";
      $("#ask-zoom").textContent = S.crop ? "Show the whole picture" : "Zoom to the side door"; $("#ask-zoom").dataset.on = S.crop ? "1" : "0";
      $("#ask-zoom").disabled = $("#ask-scan").disabled = !!m.stale;
      $("#ask-refresh").textContent = m.stale ? "Try again" : "Refresh frame";
      $$("#ask-moments button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.moment === S.moment)));
      // while an answer is on its way these wait, but they keep the keyboard's focus
      $$("#ask-zoom, #ask-scan, #ask-refresh, .ask-chips button, .ask-form button, .ask-act").forEach((b) => b.setAttribute("aria-disabled", String(S.busy)));
      marks(); pic.paint();
    }
    function setCrop(v) { S.crop = v; if (calm) cam.k = v ? 1 : 0; else job.run(true); status(); }

    // ---- the conversation
    const thumbs = [];
    function thumb(t, region) {
      const c = make("canvas", "ask-thumb"); c.width = 352; c.height = 198; c.setAttribute("role", "img"); c.setAttribute("aria-label", (region ? "The crop" : "The frame") + " this answer is about, at " + secs(t));
      const smoked = S.smoke, paint = () => { const g = c.getContext("2d"), keep = S.smoke; S.smoke = smoked; g.setTransform(352 / W, 0, 0, 352 / W, 0, 0); draw(g, t, REGION.box, region ? 1 : 0, 0.5); S.smoke = keep; };
      paint(); thumbs.push({ c, paint }); return c;
    }
    function trim() { while (log.children.length > 9) log.firstElementChild.remove(); for (let i = thumbs.length - 1; i >= 0; i -= 1) if (!thumbs[i].c.isConnected && thumbs.length > 12) thumbs.splice(i, 1); }
    const toEnd = () => { log.scrollTop = log.scrollHeight; };
    function show(box) {   // on a phone the conversation is part of the page, so an answer that was asked for is brought into view
      if (getComputedStyle(log).overflowY !== "visible") return;
      const r = box.parentNode.getBoundingClientRect(), top = (document.getElementById("top-bar") || { offsetHeight: 86 }).offsetHeight + 2, end = window.innerHeight - 14, by = r.top < top ? r.top - top : r.bottom > end ? Math.min(r.bottom - end, r.top - top) : 0;
      if (Math.abs(by) > 2) window.scrollBy({ top: by, behavior: calm ? "instant" : "smooth" });
    }
    const putAway = () => { if (window.matchMedia("(pointer: coarse)").matches) input.blur(); };       // the on-screen keyboard makes room for the answer
    function note(words) { const li = make("li", "ask-mark mono", words); log.append(li); trim(); toEnd(); }
    function question(words, pending) { const li = make("li", "qa"), q = make("p", "qa-q", words), a = make("div", "qa-a"); a.append(make("p", "qa-wait mono", pending)); li.append(q, a); log.append(li); trim(); toEnd(); return a; }
    function act(name) {
      const doing = { replay: ["Open this case in the replay ↗", () => {}], arrival: ["Return to Arrival", () => choose("arrival")], zone: ["Go to Zone event", () => choose("zone")], whole: ["Show the whole picture", () => setCrop(false)],
        door: ["Is the door open?", () => ask("door")], threshold: ["Show me the threshold.", () => ask("threshold")], records: ["Why did this case open?", () => ask("why")], again: ["Ask again", () => ask("see")] }[name];
      const b = make("button", "ask-act", doing[0]); b.type = "button"; b.addEventListener("click", () => { if (!S.busy || name === "arrival" || name === "zone") doing[1](b); });
      if (name === "replay") b.dataset.trackReplay = "";       // track-replay.js opens it and gives the focus back
      return b;
    }
    const LABEL = { frame: ["Example · Frame", "frame"], records: ["Example · Records", "records"], system: ["Example · System", "system"] };
    function answer(box, r) {
      box.textContent = ""; box.dataset.kind = r.kind;
      const [label, sym] = LABEL[r.kind], src = make("p", "src mono"); src.append(icon(sym), label);
      if (r.t != null) src.append(make("span", "src-t", (r.stale ? "last picture " : "") + secs(r.t)));
      box.append(src);
      const body = make("div", "qa-body"); if (r.kind === "frame") body.append(thumb(r.t, r.region));
      const words = make("div"); words.append(make("p", "qa-p", r.text)); if (r.lines) { const ul = make("ul", "qa-lines"); r.lines.forEach((l) => ul.append(make("li", "", l))); words.append(ul); }
      if (r.acts) { const row = make("p", "qa-acts"); r.acts.forEach((a) => row.append(act(a))); words.append(row); }
      body.append(words); box.append(body); toEnd();
    }
    const waiting = { frame: "Looking at the held picture", records: "Checking the records", system: "One moment" };
    function ask(id, words) {
      if (S.busy) return;
      const text = words || (QUESTIONS.find((q) => q.id === id) || { text: "Scan the view" }).text, kind = KIND[id], m = moment(), usesFrame = kind === "frame" && !m.stale && !S.memory;
      if (usesFrame) S.held = true;
      S.busy = true; const box = S.pending = question(text, waiting[kind]); status();
      if (id === "scan" && usesFrame) { scan(box); return; }
      wait(kind === "frame" ? 750 : 420, () => { S.busy = false; S.pending = null; const r = reply(id, S.moment, time(), S); if (r.region) setCrop(true); answer(box, r); status(); show(box); });
    }
    function scan(box) {
      if (S.crop) setCrop(false);
      const step = (i) => { if (i >= 4) { S.tile = -1; S.busy = false; S.pending = null; answer(box, reply("scan", S.moment, time(), S)); status(); show(box); return; } S.tile = i; status(); box.firstElementChild.textContent = "Part " + (i + 1) + " of 4"; wait(620, () => step(i + 1)); };
      step(0);
    }
    function choose(id) {
      later.splice(0).forEach(clearTimeout);
      if (S.pending) { answer(S.pending, { kind: "system", text: "You changed the picture, so this question wasn’t answered." }); sim(""); }      // no late answer, and none left hanging
      Object.assign(S, { moment: id, shot: 0, held: false, busy: false, tile: -1, crop: false, pending: null }); cam.k = 0;
      status(); note(moment().stale ? "The stream stalls at " + secs(time()) : moment().label + " · " + secs(time())); chipsFor();
    }

    // ---- what can be asked
    function chipsFor(focus) {
      chips.textContent = "";
      const first = moment().stale ? ["now", "why", "count", "see"] : ["why", "see", "door", "threshold", "count", "move", "now"];
      for (const id of first) { const b = make("button", "chip", QUESTIONS.find((q) => q.id === id).text); b.type = "button"; b.addEventListener("click", () => ask(id)); chips.append(b); }
      if (focus && chips.firstElementChild) chips.firstElementChild.focus({ preventScroll: true });
    }
    for (const m of MOMENTS) { const b = make("button", "chip", m.label); b.type = "button"; b.dataset.moment = m.id; b.addEventListener("click", () => choose(m.id)); $("#ask-moments").append(b); }
    form.addEventListener("submit", (e) => {
      e.preventDefault(); const words = input.value.trim(); if (!words || S.busy) return;
      const id = route(words);
      putAway();
      if (id) { input.value = ""; ask(id, words); return; }
      const box = question(words, ""); input.value = "";
      box.textContent = ""; box.dataset.kind = "system"; box.append(make("p", "qa-p", "This demo has scripted answers. Try one of these questions."));
      const row = make("p", "qa-acts"); row.append(act("records"), act("door"), act("threshold")); box.append(row); toEnd(); show(box);
    });
    $("#ask-refresh").addEventListener("click", () => {
      if (S.busy) return;
      if (moment().stale) { note("No fresh frame. The last one is from " + secs(time())); return; }
      if (S.shot + 1 >= moment().times.length) { note("This is the newest frame in this example"); return; }
      S.shot += 1; S.held = false; if (S.crop) setCrop(false); status(); note("Frame refreshed · " + secs(time()));
    });
    $("#ask-zoom").addEventListener("click", () => { if (S.busy) return; S.held = true; setCrop(!S.crop); });
    $("#ask-scan").addEventListener("click", () => ask("scan"));

    // ---- when something else happens
    function sim(words, small, warn) { simSay.textContent = ""; simSay.hidden = !words; if (!words) return; if (warn) simSay.append(icon("warn")); const s = make("span"); s.append(make("b", "", words)); if (small) s.append(" " + small); simSay.append(s); }
    $("#ask-interrupt").addEventListener("click", () => {
      if (S.busy) return; if (moment().stale) choose("zone"); if (S.memory) memory(false);
      S.held = true; S.busy = true; const box = S.pending = question("What can you see here?", waiting.frame); status(); sim("A question is running.");
      wait(1000, () => {
        S.pending = null; answer(box, { kind: "system", text: "Monitoring took priority. Ask again when the scene check finishes." }); show(box); sim("A local incident arrived.", "Its scene check goes first, so the unfinished answer was dropped. It won’t appear later.");
        wait(2600, () => { S.busy = false; const row = make("p", "qa-acts"); row.append(act("again")); box.append(row); status(); toEnd(); sim("The scene check has finished.", "You can ask again."); });
      });
    });
    function memory(v) { S.memory = v; const b = $("#ask-memory"); b.dataset.on = v ? "1" : "0"; b.textContent = v ? "Memory recovers" : "Memory runs low"; sim(v ? "Visual questions are paused." : "Visual questions are available again.", v ? "This simulates low memory. Monitoring continues, and questions about the records still work." : ""); status(); }
    $("#ask-memory").addEventListener("click", () => { if (!S.busy) memory(!S.memory); });
    $("#ask-smoke").addEventListener("click", () => {
      if (moment().stale) choose("zone"); S.smoke = !S.smoke; const b = $("#ask-smoke"); b.dataset.on = S.smoke ? "1" : "0"; b.textContent = S.smoke ? "Clear the smoke example" : "A possible smoke warning";
      if (S.smoke) { if (S.crop) setCrop(false); sim("Possible smoke in this frame. Check the scene.", "Local warning, unconfirmed · frame " + secs(time()) + ". It stays on the dashboard. No message is sent.", true); } else sim("");
      status();
    });

    page.onTheme(() => thumbs.forEach((x) => x.paint()));
    // it starts in use, with one answer from the record and one from the picture
    for (const id of ["why", "door"]) answer(question(QUESTIONS.find((q) => q.id === id).text, ""), reply(id, S.moment, time(), S));
    S.held = true; status(); chipsFor();
    return { state: S, ask, choose, script };
  }

  return { script, mount };
});
