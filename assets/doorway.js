/* Sentinel site: the doorway walkthrough (Beta 2, simulated).
   One drawn doorway, three scripted passes, and the zone rule as the tester package describes it: the bottom centre of a
   person's box is checked against a polygon on the picture; a stay of one second opens a case; a gap of more than one
   second ends a presence; losing the track is never read as leaving. Nothing here is a camera, a model or a device, and
   every edit lives in memory only. The engine at the top is pure (tested on its own); mount() below is the page's part.
   It is separate from the Track 73 recording: nothing on this page can change that replay. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./courtyard.js"));
  else root.SentinelDoorway = factory(root.SentinelCourtyard);
})(typeof self !== "undefined" ? self : this, function (yard) {
  "use strict";

  // ---------------------------------------------------------------- the picture: a level camera facing a doorway (metres)
  const W = 960, H = 540, F = 1000, EYE = 3.0, HORIZON = -60, FPS = 15;
  const DOOR = { x: 0.62, z: 7.0, h: 2.15 };
  const view = { id: "doorway", walls: { right: false }, proj(x, y, z, out) {
    if (z < 0.5) return false;
    out[0] = W / 2 + (F * x) / z; out[1] = HORIZON + (F * (EYE - y)) / z; out[2] = z; out[3] = F / z; return true;
  } };
  const at = (x, y, z) => { const o = [0, 0, 0, 0]; view.proj(x, y, z, o); return o; };
  const OPENING = (() => { const a = at(-DOOR.x, DOOR.h, DOOR.z), b = at(DOOR.x, 0, DOOR.z); return { x0: a[0], y0: a[1], x1: b[0], y1: b[1] }; })();
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, k) => a + (b - a) * k;

  // ---------------------------------------------------------------- the three passes: [seconds, x, z]
  const PASSES = {
    past: { label: "Walk past", length: 7.8, tracks: [{ id: 31, keys: [[0.4, -3.05, 5.5], [7.4, 3.05, 5.44]] }] },
    inside: { label: "Step inside", length: 11.0, tracks: [{ id: 32, keys: [[0.3, -2.9, 5.38], [3.2, -0.75, 5.8], [4.6, 0.02, 6.55], [7.4, 0.02, 6.55], [9.0, 0.06, 8.05], [10.8, 0.14, 9.9]] }] },
    lost: { label: "Lose sight of the track", length: 16.0, tracks: [
      { id: 33, keys: [[0.3, -2.9, 5.38], [3.2, -0.75, 5.8], [4.6, 0.0, 6.5], [6.3, 0.0, 6.6], [7.2, -0.32, 7.3], [8.3, -1.7, 7.7]] },
      { id: 34, keys: [[11.0, -1.7, 7.7], [12.0, -0.34, 7.3], [12.6, 0.06, 6.75], [16.0, 0.06, 6.75]] }] },
  };
  const DEFAULT_ZONE = [[350, 428], [610, 428], [553, 321], [407, 321]].map(([x, y]) => [x / W, y / H]);
  const DEFAULT_LINE = [[0.396, 0.702], [0.604, 0.702]];
  const RULE = { hold: 1.0, gap: 1.0 };              // seconds inside before a case opens; seconds unseen before a presence ends

  function along(keys, t) {
    if (t < keys[0][0] || t > keys[keys.length - 1][0]) return null;
    let i = 0; while (i < keys.length - 2 && t >= keys[i + 1][0]) i += 1;
    const [t0, x0, z0] = keys[i], [t1, x1, z1] = keys[i + 1], still = x0 === x1 && z0 === z1;
    const k = (t - t0) / (t1 - t0), e = still ? k : k * k * (3 - 2 * k) * 0.35 + k * 0.65, dist = Math.hypot(x1 - x0, z1 - z0);
    let walked = 0; for (let j = 0; j < i; j += 1) walked += Math.hypot(keys[j + 1][1] - keys[j][1], keys[j + 1][2] - keys[j][2]);
    const last = keys[keys.length - 1][0];
    return { X: lerp(x0, x1, e), Z: lerp(z0, z1, e), heading: still ? 0 : Math.atan2(x0 - x1, z0 - z1), moving: !still, walked: walked + dist * e,
      appear: clamp((t - keys[0][0]) / 0.5, 0, 1) * (last >= 15.9 ? 1 : clamp((last - t) / 0.5, 0, 1)) };
  }
  // The person's box on the picture, as a detector would give it: only what the wall leaves visible. null: not seen.
  function boxOf(p) {
    const foot = at(p.X, 0, p.Z), head = at(p.X, 1.81, p.Z), s = foot[3], half = 0.31 * s;
    let x0 = foot[0] - half, x1 = foot[0] + half;
    const y0 = head[1], y1 = foot[1] + 0.04 * s;
    if (p.Z > DOOR.z) { const full = x1 - x0; x0 = Math.max(x0, OPENING.x0); x1 = Math.min(x1, OPENING.x1); if (x1 - x0 < full * 0.45) return null; }
    if (x1 < 6 || x0 > W - 6) return null;
    return [clamp(x0 / W, 0, 1), clamp(y0 / H, 0, 1), clamp(x1 / W, 0, 1), clamp(y1 / H, 0, 1)];
  }
  const pointOf = (box) => [(box[0] + box[2]) / 2, box[3]];     // the bottom centre of the box: a point on the picture, not a foot

  function personAt(passId, t) {
    for (const track of PASSES[passId].tracks) { const p = along(track.keys, t); if (p) return Object.assign({ track: track.id }, p); }
    return null;
  }

  // ---------------------------------------------------------------- zones: the same checks the configuration makes
  const contains = (polygon, point) => yard.inPolygon(point, polygon);
  const area = (pts) => pts.reduce((sum, p, i) => { const q = pts[(i + 1) % pts.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  const turn = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const crosses = (a, b, c, d) => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;
  const onEdge = (a, b, p) => turn(a, b, p) === 0 && Math.min(a[0], b[0]) <= p[0] && p[0] <= Math.max(a[0], b[0]) && Math.min(a[1], b[1]) <= p[1] && p[1] <= Math.max(a[1], b[1]);
  function zoneProblem(pts) {      // why these corners are not a usable zone, or ""
    const n = pts.length, next = (i) => pts[(i + 1) % n];
    if (n < 3) return "A zone needs at least three corners.";
    if (pts.some((p, i) => p[0] === next(i)[0] && p[1] === next(i)[1])) return "Two corners are in the same place. Move one of them.";
    if (Math.abs(area(pts)) < 0.0008) return "That zone is too small to use.";
    for (let i = 0; i < n; i += 1) for (let j = i + 2; j < n; j += 1) {
      if (i === 0 && j === n - 1) continue;                              // neighbours share a corner
      const a = pts[i], b = next(i), c = pts[j], d = next(j);
      if (crosses(a, b, c, d) || onEdge(a, b, c) || onEdge(a, b, d) || onEdge(c, d, a) || onEdge(c, d, b)) return "Two edges cross. Move a corner back.";
    }
    return "";
  }
  function boxTouches(box, pts) {  // does any part of the box lie over the zone?
    const c = [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]];
    return pts.some(([x, y]) => x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3]) || c.some((p) => contains(pts, p))
      || c.some((p, i) => pts.some((q, j) => crosses(p, c[(i + 1) % 4], q, pts[(j + 1) % pts.length])));
  }

  // ---------------------------------------------------------------- the rule, run over one pass: a pure function of the zone
  // A presence runs from its first to its latest point inside. It ends once no point has been inside for longer than the gap,
  // so stepping out for a moment changes nothing. Seen outside by then: a confirmed exit. Not seen at all: a lost track.
  function evaluate(passId, polygon, line) {
    const pass = PASSES[passId], frames = [], presences = [], crossings = [], n = Math.round(pass.length * FPS);
    let open = null, gone = false, opened = null, lastSeen = null, before = null;
    const close = (t) => { gone = open.out === null; open.end = gone ? { t: open.last, why: "lost", known: t } : { t: open.out, why: "exit", known: t }; open = null; };
    for (let i = 0; i <= n; i += 1) {
      const t = i / FPS, person = personAt(passId, t), box = person ? boxOf(person) : null;
      const f = { i, t, person, box, track: box ? person.track : null, point: box ? pointOf(box) : null, inside: false, phase: "none", dwell: 0, overlap: false, lastSeen: null };
      if (open && ((box && open.track !== f.track) || t - open.last > RULE.gap + 1e-6)) close(t);      // another number is another presence, whoever it is
      if (box) {
        gone = false;
        f.inside = contains(polygon, f.point);
        f.overlap = !f.inside && boxTouches(box, polygon);
        if (f.inside) {
          if (!open) { open = { track: f.track, first: t, last: t, out: null, qualified: null, end: null }; presences.push(open); }
          open.last = t; open.out = null;
          if (open.qualified === null && t - open.first >= RULE.hold - 1e-6) { open.qualified = t; if (!opened) opened = { t, track: f.track, first: open.first }; }
          f.dwell = Math.min(RULE.hold, t - open.first);
          f.phase = open.qualified === null ? "inside" : "case";
        } else {
          f.phase = "outside";
          if (open && open.out === null) open.out = t;
        }
        if (line && before && before.track === f.track && crosses(before.point, f.point, line[0], line[1])) crossings.push({ t, track: f.track, way: f.point[1] < before.point[1] ? "in" : "out" });
        before = { track: f.track, point: f.point }; lastSeen = { t, track: f.track, point: f.point, box, inside: f.inside };
      } else if (open || gone) { f.phase = "lost"; f.lastSeen = lastSeen; }
      frames.push(f);
    }
    return { passId, polygon, frames, presences, crossings, opened };
  }
  const frameAt = (run, t) => run.frames[clamp(Math.floor(t * FPS + 1e-6), 0, run.frames.length - 1)];

  // What a reader may conclude by time t. It never turns a gap into a departure or a second person.
  function tally(run, t) {
    const stays = run.presences.filter((p) => p.qualified !== null && p.qualified <= t + 1e-6);
    let returns = 0, unsure = 0;
    for (let i = 1; i < stays.length; i += 1) { const prev = stays[i - 1]; if (prev.end && prev.end.why === "exit" && prev.track === stays[i].track) returns += 1; else unsure += 1; }
    const last = stays[stays.length - 1], ended = last && last.end && last.end.known <= t + 1e-6 ? last.end.why : null;
    const word = (k, one, many) => (k === 1 ? "One " + one : k + " " + many);
    return { stays: stays.length, unsure, returns, ended,
      visit: stays.length ? "At least one visit" : "No visit recorded",
      note: unsure ? word(unsure, "return uncertain", "returns uncertain") : ended === "lost" ? "Exit not seen" : returns ? word(returns, "confirmed return", "confirmed returns") : ended === "exit" ? "Confirmed exit" : "",
      inward: run.crossings.filter((c) => c.way === "in" && c.t <= t + 1e-6).length, outward: run.crossings.filter((c) => c.way === "out" && c.t <= t + 1e-6).length };
  }
  function moments(run) {          // what is worth stopping at, in order
    const out = [{ t: 0, kind: "start" }];
    let prev = "none";
    for (const f of run.frames) {
      const kind = f.phase === "none" ? null : f.phase;
      if (kind && kind !== prev) { out.push({ t: f.t, kind }); prev = kind; }
      if (f.overlap && !out.some((m) => m.kind === "overlap") && Math.abs((f.box[0] + f.box[2]) / 2 - 0.5) < 0.02) out.push({ t: f.t, kind: "overlap" });
    }
    for (const p of run.presences) if (p.qualified !== null && p.end) out.push({ t: p.end.known, kind: "settled" });
    const last = run.frames[run.frames.length - 1].t;
    out.push({ t: last, kind: "end" });
    return out.sort((a, b) => a.t - b.t).filter((m, i, all) => !i || m.t - all[i - 1].t > 0.05);
  }

  const engine = { W, H, FPS, PASSES, DEFAULT_ZONE, DEFAULT_LINE, RULE, OPENING, evaluate, frameAt, tally, moments, zoneProblem, contains, boxOf, personAt, pointOf };
  if (typeof document === "undefined") return { engine };

  // ================================================================ the drawing
  const pens = yard.pens;
  const MODEL = (() => {
    const near = [], mid = [], far = [], wallNear = [], wall = [], room = [], shrub = [], props = [], lines = [], frame = [], joints = [], lamp = [];
    const seg = (o, a, b) => o.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    for (let x = -3.75; x < 3.8; x += 0.1) for (let z = 4.98; z < DOOR.z; z += 0.1) { const d = Math.hypot(x * 0.8, z - DOOR.z); (d < 0.95 ? near : d < 1.75 ? mid : far).push(x, 0, z); }
    for (let x = -3.75; x < 3.8; x += 0.1) for (let y = 0.05; y < 2.9; y += 0.1) if (Math.abs(x) > DOOR.x + 0.12 || y > DOOR.h + 0.12) { const d = Math.hypot(x, (y - 2.2) * 1.15); (d < 1.15 ? wallNear : wall).push(x, y, DOOR.z); }
    for (let x = -1.25; x < 1.3; x += 0.1) { for (let z = DOOR.z + 0.35; z < 10.5; z += 0.1) room.push(x, 0, z); for (let y = 0.1; y < 2.6; y += 0.15) room.push(x, y, 10.5); }
    for (const s of [-1, 1]) {                                       // the two halves of the wall, the frame, its reveal
      seg(lines, [s * (DOOR.x + 0.1), 0, DOOR.z], [s * 4, 0, DOOR.z]);
      seg(frame, [s * DOOR.x, 0, DOOR.z], [s * DOOR.x, DOOR.h, DOOR.z]); seg(frame, [s * (DOOR.x + 0.1), 0, DOOR.z], [s * (DOOR.x + 0.1), DOOR.h + 0.1, DOOR.z]);
      seg(joints, [s * DOOR.x, 0, DOOR.z + 0.24], [s * DOOR.x, DOOR.h, DOOR.z + 0.24]); seg(joints, [s * DOOR.x, 0, DOOR.z], [s * DOOR.x, 0, DOOR.z + 0.24]);
    }
    seg(frame, [-DOOR.x, DOOR.h, DOOR.z], [DOOR.x, DOOR.h, DOOR.z]); seg(frame, [-DOOR.x - 0.1, DOOR.h + 0.1, DOOR.z], [DOOR.x + 0.1, DOOR.h + 0.1, DOOR.z]);
    seg(frame, [-DOOR.x, 0, DOOR.z], [DOOR.x, 0, DOOR.z]); seg(joints, [-DOOR.x, 0, DOOR.z + 0.24], [DOOR.x, 0, DOOR.z + 0.24]);
    seg(joints, [-1.4, 0, 10.5], [1.4, 0, 10.5]);
    for (let x = -3; x <= 3; x += 1) seg(joints, [x, 0, 4.98], [x, 0, DOOR.z]);
    for (const z of [5.4, 6.2]) seg(joints, [-4, 0, z], [4, 0, z]);
    const box = (x1, x2, h, z1, z2) => { const c = [[x1, 0, z1], [x2, 0, z1], [x2, 0, z2], [x1, 0, z2], [x1, h, z1], [x2, h, z1], [x2, h, z2], [x1, h, z2]];
      [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]].forEach(([i, j]) => seg(props, c[i], c[j])); };
    box(-2.62, -1.92, 0.46, 6.28, 6.78); box(1.75, 2.95, 0.44, 6.4, 6.78);
    let s = 1; const rnd = () => { const v = Math.sin((s += 1) * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
    for (const [cx, cy, r] of [[-2.27, 1.06, 0.5], [-2.5, 0.8, 0.3], [-2.02, 0.84, 0.32], [-2.24, 1.46, 0.3]]) for (let i = 0; i < Math.round(420 * r * r) + 18; i += 1) {
      const th = Math.acos(2 * rnd() - 1), ph = rnd() * Math.PI * 2, q = r * (0.72 + 0.28 * Math.sqrt(rnd()));
      shrub.push(cx + q * Math.sin(th) * Math.cos(ph), cy + q * Math.cos(th), 6.53 + q * 0.6 * Math.sin(th) * Math.sin(ph));
    }
    for (let i = 0; i < 18; i += 1) { const a = Math.PI * (i / 18), b = Math.PI * ((i + 1) / 18); seg(lamp, [0.13 * Math.cos(a), 2.42 + 0.09 * Math.sin(a), DOOR.z], [0.13 * Math.cos(b), 2.42 + 0.09 * Math.sin(b), DOOR.z]); }
    seg(lamp, [-0.13, 2.42, DOOR.z], [0.13, 2.42, DOOR.z]);
    const f = (a) => new Float32Array(a);
    return { near: f(near), mid: f(mid), far: f(far), wallNear: f(wallNear), wall: f(wall), room: f(room), shrub: f(shrub), props: f(props), lines: f(lines), frame: f(frame), joints: f(joints), lamp: f(lamp) };
  })();

  function paintDoor(ctx, v, k, pal) {
    const dot = Math.max(1.05, 1.3 / k), g = pal.gain, e = pal.edge, line = (a) => `rgba(${pal.line},${Math.min(1, a * e).toFixed(3)})`, lit = (a) => `rgba(${pal.accent},${a})`;
    pens.ground(ctx, pal);
    // the light that falls out of the doorway
    for (let i = 0; i < 7; i += 1) {      // seven widening fans, so its edge is soft
      const w = 0.95 + i * 0.16, spill = [at(-DOOR.x - i * 0.02, 0, DOOR.z), at(DOOR.x + i * 0.02, 0, DOOR.z), at(w, 0, 4.9), at(-w, 0, 4.9)], lg = ctx.createLinearGradient(0, OPENING.y1, 0, H * 0.98);
      lg.addColorStop(0, lit(pal.name === "light" ? 0.016 : 0.018)); lg.addColorStop(1, lit(0));
      ctx.beginPath(); spill.forEach((p, j) => (j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fillStyle = lg; ctx.fill();
    }
    ctx.lineWidth = Math.max(0.7, 1 / k);
    ctx.strokeStyle = line(0.1); pens.lines(ctx, MODEL.joints, v);
    ctx.fillStyle = pal.dot; pens.dots(ctx, MODEL.far, v, dot, 0.3 * g, 0); pens.dots(ctx, MODEL.mid, v, dot, 0.44 * g, 0); pens.dots(ctx, MODEL.near, v, dot * 1.08, 0.66 * g, 0);
    ctx.fillStyle = pal.wall; pens.dots(ctx, MODEL.wall, v, dot, 0.2 * g, 0); pens.dots(ctx, MODEL.wallNear, v, dot, 0.36 * g, 0);
    // through the opening
    ctx.save(); ctx.beginPath(); ctx.rect(OPENING.x0, OPENING.y0, OPENING.x1 - OPENING.x0, OPENING.y1 - OPENING.y0); ctx.clip();
    const rg = ctx.createLinearGradient(0, OPENING.y0, 0, OPENING.y1); rg.addColorStop(0, lit(0.015)); rg.addColorStop(1, lit(pal.name === "light" ? 0.11 : 0.12));
    ctx.fillStyle = rg; ctx.fillRect(OPENING.x0, OPENING.y0, OPENING.x1 - OPENING.x0, OPENING.y1 - OPENING.y0);
    ctx.fillStyle = pal.dot; pens.dots(ctx, MODEL.room, v, dot * 0.95, 0.42 * g, 0);
    ctx.strokeStyle = line(0.2); pens.lines(ctx, MODEL.joints, v);
    ctx.restore();
    ctx.strokeStyle = line(0.42); pens.lines(ctx, MODEL.lines, v); pens.lines(ctx, MODEL.props, v);
    ctx.strokeStyle = line(0.72); ctx.lineWidth = Math.max(0.8, 1.25 / k); pens.lines(ctx, MODEL.frame, v);
    ctx.strokeStyle = lit(0.8); pens.lines(ctx, MODEL.lamp, v);
    ctx.fillStyle = pal.leaf; pens.dots(ctx, MODEL.shrub, v, dot * 1.05, 0.6, 0);
  }

  const body = new Float32Array(yard.BODY_N * 3);
  function tracePolygon(ctx, pts, close) { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * W, y * H) : ctx.moveTo(x * W, y * H))); if (close !== false) ctx.closePath(); }

  // One picture of the walkthrough. o: {zone, draft, drawing, line, phaseOf (frame), palette}
  function drawScene(ctx, frame, o) {
    const m = ctx.getTransform(), k = Math.max(0.25, Math.hypot(m.a, m.b)), pal = yard.paletteFor(ctx, o.palette), px = Math.max(1, o.px || 1), acc = (a) => `rgba(${pal.accent},${a})`;
    pens.still(ctx, view, pal, paintDoor, o.stillAt);
    // the active zone; while a draft is open it steps back to a thin line
    const quiet = !!o.draft || !!o.drawing, lively = !quiet && (frame.phase === "inside" || frame.phase === "case");
    if (o.zone) {
      tracePolygon(ctx, o.zone); ctx.fillStyle = acc(quiet ? 0.03 : lively ? 0.2 : 0.1); ctx.fill();
      ctx.setLineDash(quiet ? [2, 5] : []); ctx.lineWidth = (quiet ? 1 : lively ? 2.2 : 1.6) * px; ctx.strokeStyle = acc(quiet ? 0.6 : 0.95); ctx.stroke(); ctx.setLineDash([]);
    }
    if (o.draft) { tracePolygon(ctx, o.draft); ctx.fillStyle = acc(o.bad ? 0.03 : 0.16); ctx.fill(); ctx.setLineDash([7 * px, 5 * px]); ctx.lineWidth = 1.8 * px; ctx.strokeStyle = acc(1); ctx.stroke(); ctx.setLineDash([]); }
    if (o.drawing && o.drawing.length) {
      tracePolygon(ctx, o.cursor ? o.drawing.concat([o.cursor]) : o.drawing, false); ctx.setLineDash([7 * px, 5 * px]); ctx.lineWidth = 1.8 * px; ctx.strokeStyle = acc(1); ctx.stroke(); ctx.setLineDash([]);
      for (const [x, y] of o.drawing) { ctx.fillStyle = acc(1); ctx.fillRect(x * W - 3.5 * px, y * H - 3.5 * px, 7 * px, 7 * px); }
    }
    if (o.line) {
      const [a, b] = o.line, ax = a[0] * W, ay = a[1] * H, bx = b[0] * W, by = b[1] * H, mx = (ax + bx) / 2, my = (ay + by) / 2;
      ctx.strokeStyle = `rgba(${pal.label},.85)`; ctx.lineWidth = 1.6 * px; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
      for (const [x, y] of [[ax, ay], [bx, by]]) { ctx.moveTo(x, y - 7 * px); ctx.lineTo(x, y + 7 * px); }
      ctx.moveTo(mx, my); ctx.lineTo(mx, my - 20 * px); ctx.moveTo(mx - 5 * px, my - 14 * px); ctx.lineTo(mx, my - 20 * px); ctx.lineTo(mx + 5 * px, my - 14 * px); ctx.stroke();
    }
    const person = frame.person;
    if (person && person.appear > 0.01) {
      ctx.save();
      if (person.Z > DOOR.z) { ctx.beginPath(); ctx.rect(OPENING.x0, OPENING.y0, OPENING.x1 - OPENING.x0, OPENING.y1 - OPENING.y0); ctx.clip(); }
      pens.person(ctx, view, { world: { X: person.X, Z: person.Z }, heading: person.heading, moving: person.moving, walked: person.walked, appear: person.appear, confirmed: true, id: "a" }, body, k, { trail: false, ring: false }, pal);
      ctx.restore();
    }
    const boxed = (box, dash, alpha) => { ctx.setLineDash(dash); ctx.lineWidth = 1.3 * px; ctx.strokeStyle = `rgba(${pal.bracket},${alpha})`; ctx.strokeRect(box[0] * W, box[1] * H, (box[2] - box[0]) * W, (box[3] - box[1]) * H); ctx.setLineDash([]); };
    if (frame.box) { boxed(frame.box, [], 0.85); mark(ctx, frame.point, frame.phase, frame.dwell, pal, px); }
    else if (frame.phase === "lost" && frame.lastSeen) { boxed(frame.lastSeen.box, [4 * px, 5 * px], 0.5); mark(ctx, frame.lastSeen.point, "lost", 0, pal, px); }
  }

  // The checked point. Its shape says what the rule makes of it: open ring, filling ring, diamond, broken ring.
  function mark(ctx, point, phase, dwell, pal, px) {
    const x = point[0] * W, y = point[1] * H, r = 11 * px, solid = `rgba(${pal.accent},1)`, halo = `rgba(${pal.halo},.92)`;
    ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(x, y, r + 3 * px, 0, Math.PI * 2); ctx.fillStyle = halo; ctx.fill();
    if (phase === "case") {
      ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fillStyle = solid; ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, 2.4 * px, 0, Math.PI * 2); ctx.fillStyle = halo; ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(x, y, r - 1.5 * px, 0, Math.PI * 2); ctx.lineWidth = (phase === "inside" ? 1.2 : 2) * px; ctx.strokeStyle = phase === "inside" ? `rgba(${pal.accent},.4)` : solid;
      if (phase === "lost") ctx.setLineDash([3 * px, 5 * px]); ctx.stroke(); ctx.setLineDash([]);
      if (phase === "inside") { ctx.beginPath(); ctx.arc(x, y, r - 1.5 * px, -Math.PI / 2, -Math.PI / 2 + Math.max(0.03, dwell / RULE.hold) * Math.PI * 2); ctx.lineWidth = 4 * px; ctx.strokeStyle = solid; ctx.stroke(); }
      if (phase !== "lost") { ctx.beginPath(); ctx.arc(x, y, 3 * px, 0, Math.PI * 2); ctx.fillStyle = solid; ctx.fill(); }
      else { ctx.beginPath(); ctx.moveTo(x - 3 * px, y - 3 * px); ctx.lineTo(x + 3 * px, y + 3 * px); ctx.moveTo(x + 3 * px, y - 3 * px); ctx.lineTo(x - 3 * px, y + 3 * px); ctx.lineWidth = 1.6 * px; ctx.strokeStyle = solid; ctx.stroke(); }
    }
    ctx.lineCap = "butt";
  }

  // ================================================================ the page's part
  function mount(el, page) {
    const $ = (s) => el.querySelector(s), $$ = (s) => Array.from(el.querySelectorAll(s)), copyOf = (pts) => pts.map((p) => p.slice());
    const stage = $("#dw-stage"), canvas = $("#dw-canvas"), over = $("#dw-over"), tag = $("#dw-tag"), loupe = $("#dw-loupe"), flash = $("#dw-flash");
    const range = $("#dw-range"), play = $("#dw-play"), say = $("#dw-say"), calm = page.calm, ctx = canvas.getContext("2d"), lens = loupe.getContext("2d");
    const NOTE = {
      past: (r) => (r.opened ? "Someone walks past the door. With this zone their checked point goes inside, so walking past counts." : "Someone walks past the door. Their box covers the zone, but the checked point stays in front of it."),
      inside: () => "Someone walks up to the door, waits on the threshold and goes in.",
      lost: () => "Someone goes in and the wall hides them. A few seconds later, someone comes back into view.",
    };
    const S = { pass: "inside", t: 0, playing: false, begun: false, held: false, resume: false, active: copyOf(DEFAULT_ZONE), saved: null, draft: null, drawing: null, cursor: null, line: false, zoom: false, launch: 1, busy: false };
    let run = evaluate(S.pass, S.active, null);
    const text = (node, value) => { if (node.textContent !== value) node.textContent = value; };
    const secs = (t) => (t < 10 ? "0" : "") + t.toFixed(2) + " s", length = () => PASSES[S.pass].length;
    const corners = (pts) => "Doorway · " + pts.length + " corners", same = (a, b) => a && b && a.length === b.length && a.every((p, i) => Math.abs(p[0] - b[i][0]) < 1e-4 && Math.abs(p[1] - b[i][1]) < 1e-4);

    // ---- one mapping between the screen and the picture: through letterboxing, the held picture's zoom and any page zoom
    const cam = { k: 1, x: 0, y: 0 }, goal = { k: 1, x: 0, y: 0 };
    let scaleNow = 1;
    function fit() { const w = stage.clientWidth || W, h = stage.clientHeight || H, s = Math.min(w / W, h / H); return { w, h, s, ox: (w - W * s) / 2, oy: (h - H * s) / 2 }; }
    const toStage = ([u, v], f) => [f.ox + (u * W - cam.x) * cam.k * f.s, f.oy + (v * H - cam.y) * cam.k * f.s];
    function toPicture(clientX, clientY) {
      const r = stage.getBoundingClientRect(), f = fit(), x = ((clientX - r.left) / r.width) * f.w, y = ((clientY - r.top) / r.height) * f.h;
      return [clamp(((x - f.ox) / f.s / cam.k + cam.x) / W, 0, 1), clamp(((y - f.oy) / f.s / cam.k + cam.y) / H, 0, 1)];
    }
    function aim() {      // where the zoom looks: the middle of the zone being edited
      const k = S.held && S.zoom ? 2 : 1, pts = S.draft || S.active, xs = pts.map((p) => p[0] * W), ys = pts.map((p) => p[1] * H);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      goal.k = k; goal.x = clamp(cx - W / (2 * k), 0, W - W / k); goal.y = clamp(cy - H / (2 * k), 0, H - H / k);
      if (calm) Object.assign(cam, goal);
    }

    // ---- the picture
    function options(px) {
      const editing = S.held && S.draft && !S.drawing;
      return { zone: S.active, draft: editing ? S.draft : null, bad: editing && !!zoneProblem(S.draft), drawing: S.drawing, cursor: S.cursor, line: S.line ? DEFAULT_LINE : null, px };
    }
    function shownFrame() {   // while a draft is open, the point answers to the draft
      const f = frameAt(run, S.t);
      if (!(S.held && S.draft && !S.drawing) || !f.box) return f;
      const inside = !zoneProblem(S.draft) && contains(S.draft, f.point);
      return Object.assign({}, f, { inside, phase: inside ? "inside" : "outside", dwell: 0, overlap: !inside && boxTouches(f.box, S.draft) });
    }
    function paint() {
      const f = fit(), d = Math.min(2.5, window.devicePixelRatio || 1), bw = Math.max(2, Math.round(f.w * d)), bh = Math.max(2, Math.round(f.h * d)), k = f.s * cam.k * d;
      if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
      const frame = shownFrame(), moving = Math.abs(cam.k - goal.k) > 1e-3, o = options(Math.max(1, 0.9 / (f.s * cam.k)));
      scaleNow = moving ? f.s * goal.k * d : k; if (moving) o.stillAt = scaleNow;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, bw, bh); ctx.save();
      ctx.beginPath(); ctx.rect(f.ox * d, f.oy * d, W * f.s * d, H * f.s * d); ctx.clip();
      ctx.setTransform(k, 0, 0, k, f.ox * d - cam.x * k, f.oy * d - cam.y * k);
      drawScene(ctx, frame, o); ctx.restore();
      place(f, frame);
    }
    function place(f, frame) {      // what sits over the picture: the label beside the point, the corner handles
      const pt = frame.point || (frame.phase === "lost" && frame.lastSeen ? frame.lastSeen.point : null);
      const at2 = pt ? toStage(pt, f) : null, inView = at2 && at2[0] > 4 && at2[0] < f.w - 4 && at2[1] > 4 && at2[1] < f.h - 2;
      tag.hidden = !inView || !!S.drawing;
      if (inView) {
        text(tag, frame.phase === "lost" ? "Last seen here" : "Point checked by the rule");
        beside(at2, f);
      }
      const pts = S.held && S.draft && !S.drawing ? S.draft : [];
      if (nodes.length !== pts.length) handles();       // a zone just drawn, boxed or cut has its own number of corners
      pts.forEach((p, i) => { const [x, y] = toStage(p, f); nodes[i].style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; });
      if (pts.length) { const c = toStage(middle(pts), f); mover.style.transform = `translate(${c[0].toFixed(1)}px, ${c[1].toFixed(1)}px)`; }
    }
    function beside([x, y], f) {   // the label keeps to one side of the point, inside the picture and clear of the handles
      const w = tag.offsetWidth || 170, h = tag.offsetHeight || 27, pts = S.held && S.draft && !S.drawing ? S.draft.map((p) => toStage(p, f)).concat([toStage(middle(S.draft), f)]) : [];
      const spots = [["right", 24, -h / 2], ["left", -w - 24, -h / 2], ["below", -w / 2, 20], ["above", -w / 2, -h - 22], ["below", 10, 24], ["below", -w - 10, 24]];
      let best = null, cost = Infinity;
      spots.forEach(([side, dx, dy], i) => {
        const l = x + dx, t = y + dy, out = Math.max(0, 4 - l) + Math.max(0, l + w - f.w + 4) + Math.max(0, 2 - t) + Math.max(0, t + h - f.h + 2);
        const hits = pts.filter(([a, b]) => a > l - 14 && a < l + w + 14 && b > t - 14 && b < t + h + 14).length, c = out * 3 + hits * 90 + i;
        if (c < cost) { cost = c; best = [side, l, t]; }
      });
      tag.dataset.side = cost > 80 ? "none" : best[0];
      tag.style.transform = `translate(${best[1].toFixed(1)}px, ${best[2].toFixed(1)}px)`;
    }
    const middle = (pts) => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];

    // ---- the magnifier: the corner under a finger, three times larger, in the opposite corner of the picture
    let lensTimer = 0;
    function magnify(point) {
      if (!point) { loupe.hidden = true; return; }
      const f = fit(), s = toStage(point, f), size = loupe.width, zoom = (f.s * cam.k * 3 * size) / Math.max(1, loupe.clientWidth || 144);
      loupe.hidden = false; loupe.dataset.side = s[0] > f.w / 2 ? "left" : "right";
      lens.setTransform(1, 0, 0, 1, 0, 0); lens.clearRect(0, 0, size, size);
      lens.setTransform(zoom, 0, 0, zoom, size / 2 - point[0] * W * zoom, size / 2 - point[1] * H * zoom);
      drawScene(lens, shownFrame(), Object.assign(options(size / 144 / zoom * 1.1), { stillAt: scaleNow }));
      const pal = yard.paletteFor(lens); lens.setTransform(1, 0, 0, 1, 0, 0); lens.strokeStyle = `rgba(${pal.label},.7)`; lens.lineWidth = 1.5;
      lens.beginPath(); lens.moveTo(size / 2, size * 0.3); lens.lineTo(size / 2, size * 0.7); lens.moveTo(size * 0.3, size / 2); lens.lineTo(size * 0.7, size / 2); lens.stroke();
    }
    const magnifyFor = (point, ms) => { magnify(point); clearTimeout(lensTimer); lensTimer = setTimeout(() => magnify(null), ms); };

    // ---- the corner handles: real buttons, so they work with a finger, a mouse and a keyboard
    const nodes = []; let drag = null;
    const mover = document.createElement("button"); mover.type = "button"; mover.className = "dw-node dw-mover"; mover.setAttribute("aria-label", "Move the whole zone"); mover.innerHTML = '<svg aria-hidden="true"><use href="#i-move"/></svg>';
    function nodeFor(i) {
      const b = document.createElement("button"); b.type = "button"; b.className = "dw-node"; b.innerHTML = "<span></span>"; wire(b, () => nodes.indexOf(b));
      return b;
    }
    function handles() {
      const pts = S.held && S.draft && !S.drawing ? S.draft : null, n = pts ? pts.length : 0;
      while (nodes.length > n) nodes.pop().remove();
      while (nodes.length < n) { const b = nodeFor(nodes.length); nodes.push(b); over.append(b); }
      if (n) { if (!mover.isConnected) over.append(mover); } else mover.remove();
      nodes.forEach((b, i) => b.setAttribute("aria-label", `Corner ${i + 1} of ${n}, ${Math.round(pts[i][0] * 100)} percent across, ${Math.round(pts[i][1] * 100)} percent down`));
    }
    function shift(i, dx, dy, from) {   // i = -1 moves every corner; the zone always stays on the picture
      const base = from || S.draft;
      if (i < 0) {
        const xs = base.map((p) => p[0]), ys = base.map((p) => p[1]);
        const mx = clamp(dx, -Math.min(...xs), 1 - Math.max(...xs)), my = clamp(dy, -Math.min(...ys), 1 - Math.max(...ys));
        S.draft = base.map((p) => [p[0] + mx, p[1] + my]);
      } else S.draft = base.map((p, j) => (j === i ? [clamp(p[0] + dx, 0, 1), clamp(p[1] + dy, 0, 1)] : p.slice()));
    }
    function wire(b, index) {
      const whole = b === mover;
      b.addEventListener("pointerdown", (e) => {
        if (e.button > 0 || !S.draft) return;
        e.preventDefault(); b.focus({ preventScroll: true }); try { b.setPointerCapture(e.pointerId); } catch (err) { /* the pointer is already gone */ }
        drag = { b, id: e.pointerId, i: whole ? -1 : index(), at: toPicture(e.clientX, e.clientY), from: copyOf(S.draft) }; b.dataset.held = "1";
      });
      b.addEventListener("pointermove", (e) => {
        if (!drag || drag.b !== b || e.pointerId !== drag.id) return;
        const now = toPicture(e.clientX, e.clientY); shift(drag.i, now[0] - drag.at[0], now[1] - drag.at[1], drag.from); edited();
        if (drag.i >= 0) magnify(S.draft[drag.i]);
      });
      const drop = () => { if (!drag || drag.b !== b) return; drag = null; delete b.dataset.held; magnify(null); handles(); };
      b.addEventListener("pointerup", drop); b.addEventListener("pointercancel", drop); b.addEventListener("lostpointercapture", drop);
      b.addEventListener("keydown", (e) => {
        const step = e.shiftKey ? 24 : 4, way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], i = whole ? -1 : index();
        if (way) {
          e.preventDefault(); shift(i, (way[0] * step) / W, (way[1] * step) / H); edited(); handles();
          if (i >= 0) magnifyFor(S.draft[i], 1400);
          const p = i < 0 ? middle(S.draft) : S.draft[i], bad = zoneProblem(S.draft);
          tell((i < 0 ? "Zone" : "Corner " + (i + 1)) + " at " + (p[0] * 100).toFixed(1) + "% across, " + (p[1] * 100).toFixed(1) + "% down." + (bad ? " " + bad : ""));
        } else if ((e.key === "Delete" || e.key === "Backspace") && i >= 0) {
          e.preventDefault();
          if (S.draft.length <= 3) { tell("A zone needs at least three corners."); return; }
          S.draft.splice(i, 1); edited(); handles(); nodes[Math.min(i, nodes.length - 1)].focus(); tell("Corner removed. " + S.draft.length + " left.");
        }
      });
    }
    wire(mover, () => -1);

    // ---- drawing a zone, corner by corner
    over.addEventListener("click", (e) => {
      if (!S.drawing || e.target !== over) return;
      const p = toPicture(e.clientX, e.clientY), f = fit(), first = S.drawing[0];
      if (first && S.drawing.length >= 3) { const a = toStage(first, f), b = toStage(p, f); if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 22) { finish(); return; } }
      S.drawing.push(p); magnifyFor(p, 700);
      if (S.drawing.length >= 8) finish(); else { tell(S.drawing.length < 3 ? `${S.drawing.length} placed. Tap at least ${3 - S.drawing.length} more.` : "Tap the first corner again, or press Finish zone."); tools(); paint(); }
    });
    over.addEventListener("pointermove", (e) => { if (S.drawing && e.pointerType === "mouse") { S.cursor = toPicture(e.clientX, e.clientY); magnify(S.cursor); paint(); } });
    over.addEventListener("pointerleave", () => { if (S.drawing) { S.cursor = null; magnify(null); paint(); } });
    function finish() {
      const pts = S.drawing, bad = zoneProblem(pts);
      S.drawing = null; S.cursor = null; magnify(null);
      if (bad) { tell(bad + " The earlier draft is back."); } else { S.draft = pts; tell("Zone drawn with " + pts.length + " corners. Drag a corner to adjust it."); }
      edited(); handles(); tools(); if (nodes[0]) nodes[0].focus({ preventScroll: true });
    }
    function stopDrawing(message) { S.drawing = null; S.cursor = null; magnify(null); if (message) tell(message); handles(); tools(); paint(); }

    // ---- what is active, what is saved, what a draft would do
    const tell = (message) => { say.textContent = message; };
    function edited() { outcomes(); tools(); tellRule(); paint(); }
    function outcomes() {
      const box = $("#dw-preview"), list = $("#dw-outcomes"); box.hidden = !(S.held && S.draft && !S.drawing);
      if (box.hidden) return;
      const bad = zoneProblem(S.draft);
      const rows = bad ? [["", bad, "none"]] : Object.keys(PASSES).map((id) => { const o = evaluate(id, S.draft, null).opened; return [PASSES[id].label, o ? "A case opens at " + secs(o.t) : "No case", o ? "case" : "outside"]; });
      const key = JSON.stringify(rows); if (list.dataset.key === key) return; list.dataset.key = key; list.textContent = "";
      for (const [name, result, icon] of rows) {
        const li = document.createElement("li"), a = document.createElement("span"), b = document.createElement("span");
        a.textContent = name; b.textContent = result; li.dataset.icon = icon;
        if (name) { li.innerHTML = `<svg aria-hidden="true"><use href="#i-${icon === "case" ? "case" : "out"}"/></svg>`; li.append(a, b); } else li.append(b);
        list.append(li);
      }
    }
    function tools() {
      el.dataset.mode = S.held ? (S.drawing ? "drawing" : "held") : "live";
      const drawing = !!S.drawing, ready = drawing && S.drawing.length >= 3;
      text($("#dw-draw"), !drawing ? "Draw a zone" : ready ? "Finish zone" : "Cancel drawing"); $("#dw-draw").dataset.on = drawing ? "1" : "0";
      text($("#dw-box"), drawing ? "Undo corner" : "Add a box"); $("#dw-box").disabled = drawing && !S.drawing.length;
      $("#dw-zoom").dataset.on = S.zoom ? "1" : "0"; text($("#dw-zoom"), S.zoom ? "Show the whole picture" : "Zoom in");
      $("#dw-save").disabled = drawing || !S.draft || !!zoneProblem(S.draft); $("#dw-line").setAttribute("aria-pressed", String(S.line));
      text($("#dw-mode"), S.held ? "Held picture" : "Live demo");
      text($("#dw-active"), corners(S.active) + (S.launch > 1 ? " · since restart " + (S.launch - 1) : ""));
      text($("#dw-saved"), S.saved ? corners(S.saved) + (same(S.saved, S.active) ? " · same as the active zone" : "") : "Nothing saved");
      $("#dw-restart").disabled = !S.saved || S.busy;
      text($("#dw-place-note"), S.held && S.draft && !same(S.draft, S.active) ? "You’re looking at a draft. The active zone is the thin line." : "The active zone, drawn on the floor of the picture.");
    }

    // ---- the chain: place, rule, case, review
    let ruleKey = "", caseKey = "";
    const RULE = { none: "Nobody is in view.", overlap: "The box overlaps the zone. The point is outside it, so nothing counts.", outside: "The point is outside the zone.",
      draft: "In this picture, the point is inside your draft.", inside: "The point is inside. The rule waits for one full second.", case: "The point stayed inside for one second. The rule is met.",
      lostInside: "The track is lost. It was last seen inside the zone, so this can’t be read as leaving.", lost: "The track is lost. It was last seen outside the zone." };
    const caseNote = (o) => (o ? `Track ${o.track} stayed inside Doorway for one second. The case opened at ${secs(o.t)}. No snapshot was saved.` : "Nothing has met the rule in this pass.");
    const countNote = (c) => (c.note ? c.note + ". " : "") + (S.line ? `Threshold line: ${c.inward} inward, ${c.outward} outward. ` : "") + "Different people: unknown.";
    // the list fills in while a pass plays; it keeps the height of its fullest moment, so the page below it stays where the reader left it
    let kept = "";
    function steady() {
      const list = $("#dw-chain"), key = list.clientWidth + (S.line ? "+" : ""); if (!list.clientWidth || key === kept) return; kept = key;
      const g = list.cloneNode(true), tallest = (id, said) => { const n = g.querySelector(id); let best = "", h = -1; for (const t of said) { n.textContent = t; if (n.offsetHeight > h) { h = n.offsetHeight; best = t; } } n.textContent = best; };
      g.setAttribute("aria-hidden", "true"); g.querySelector("#dw-rule").removeAttribute("role"); g.style.cssText = `position: absolute; left: 0; top: 0; visibility: hidden; min-height: 0; width: ${list.offsetWidth}px`; list.after(g);
      tallest("#dw-rule", Object.values(RULE)); tallest("#dw-case-note", [caseNote({ track: 73, t: 5.4 })]); tallest("#dw-count", [countNote({ note: "One return uncertain", inward: 1, outward: 1 })]);
      const more = g.querySelector("#dw-details"); more.hidden = false; more.open = false; list.style.minHeight = g.offsetHeight + "px"; g.remove();
    }
    function tellRule() {
      const f = shownFrame(), t = S.t, opened = run.opened && run.opened.t <= t + 1e-6 ? run.opened : null, drafting = S.held && S.draft && !same(S.draft, S.active);
      const said = RULE[f.phase === "outside" && f.overlap ? "overlap" : f.phase === "inside" && drafting ? "draft" : f.phase === "lost" && f.lastSeen && f.lastSeen.inside ? "lostInside" : f.phase];
      const key = f.phase + said;
      if (key !== ruleKey) { ruleKey = key; el.dataset.phase = f.phase; text($("#dw-rule"), said); $$("#dw-states li").forEach((li) => { li.dataset.on = li.dataset.state === f.phase ? "1" : "0"; }); }
      text($("#dw-dwell"), f.phase === "inside" && !drafting ? f.dwell.toFixed(1) + " of 1.0 s" : "");
      text($("#dw-clock"), "Source time " + secs(Math.min(t, length())));
      const c = tally(run, t), stay = run.presences.filter((p) => p.qualified !== null && p.qualified <= t + 1e-6), latest = stay[stay.length - 1], done = latest && latest.end && latest.end.known <= t + 1e-6 ? latest.end : null;
      const ck = [S.pass, S.launch, !!opened, opened && frameAt(run, t).phase, c.stays, c.note, done && done.why, S.line && c.inward + "/" + c.outward].join("|");
      if (ck !== caseKey) {
        caseKey = ck;
        text($("#dw-case"), opened ? "Opened at " + secs(opened.t) : "No case");
        text($("#dw-case-note"), caseNote(opened));
        $("#dw-details").hidden = !opened; if (!opened) $("#dw-details").open = false; else facts(opened, stay);
        text($("#dw-visit"), c.visit); text($("#dw-count"), countNote(c)); steady();
      }
      const steps = { place: true, rule: f.phase === "inside" || !!opened, case: !!opened, review: !!opened }, chain = $("#dw-chain");
      let lit = 0; $$("#dw-chain > li").forEach((li) => { const on = steps[li.dataset.step]; li.classList.toggle("in", on); if (on) lit += 1; });
      chain.style.setProperty("--fill", String(lit >= 4 ? 1 : (lit - 1) / 4 + (f.phase === "inside" ? 0.1 : 0.04)));
      canvas.setAttribute("aria-label", `A doorway with a marked zone on the floor inside it. ${S.held ? "Held picture" : "Scripted pass"}, ${secs(t)}. ${said}`);
    }
    function facts(opened, stays) {
      const first = stays[0], second = stays[1], now = frameAt(run, S.t).phase;
      const endOf = (p) => (p.end && p.end.known <= S.t + 1e-6 ? (p.end.why === "exit" ? "Confirmed exit at " + secs(p.end.t) : "Track lost at " + secs(p.end.t) + ". Exit not seen.")
        : now === "outside" ? "The point is outside. Not a confirmed exit yet." : now === "lost" ? "Not in view right now." : "Still inside");
      const rows = [["Zone", "Doorway"], ["Opened by", `Track ${opened.track}, inside for one second`], ["First seen inside", secs(opened.first)], ["Opened", secs(opened.t) + ". Later observations don’t replace this."], ["How it ended", endOf(first)]];
      if (second) rows.push(["Second stay", `Track ${second.track}, from ${secs(second.first)}. Added to this case.`]);
      rows.push(["Snapshot", "Not saved"], ["Alert", "Not sent"]);
      const dl = $("#dw-facts"); dl.textContent = "";
      for (const [k, v] of rows) { const d = document.createElement("div"), a = document.createElement("dt"), b = document.createElement("dd"); a.textContent = k; b.textContent = v; d.append(a, b); dl.append(d); }
    }

    // ---- time
    let stops = moments(run);
    function transport() {
      const end = S.t >= length() - 1e-6, icon = play.firstElementChild, label = play.lastElementChild;
      if (calm) { text(label, end ? "Start again" : "Next moment"); icon.className = "ico-play"; play.setAttribute("aria-label", end ? "Start this pass again" : "Show the next moment"); }
      else { icon.className = S.playing ? "ico-pause" : "ico-play"; text(label, S.playing ? "Pause" : end ? "Play again" : "Play"); play.setAttribute("aria-label", S.playing ? "Pause the pass" : end ? "Play this pass again" : "Play the pass"); }
      play.disabled = S.held; range.disabled = S.held;
    }
    function tape() {
      const box = $("#dw-spans"), L = length(); box.textContent = ""; range.max = String(L);
      const bar = (a, b, cls) => { const i = document.createElement("i"); if (cls) i.className = cls; i.style.left = (a / L) * 100 + "%"; i.style.width = Math.max(0.6, ((b - a) / L) * 100) + "%"; box.append(i); };
      let from = null, kind = ""; const group = (p) => (p === "inside" || p === "case" ? "in" : p === "lost" ? "gap" : "");
      for (const f of run.frames) { const g = group(f.phase); if (g !== kind) { if (kind) bar(from, f.t, kind === "gap" ? "stall" : ""); from = f.t; kind = g; } }
      if (kind) bar(from, L, kind === "gap" ? "stall" : "");
      for (const m of stops) if (m.kind !== "start" && m.kind !== "end") { const b = document.createElement("b"); b.style.left = (m.t / L) * 100 + "%"; box.append(b); }
    }
    function go(t) { S.t = clamp(t, 0, length()); if (document.activeElement !== range || S.playing) range.value = String(S.t); range.setAttribute("aria-valuetext", secs(S.t)); tellRule(); paint(); }
    const job = page.job(stage, (dt) => {
      let moving = false;
      if (Math.abs(cam.k - goal.k) > 1e-3 || Math.abs(cam.x - goal.x) > 0.3 || Math.abs(cam.y - goal.y) > 0.3) { const k = 1 - Math.exp(-dt * 11); cam.k += (goal.k - cam.k) * k; cam.x += (goal.x - cam.x) * k; cam.y += (goal.y - cam.y) * k; moving = true; } else Object.assign(cam, goal);
      if (S.playing && !S.held) { S.t = Math.min(length(), S.t + dt); if (S.t >= length()) { S.playing = false; transport(); } go(S.t); moving = moving || S.playing; } else if (moving) paint();
      if (!moving) { paint(); job.run(false); }
    });
    function setPlaying(v) { S.playing = v && !calm; transport(); if (S.playing) job.run(true); }
    function rerun() { run = evaluate(S.pass, S.active, S.line ? DEFAULT_LINE : null); stops = moments(run); caseKey = ""; ruleKey = ""; tape(); }
    function choose(id, autoplay) {
      S.pass = id; S.t = 0; $$("#dw-passes [data-pass]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.pass === id)));
      rerun(); text($("#dw-note"), NOTE[id](run)); go(0); setPlaying(autoplay);
    }

    // ---- the controls
    function hold(v) {
      if (S.held === v) return;
      if (v) {
        if (!frameAt(run, S.t).box && !calm) { const f = run.frames.find((x) => x.phase === "inside") || run.frames.find((x) => x.overlap); if (f) S.t = f.t; }   // hold something worth looking at
        S.resume = S.playing; S.playing = false; S.held = true; S.draft = copyOf(S.draft || S.saved || S.active); S.zoom = (stage.clientWidth || W) < 620;
        tell("Picture held at " + secs(S.t) + ". Drag a corner, or draw a new zone.");
      } else { S.held = false; S.drawing = null; S.cursor = null; S.zoom = false; magnify(null); tell(S.draft && !same(S.draft, S.saved || S.active) ? "Live again. Your draft is kept, but it isn’t saved." : ""); }
      aim(); handles(); outcomes(); tools(); transport(); ruleKey = ""; go(S.t); job.run(true);
      if (!v && S.resume) setPlaying(true);
    }
    $("#dw-hold").addEventListener("click", () => { hold(true); $("#dw-draw").focus({ preventScroll: true }); });
    $("#dw-live").addEventListener("click", () => { hold(false); $("#dw-hold").focus({ preventScroll: true }); });
    $("#dw-draw").addEventListener("click", () => {
      if (!S.drawing) { S.drawing = []; tell("Tap the floor to place the first corner. For a keyboard, use Add a box."); handles(); outcomes(); tools(); paint(); } else if (S.drawing.length >= 3) finish(); else { stopDrawing("Drawing canceled. The earlier draft is back."); outcomes(); }
    });
    $("#dw-box").addEventListener("click", () => {
      if (S.drawing) { S.drawing.pop(); tell(S.drawing.length + " placed."); if (!S.drawing.length) $("#dw-draw").focus({ preventScroll: true }); tools(); paint(); return; }
      S.draft = [[0.375, 0.79], [0.625, 0.79], [0.625, 0.62], [0.375, 0.62]]; edited(); handles(); aim(); job.run(true); mover.focus({ preventScroll: true }); tell("Box added. Use the arrow keys to move it, or select a corner.");
    });
    $("#dw-zoom").addEventListener("click", () => { S.zoom = !S.zoom; aim(); tools(); job.run(true); paint(); });
    $("#dw-save").addEventListener("click", () => { S.saved = copyOf(S.draft); tools(); tell("Saved for next launch. The active zone hasn’t changed. Simulate a restart to use it."); });
    $("#dw-restart").addEventListener("click", () => {
      S.busy = true; S.playing = false; tools(); flash.hidden = false; tell("Restarting the simulation.");
      setTimeout(() => {
        S.busy = false; flash.hidden = true; S.active = S.saved; S.saved = null; S.draft = null; S.launch += 1; S.held = false; S.drawing = null; S.zoom = false;
        aim(); handles(); outcomes(); tell("The saved zone is now active."); choose(S.pass, true); tools(); job.run(true);
        $("#dw-hold").focus({ preventScroll: true });
      }, calm ? 60 : 1100);
    });
    $("#dw-line").addEventListener("click", () => { S.line = !S.line; rerun(); tools(); go(S.t); tell(S.line ? "The line counts confirmed crossings. It never opens a case." : ""); });
    $("#dw-reset").addEventListener("click", () => { Object.assign(S, { active: copyOf(DEFAULT_ZONE), saved: null, draft: null, drawing: null, line: false, zoom: false, launch: 1 }); aim(); handles(); outcomes(); choose("inside", true); tools(); tell("The demo is back to its first state."); });
    el.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !S.held) return;
      e.preventDefault();
      if (drag) { S.draft = drag.from; drag = null; magnify(null); edited(); handles(); } else if (S.drawing) { stopDrawing("Drawing canceled. The earlier draft is back."); outcomes(); $("#dw-draw").focus({ preventScroll: true }); } else { hold(false); $("#dw-hold").focus({ preventScroll: true }); }
    });
    $$("#dw-passes [data-pass]").forEach((b) => b.addEventListener("click", () => { S.begun = true; if (S.held) hold(false); choose(b.dataset.pass, true); }));
    play.addEventListener("click", () => {
      S.begun = true;
      if (calm) { const next = stops.find((m) => m.t > S.t + 1e-3); go(next ? next.t : 0); transport(); return; }
      if (S.playing) { setPlaying(false); return; }
      if (S.t >= length() - 1e-6) { S.t = 0; caseKey = ""; } setPlaying(true);
    });
    page.slide(range);
    range.addEventListener("input", () => { S.begun = true; if (S.playing) setPlaying(false); S.t = Number(range.value); tellRule(); range.setAttribute("aria-valuetext", secs(S.t)); paint(); transport(); });

    page.onTheme(() => paint());
    let late = 0; window.addEventListener("resize", () => { clearTimeout(late); late = setTimeout(() => { steady(); aim(); if (!calm) Object.assign(cam, goal); paint(); }, 80); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { kept = ""; steady(); });
    if (typeof ResizeObserver === "function") new ResizeObserver(() => paint()).observe(stage);
    choose("inside", false); tools();
    if (calm) go((run.frames.find((f) => f.phase === "case") || { t: 0 }).t);
    else page.seen(stage, (v) => { if (v && !S.begun) { S.begun = true; choose("inside", true); } }, { threshold: 0.45 });   // the first pass plays once, when it can be seen
    transport();
    return { state: S, get run() { return run; }, go, paint, toPicture, hold, choose };
  }

  return { engine, view, drawScene, mount };
});
