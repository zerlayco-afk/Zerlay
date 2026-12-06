/*
 * Galaxy canvas for the demo tour (public/demo/index.html). Loaded only when the Galaxy screen opens.
 * One 2D canvas, no WebGL. Asleep = cold, colourless, dusty but clearly visible; awake = warm star with a corona,
 * planets with their own palettes, atmosphere, night lights and probes. The wake-up runs as a flash at the
 * beacon and a heat wave from the star that recolours each world as it passes.
 *
 * Static mode (reduced motion, or a device too slow to animate smoothly): one full frame, redrawn on resize,
 * rotation, returning to the tab and page restore. The page shows a picture instead if nothing could be drawn.
 */
(function () {
  "use strict";
  const WAKE_MS = 2200;
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mixc = (a, b, k) => { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(",")})`; };
  const rgba = (h, a) => `rgba(${hex(h).join(",")},${a})`;
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const ease = (v) => v * v * (3 - 2 * v);
  const seeded = (n) => { let s = n; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
  // Palettes from the app's catalog (planet-mirel, planet-orin, beacon-dawn); "dead" is the same world drained of colour.
  const WORLDS = [
    { orbit: 0.58, speed: 0.22, phase: 2.0, r: 0.12, kind: "rock", live: ["#4a9fd0", "#79c95f", "#e6f3c4"], atm: "#9fd6ff", dead: ["#7a7e86", "#686b72", "#a3a7ae"], seed: 7 },
    { orbit: 0.92, speed: 0.13, phase: 4.3, r: 0.15, kind: "gas", live: ["#e7a35f", "#f2789a", "#ffc58f"], atm: "#ffc9a0", dead: ["#7d7975", "#6b6764", "#a09b95"], seed: 11, ring: true },
  ];
  let wakeAt = 0; // performance.now() when the wake-up started; 0 = none running
  let active = null; // the mounted canvas controller

  function mount(cv, opts) {
    const awake = () => (opts.awake() ? 1 : 0);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ctx = cv.getContext("2d");
    if (!ctx) throw new Error("no 2d context");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rnd = seeded(42);
    const stars = Array.from({ length: 150 }, () => [rnd(), rnd(), rnd() * 1.1 + .3, rnd() * 6, rnd()]);
    const dust = Array.from({ length: 70 }, () => [rnd(), rnd(), rnd() * 1.4 + .4, rnd() * 6, rnd() * .6 + .2]);
    const t0 = performance.now();
    let still = reduce; // static mode: draw on demand only
    let frames = 0, slow = 0, last = 0, queued = false, alive = true, tStill = 0;
    const wakeP = (now) => (wakeAt ? clamp01((now - wakeAt) / (reduce ? 900 : WAKE_MS)) : awake());

    function sphere(x, y, r, w, k, lx, ly, t) {
      const pal = w.live.map((c, i) => mixc(w.dead[i], c, k));
      // Lit side faces the star: offset the highlight toward it.
      const g = ctx.createRadialGradient(x + lx * r * .45, y + ly * r * .45, r * .1, x, y, r);
      g.addColorStop(0, mixc(w.dead[2], w.live[2], k)); g.addColorStop(.55, pal[0]); g.addColorStop(1, mixc("#3a393d", w.live[0], k * .35));
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
      const pr = seeded(w.seed);
      if (w.kind === "gas") {
        for (let i = 0; i < 7; i++) { const yy = y - r + (i + pr() * .5) * (2 * r / 7); ctx.fillStyle = i % 2 ? rgba(w.live[1], .45 * k + .07) : rgba(w.live[2], .3 * k + .05); ctx.fillRect(x - r, yy, r * 2, r * (.12 + pr() * .14)); }
      } else {
        for (let i = 0; i < 6; i++) { const a = pr() * 7, d = pr() * r * .7, cr = r * (.18 + pr() * .22); ctx.fillStyle = k > 0 ? rgba(w.live[1], .85 * k + .05) : "rgba(140,140,146,.3)"; ctx.beginPath(); ctx.ellipse(x + Math.cos(a + t * .05) * d, y + Math.sin(a) * d * .8, cr, cr * .7, a, 0, 7); ctx.fill(); }
      }
      // Night side: dark overlay away from the star (lighter while asleep so the shape still reads on a dim phone screen).
      const n = ctx.createLinearGradient(x + lx * r, y + ly * r, x - lx * r, y - ly * r);
      n.addColorStop(.35, "rgba(4,4,10,0)"); n.addColorStop(.62, `rgba(4,4,10,${.55 + .05 * (1 - k)})`); n.addColorStop(1, `rgba(2,2,6,${.8 - .05 * (1 - k)})`);
      ctx.fillStyle = n; ctx.fillRect(x - r, y - r, r * 2, r * 2);
      // City lights on the night side once awake.
      if (k > .05) { const lr = seeded(w.seed + 3); for (let i = 0; i < 14; i++) { const a = Math.atan2(-ly, -lx) + (lr() - .5) * 1.9, d = r * (.25 + lr() * .62); ctx.fillStyle = `rgba(255,214,150,${(.55 + .4 * lr()) * k})`; ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, Math.max(.7, r * .028), 0, 7); ctx.fill(); } }
      ctx.restore();
      // Atmosphere glow when awake; asleep a thin cold rim (no air, but the outline stays readable).
      if (k > 0) { const a = ctx.createRadialGradient(x, y, r * .96, x, y, r * 1.22); a.addColorStop(0, rgba(w.atm, .38 * k)); a.addColorStop(1, rgba(w.atm, 0)); ctx.fillStyle = a; ctx.beginPath(); ctx.arc(x, y, r * 1.22, 0, 7); ctx.fill(); }
      const rim = 1 - k;
      if (rim > 0) {
        ctx.lineWidth = Math.max(1.2, r * .035);
        ctx.strokeStyle = `rgba(196,206,224,${.5 * rim})`; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
        // brighter crescent on the side facing the star
        const ang = Math.atan2(ly, lx); ctx.strokeStyle = `rgba(226,232,244,${.55 * rim})`; ctx.lineWidth = Math.max(1.6, r * .06);
        ctx.beginPath(); ctx.arc(x, y, r - ctx.lineWidth / 2, ang - 1.1, ang + 1.1); ctx.stroke();
      }
    }

    function frame(now) {
      const w = cv.clientWidth, h = cv.clientHeight;
      if (!w || !h) return false;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Time stands still with reduced motion; in static mode it freezes where it was.
      const t = reduce ? 0 : still && !wakeAt ? tStill : (tStill = (now - t0) / 1000), p = wakeP(now);
      const cx = w / 2, cy = h / 2, R = Math.min(w * .5, h * 1.05) * .9, sy = .42;
      const maxD = Math.hypot(w, h) * .6;
      const waveR = p * maxD * 1.15; // heat wave radius from the star
      const kAt = (d) => (wakeAt || awake() ? (reduce ? ease(p) : ease(clamp01((waveR - d) / (maxD * .25)))) : 0);
      const kStar = reduce ? ease(p) : ease(clamp01(p * 1.6));
      // Space: near-black with a faint cold haze asleep, a warm nebula awake.
      ctx.fillStyle = "#07060c"; ctx.fillRect(0, 0, w, h);
      { const nb = ctx.createRadialGradient(cx * .8, cy * .7, 0, cx, cy, maxD); nb.addColorStop(0, kStar > 0 ? `rgba(238,143,74,${.16 * kStar})` : "rgba(120,140,190,.10)"); nb.addColorStop(1, "rgba(120,140,190,0)"); ctx.fillStyle = nb; ctx.fillRect(0, 0, w, h); }
      for (const [x, y, r, ph, b] of stars) { ctx.globalAlpha = Math.min(1, (.45 + .15 * kStar) + .2 * Math.sin(t * 1.2 + ph) + (b > .9 ? .3 : 0)); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x * w, y * h, b > .9 ? r + .5 : r, 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1;
      // Orbits
      ctx.lineWidth = 1; ctx.strokeStyle = `rgba(${kStar > .5 ? "255,215,168" : "180,190,210"},${.16 + .02 * kStar})`;
      for (const k of [.36, .58, .92]) { ctx.beginPath(); ctx.ellipse(cx, cy, R * k, R * k * sy, 0, 0, 7); ctx.stroke(); }
      // Star: small, cold and dim asleep (but visible); larger, warm, with a slowly turning corona awake.
      const rS = R * (.07 + .035 * kStar);
      const haloR = rS * (3.2 + 2.2 * kStar);
      const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, haloR);
      halo.addColorStop(0, kStar > 0 ? `rgba(255,${190 + 40 * kStar | 0},140,${.4 + .35 * kStar})` : "rgba(170,186,214,.36)"); halo.addColorStop(1, "rgba(160,170,200,0)");
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, haloR, 0, 7); ctx.fill();
      if (kStar > 0) { ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * .05); for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); const len = rS * (2 + (i % 3) * .55 + .25 * Math.sin(t + i)); const gr = ctx.createLinearGradient(0, 0, len, 0); gr.addColorStop(0, `rgba(255,214,160,${.32 * kStar})`); gr.addColorStop(1, "rgba(255,214,160,0)"); ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(0, -rS * .22); ctx.lineTo(len, 0); ctx.lineTo(0, rS * .22); ctx.fill(); } ctx.restore(); }
      const core = ctx.createRadialGradient(cx - rS * .3, cy - rS * .3, 0, cx, cy, rS);
      core.addColorStop(0, mixc("#e4e9f2", "#fffaf0", kStar)); core.addColorStop(1, mixc("#97a1b5", "#ffb45e", kStar));
      ctx.fillStyle = core; ctx.beginPath(); ctx.arc(cx, cy, rS, 0, 7); ctx.fill();
      // Worlds (draw back-to-front by y)
      const items = WORLDS.map((wd) => { const a = wd.phase + t * wd.speed; return { wd, x: cx + Math.cos(a) * R * wd.orbit, y: cy + Math.sin(a) * R * wd.orbit * sy }; }).sort((A, B) => A.y - B.y);
      for (const { wd, x, y } of items) {
        const r = R * wd.r, d = Math.hypot(x - cx, y - cy), k = kAt(d);
        const len = Math.max(1, d), lx = (cx - x) / len, ly = (cy - y) / len;
        if (wd.ring) { ctx.strokeStyle = k > 0 ? rgba(wd.live[2], .25 + .35 * k) : "rgba(176,180,190,.34)"; ctx.lineWidth = r * .16; ctx.beginPath(); ctx.ellipse(x, y, r * 1.85, r * .5, -.25, Math.PI, 2 * Math.PI); ctx.stroke(); }
        sphere(x, y, r, wd, k, lx, ly, t);
        if (wd.ring) { ctx.strokeStyle = k > 0 ? rgba(wd.live[2], .3 + .4 * k) : "rgba(176,180,190,.4)"; ctx.lineWidth = r * .16; ctx.beginPath(); ctx.ellipse(x, y, r * 1.85, r * .5, -.25, 0, Math.PI); ctx.stroke(); }
        // Asleep: a few tumbling rocks; awake: a probe on its own little orbit.
        if (k < 1) { const dr = seeded(wd.seed + 9); ctx.fillStyle = `rgba(170,168,165,${.6 * (1 - k)})`; for (let i = 0; i < 6; i++) { const a = dr() * 7 + t * .2, dd = r * (1.45 + dr() * .7); ctx.beginPath(); ctx.arc(x + Math.cos(a) * dd, y + Math.sin(a) * dd * .55, .9 + dr() * 1.4, 0, 7); ctx.fill(); } }
        if (k > 0) { const a = t * 1.1 + wd.seed, px = x + Math.cos(a) * r * 1.6, py = y + Math.sin(a) * r * .6; ctx.fillStyle = `rgba(255,236,200,${k})`; ctx.beginPath(); ctx.arc(px, py, Math.max(1.4, r * .07), 0, 7); ctx.fill(); ctx.strokeStyle = `rgba(255,236,200,${.25 * k})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y, r * 1.6, r * .6, 0, a - .9, a); ctx.stroke(); }
      }
      // Dawn Beacon on the inner orbit
      const ba = .6 + t * .32, bx = cx + Math.cos(ba) * R * .36, by = cy + Math.sin(ba) * R * .36 * sy, kb = wakeAt ? (reduce ? ease(p) : ease(clamp01(p * 3))) : awake();
      if (kb > 0) { const bg = ctx.createRadialGradient(bx, by, 0, bx, by, 30); bg.addColorStop(0, `rgba(255,224,178,${.85 * kb})`); bg.addColorStop(1, "rgba(238,143,74,0)"); ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(bx, by, 30, 0, 7); ctx.fill(); }
      ctx.fillStyle = mixc("#8a8a90", "#fff1d8", kb); ctx.strokeStyle = `rgba(210,216,228,${.6 * (1 - kb)})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(bx, by - 10); ctx.lineTo(bx + 5.5, by); ctx.lineTo(bx, by + 10); ctx.lineTo(bx - 5.5, by); ctx.closePath(); ctx.fill(); if (kb < 1) ctx.stroke();
      // Dust: grey haze while asleep, a few warm sparks awake.
      for (const [x, y, r, ph, sp] of dust) { const xx = ((x + t * .004 * sp) % 1) * w, yy = y * h; const a = (1 - kStar) * (.26 + .12 * Math.sin(t + ph)) + kStar * .12 * (Math.sin(t * 2 + ph) > .7 ? 1 : 0); if (a <= .01) continue; ctx.fillStyle = kStar > .5 ? `rgba(255,214,160,${a})` : `rgba(180,180,186,${a})`; ctx.beginPath(); ctx.arc(xx, yy, r, 0, 7); ctx.fill(); }
      // Wake-up effects: flash at the beacon, heat-wave ring from the star, particles. None with reduced motion.
      if (wakeAt && !reduce && p < 1) {
        const fl = clamp01(1 - p / .25); if (fl > 0) { const f = ctx.createRadialGradient(bx, by, 0, bx, by, 60 + 160 * (1 - fl)); f.addColorStop(0, `rgba(255,250,235,${.95 * fl})`); f.addColorStop(1, "rgba(255,230,190,0)"); ctx.fillStyle = f; ctx.fillRect(0, 0, w, h); }
        const wa = clamp01(1 - p); ctx.strokeStyle = `rgba(255,190,120,${.55 * wa})`; ctx.lineWidth = 2 + 10 * wa; ctx.beginPath(); ctx.ellipse(cx, cy, waveR, waveR * sy * 1.2, 0, 0, 7); ctx.stroke();
        for (let i = 0; i < 46; i++) { const ang = i * 2.39996, sp = 30 + (i % 7) * 16, d = 6 + p * sp * 3; ctx.fillStyle = i % 3 ? `rgba(255,214,160,${1 - p})` : `rgba(255,248,232,${1 - p})`; ctx.beginPath(); ctx.arc(bx + Math.cos(ang) * d, by + Math.sin(ang) * d * .8, 2.4 * (1 - p) + .4, 0, 7); ctx.fill(); }
      }
      if (wakeAt && p >= 1) wakeAt = 0;
      cv.dataset.drawn = "1";
      return true;
    }

    function tick(now) {
      queued = false;
      if (!alive) return;
      if (!document.contains(cv)) { stop(); return; }
      try { frame(now); } catch (e) { stop(); opts.onFail(e); return; }
      // A device that can't keep ~20 fps switches to static mode (one frame on demand); the wake-up still plays.
      if (!still && last) { frames++; if (now - last > 50) slow++; if (frames === 40 && slow > 24) still = true; }
      last = now;
      if ((!still || wakeAt) && !document.hidden) request();
    }
    function request() { if (!queued) { queued = true; requestAnimationFrame(tick); } }
    const redraw = () => request();
    const onVis = () => { if (!document.hidden) { last = 0; request(); } };
    let ro = null;
    if ("ResizeObserver" in window) { ro = new ResizeObserver(redraw); ro.observe(cv); }
    addEventListener("resize", redraw); addEventListener("orientationchange", redraw); addEventListener("pageshow", redraw);
    document.addEventListener("visibilitychange", onVis);
    function stop() {
      alive = false; if (ro) ro.disconnect();
      removeEventListener("resize", redraw); removeEventListener("orientationchange", redraw); removeEventListener("pageshow", redraw);
      document.removeEventListener("visibilitychange", onVis);
      if (active && active.cv === cv) active = null;
    }
    request();
    return { cv, request, stop };
  }

  window.ZerlayGalaxy = {
    mount(cv, opts) { if (active) active.stop(); active = mount(cv, opts); return active; },
    wake() { wakeAt = performance.now(); if (active) active.request(); },
  };
})();
