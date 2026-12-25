/* Sentinel site: manual positioning, simulated. It shows one thing: a zone is a place on the picture, so when the camera
   moves, the zone no longer covers the floor it was drawn for. No camera is involved and nothing is sent anywhere. */
(function (root) {
  "use strict";
  const yard = root.SentinelCourtyard, W = yard.W, H = yard.H, G = yard.GEOM, STEP = 4, LIMIT = { pan: 12, tilt: 8 };
  const rad = (d) => (d * Math.PI) / 180;

  function mount(el, page) {
    const $ = (s) => el.querySelector(s), say = $("#ptz-say"), toggle = $("#ptz-toggle"), stop = $("#ptz-stop"), check = $("#ptz-aligned"), pads = Array.from(el.querySelectorAll("[data-move]"));
    const S = { mode: "monitoring", pan: 0, tilt: 0, to: null, moved: false };
    const pic = page.picture($("#ptz-canvas"), (ctx, p) => {
      const a = rad(S.pan), b = rad(S.tilt), pal = yard.paletteFor(ctx), px = Math.max(1, 0.9 / p.css);
      const view = yard.makeView("positioning", [0, G.CAM_H, 0], [10 * Math.sin(a), G.CAM_H - 10 * Math.tan(b), 10 * Math.cos(a)], G.F, W / 2, G.Y0, { right: true });
      view.live = true;                                        // drawn afresh each time: the view itself is what moves
      yard.render(ctx, yard.sample(2), { view, zone: false });
      const z = G.ZONE_RECT;
      yard.pens.floor(ctx, view, [[z.x1, z.z1], [z.x2, z.z1], [z.x2, z.z2], [z.x1, z.z2]]);      // the floor the zone was drawn for
      ctx.setLineDash([2 * px, 5 * px]); ctx.lineWidth = 1.4 * px; ctx.strokeStyle = `rgba(${pal.label},.75)`; ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); yard.ZONE.polygon.forEach(([u, v], i) => (i ? ctx.lineTo(u * W, v * H) : ctx.moveTo(u * W, v * H))); ctx.closePath();   // the zone, where the picture keeps it
      ctx.fillStyle = `rgba(${pal.accent},.16)`; ctx.fill(); ctx.lineWidth = 2 * px; ctx.strokeStyle = `rgba(${pal.accent},1)`; ctx.stroke();
    });
    const off = () => Math.abs(S.pan) > 0.4 || Math.abs(S.tilt) > 0.4;
    function show(words) {
      const free = S.mode === "positioning", moving = !!S.to;
      el.dataset.state = moving ? "moving" : S.mode; el.dataset.off = off() ? "1" : "0";
      pads.forEach((b) => { b.disabled = !free || moving; }); stop.disabled = !moving;
      check.disabled = !free || moving || !S.moved; toggle.textContent = free ? "Start monitoring" : "Stop monitoring"; toggle.disabled = moving || (free && S.moved && !check.checked);
      if (words) say.textContent = words;
      pic.paint();
    }
    function arrive() {
      const back = document.activeElement === stop ? S.back : null;
      S.to = null; job.run(false);
      show(off() ? "The view moved, but the zone stayed at the same place on the picture. It now covers different floor." : "The zone and its floor line up again. Confirm it before you start monitoring.");
      if (back) back.focus({ preventScroll: true });
    }
    const job = page.job(el, (dt) => {
      if (!S.to) { job.run(false); return; }
      const d = [S.to.pan - S.pan, S.to.tilt - S.tilt], left = Math.hypot(...d), step = Math.min(left, dt * 4.5);
      if (left < 0.02) { S.pan = S.to.pan; S.tilt = S.to.tilt; arrive(); return; }
      S.pan += (d[0] / left) * step; S.tilt += (d[1] / left) * step; pic.paint();
    });
    toggle.addEventListener("click", () => {
      if (S.mode === "monitoring") { S.mode = "positioning"; S.moved = false; check.checked = false; show("Monitoring has stopped. Nothing is recorded while you position the camera. Move it one small step at a time."); }
      else { S.mode = "monitoring"; S.moved = false; check.checked = false; show("Monitoring is running again, with the zone where it belongs."); }
    });
    pads.forEach((b) => b.addEventListener("click", () => {
      const [axis, way] = { left: ["pan", -1], right: ["pan", 1], up: ["tilt", -1], down: ["tilt", 1] }[b.dataset.move], next = Math.round((S[axis] + way * STEP) * 10) / 10;
      if (Math.abs(next) > LIMIT[axis]) { show("That’s as far as this example moves."); return; }
      S.to = Object.assign({ pan: S.pan, tilt: S.tilt }, { [axis]: Math.abs(next) < 0.5 ? 0 : next }); S.moved = true; check.checked = false; show("Moving one step. Stop movement ends it early.");
      if (page.calm) { Object.assign(S, S.to); arrive(); b.focus({ preventScroll: true }); } else { job.run(true); stop.focus({ preventScroll: true }); S.back = b; }
    }));
    stop.addEventListener("click", () => { if (!S.to) return; S.to = null; job.run(false); show("Stopped. Check where the zone sits now."); if (S.back) S.back.focus({ preventScroll: true }); });
    check.addEventListener("change", () => {
      if (check.checked && off()) { check.checked = false; show("Not yet. The zone still covers the wrong floor. Move the view back until the two outlines meet."); return; }
      show(check.checked ? "Alignment confirmed. You can start monitoring." : "Confirm the alignment before you start monitoring.");
    });
    show();
    return { state: S };
  }
  root.SentinelPositioning = { mount };
})(window);
