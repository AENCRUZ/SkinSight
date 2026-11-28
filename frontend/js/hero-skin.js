/* ==========================================================================
   SKINSIGHT — Hero particle skin (index.html, ai-assistant-intro.html)

   Draws a slowly turning cross-section of skin in natural tissue colours
   (tan surface, rose dermis, yellow fat, red/blue vessels, dark hair),
   overlaid with particles. data-hero-skin="blue" switches to brand blues.
   Layers:
   surface texture, epidermis, dermis (collagen, vessels, glands, follicles
   and hair shafts) and the fat cells of the hypodermis. One back corner of
   the block gently dissolves into drifting particles. The pointer pushes
   nearby particles aside.

   Purely decorative: no data, no network, aria-hidden. Honors
   prefers-reduced-motion (a single still frame) and pauses off-screen.
   ========================================================================== */
(function () {
  "use strict";

  var reduceMq = window.matchMedia("(prefers-reduced-motion: reduce)");
  var reduce = reduceMq.matches;

  var canvas = document.querySelector("[data-hero-skin]");
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d");

  /* ---------- colour themes: data-hero-skin="natural" (default) | "blue" ---------- */
  var THEMES = {
    natural: {
      stops: [
        [0, [214, 160, 128]],    // surface
        [0.16, [200, 140, 112]], // epidermis
        [0.32, [160, 96, 78]],   // basal layer (pigmented)
        [0.46, [206, 118, 122]], // dermis
        [0.66, [186, 92, 100]],  // deep dermis
        [0.76, [214, 170, 84]],  // fat
        [1, [186, 138, 58]]
      ],
      special: ["rgb(196, 46, 56)", "rgb(84, 92, 170)", "rgb(70, 44, 32)"], // artery, vein, hair
      top: ["rgba(246, 214, 192, 0.96)", "rgba(232, 186, 156, 0.97)"],
      epi: function (d) { return [[0, "rgba(242, 206, 182, " + (0.96 - d) + ")"], [0.2, "rgba(226, 172, 146, " + (0.96 - d) + ")"]]; },
      derm: function (d) { return [[0.1, "rgba(242, 184, 182, " + (0.82 + d) + ")"], [0.6, "rgba(226, 150, 152, " + (0.82 + d) + ")"]]; },
      hypo: function (d) { return [[0.5, "rgba(244, 214, 150, " + (0.86 + d) + ")"], [1, "rgba(226, 184, 112, " + (0.9 + d) + ")"]]; },
      side: 0.04,
      fat: "rgba(255, 238, 186, 0.92)",
      shadow: [120, 74, 52, 0.2],
      rim: "rgba(255, 244, 236, 0.9)"
    },
    blue: {
      stops: [[0, [70, 196, 228]], [0.28, [0, 160, 210]], [0.62, [0, 119, 182]], [1, [24, 34, 140]]],
      special: ["rgb(20, 176, 218)", "rgb(0, 104, 176)", "rgb(24, 34, 140)"],
      top: ["rgba(214, 244, 250, 0.9)", "rgba(164, 228, 243, 0.92)"],
      epi: function (d) { return [[0, "rgba(176, 234, 246, " + (0.92 - d) + ")"], [0.2, "rgba(110, 206, 234, " + (0.9 - d) + ")"]]; },
      derm: function (d) { return [[0.1, "rgba(60, 178, 224, " + (0.34 + d) + ")"], [0.6, "rgba(0, 132, 196, " + (0.26 + d) + ")"]]; },
      hypo: function (d) { return [[0.5, "rgba(0, 132, 196, " + (0.2 + d) + ")"], [1, "rgba(0, 96, 168, " + (0.3 + d) + ")"]]; },
      side: 0.06,
      fat: "rgba(214, 244, 250, 0.62)",
      shadow: [0, 119, 182, 0.18],
      rim: "rgba(255, 255, 255, 0.9)"
    }
  };
  var TH = THEMES[canvas.getAttribute("data-hero-skin")] || THEMES.natural;

  /* ---------- deterministic random ---------- */
  var seed = 7;
  function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  function rr(a, b) { return a + (b - a) * rnd(); }
  function gauss() { return (rnd() + rnd() + rnd() - 1.5) / 1.5; }

  /* ---------- geometry (model units) ---------- */
  var W = 0.86, DZ = 0.58;          // half width (x), half depth (z)
  var Y_TOP = 0.5, Y_EPI = 0.36, Y_DERM = -0.36, Y_BOT = -0.82;

  function surf(x, z) { return Y_TOP + 0.016 * Math.sin(x * 9 + z * 4) + 0.01 * Math.sin(z * 13 - x * 5); }
  function epiBottom(u) { return Y_EPI + 0.028 * Math.sin(u * 23) + 0.01 * Math.sin(u * 7); }

  var FOLLICLES = [
    { x: -0.5, z: 0.12, depth: -0.36, lean: 0.14 },
    { x: 0.12, z: -0.28, depth: -0.48, lean: 0.10 },
    { x: 0.58, z: 0.3, depth: -0.3, lean: 0.16 },
    { x: -0.08, z: 0.4, depth: -0.42, lean: 0.12 },
    { x: 0.42, z: -0.42, depth: -0.34, lean: 0.12 }
  ];

  var FATS = [];   // fat-cell outlines on the cut faces (filled lobules)
  var BANDS = [];  // filled tissue bands on the cut faces + the top surface

  /* Particle arrays (struct of arrays for speed) */
  var P = { x: [], y: [], z: [], c: [], s: [], a: [], loose: [] };
  function add(x, y, z, c, size, alpha) {
    P.x.push(x); P.y.push(y); P.z.push(z);
    P.c.push(c); P.s.push(size || 1); P.a.push(alpha == null ? 1 : alpha);
    P.loose.push(0);
  }
  // colour index from height: 0 (surface) .. 1 (deep)
  function depthC(y) { return Math.max(0, Math.min(1, (Y_TOP - y) / (Y_TOP - Y_BOT))); }

  function nearPore(x, z) {
    for (var i = 0; i < FOLLICLES.length; i++) {
      var f = FOLLICLES[i], dx = x - f.x, dz = z - f.z;
      if (dx * dx + dz * dz < 0.0016) return true;
    }
    return false;
  }

  function build() {
    var i, j, x, y, z, u;

    // 1. Skin surface (top face)
    for (i = 0; i < 4200; i++) {
      x = rr(-W, W); z = rr(-DZ, DZ);
      if (nearPore(x, z)) continue;
      // fine furrows: denser along a diamond micro-relief
      var g = Math.abs(Math.sin((x + z) * 16)) * Math.abs(Math.sin((x - z) * 13));
      if (g > 0.55 && rnd() < 0.5) continue;
      add(x, surf(x, z), z, rr(0.04, 0.2), rr(0.8, 1.2), 0.75);
    }
    // pore rims
    FOLLICLES.forEach(function (f) {
      for (j = 0; j < 22; j++) {
        var a = (j / 22) * Math.PI * 2;
        add(f.x + Math.cos(a) * 0.045, surf(f.x, f.z) - 0.005, f.z + Math.sin(a) * 0.045, 0.3, 1.1, 1);
      }
    });

    // skin lines: the criss-cross creases of the skin surface
    [[1, 1], [1, -1]].forEach(function (d, di) {
      for (var c0 = -2; c0 <= 2; c0 += di ? 0.11 : 0.085) {
        for (j = 0; j < 140; j++) {
          var tt = -1.6 + 3.2 * j / 140;
          x = c0 * 0.7 + d[0] * tt * 0.7; z = d[1] * tt * 0.7 - c0 * 0.3;
          if (x < -W || x > W || z < -DZ || z > DZ || nearPore(x, z)) continue;
          add(x, surf(x, z) + 0.002, z, 0.5, 1.15, 0.95);
        }
      }
    });

    // 2. Cross-section faces: front (z = +DZ) and right (x = +W)
    function face(N, pick) {
      for (var k = 0; k < N; k++) { var p = pick(); if (p) add(p[0], p[1], p[2], p[3], p[4], p[5]); }
    }
    function onFace(which, u, yy) {
      return which === 0 ? [u, yy, DZ] : [W, yy, -u * (DZ / W)];
    }
    for (var fc = 0; fc < 2; fc++) {
      var span = fc === 0 ? W : W; // u in [-W, W]; right face is remapped to depth
      // filled bands (drawn under the particles)
      (function (fc) {
        var top = [], ep = [], dm = [], bt = [], NS = 48;
        for (var q = 0; q <= NS; q++) {
          var uq = -span + 2 * span * q / NS;
          top.push(onFace(fc, uq, surf(fc === 0 ? uq : W, fc === 0 ? DZ : -uq * DZ / W)));
          ep.push(onFace(fc, uq, epiBottom(uq)));
          dm.push(onFace(fc, uq, Y_DERM + 0.012 * Math.sin(uq * 6)));
          bt.push(onFace(fc, uq, Y_BOT));
        }
        BANDS.push({ pts: top.concat(ep.slice().reverse()), layer: "epi", fc: fc });
        BANDS.push({ pts: ep.concat(dm.slice().reverse()), layer: "derm", fc: fc });
        BANDS.push({ pts: dm.concat(bt.slice().reverse()), layer: "hypo", fc: fc });
      })(fc);
      // epidermis: stacked cells (cobblestone), flatter toward the surface
      for (u = -span + 0.02; u < span; u += 0.034) {
        var eb = epiBottom(u), tp = surf(fc === 0 ? u : W, fc === 0 ? DZ : -u * DZ / W), row = 0;
        for (var yc = eb + 0.016; yc < tp - 0.012; yc += 0.03, row++) {
          var uc = u + (row % 2 ? 0.017 : 0) + gauss() * 0.003, flat = 0.55 + 0.45 * (1 - (yc - eb) / (tp - eb));
          var rc = 0.0145, nn = 11;
          for (j = 0; j < nn; j++) {
            var ang = j / nn * Math.PI * 2;
            var pc = onFace(fc, uc + Math.cos(ang) * rc, yc + Math.sin(ang) * rc * flat);
            add(pc[0], pc[1], pc[2], 0.12 + row * 0.05, 0.8, 0.8);
          }
          var pk = onFace(fc, uc, yc);
          add(pk[0], pk[1], pk[2], 0.5, 1.25, 0.9); // nucleus
        }
      }
      // epidermis: fine fill
      face(1300, function () {
        var uu = rr(-span, span), top = surf(fc === 0 ? uu : W, fc === 0 ? DZ : -uu * DZ / W);
        var yy = rr(epiBottom(uu), top);
        var p = onFace(fc, uu, yy);
        return [p[0], p[1], p[2], 0.08 + depthC(yy) * 1.2 + rr(0, 0.08), rr(0.75, 1.1), 0.95];
      });
      // basal layer: a crisp undulating line
      for (j = 0; j < 900; j++) {
        u = rr(-span, span);
        var p2 = onFace(fc, u, epiBottom(u) + gauss() * 0.004);
        add(p2[0], p2[1], p2[2], 0.34, 1.3, 1);
      }
      // dermis: sparse matrix
      face(2400, function () {
        var uu = rr(-span, span), yy = rr(Y_DERM, epiBottom(uu) - 0.01);
        var p = onFace(fc, uu, yy);
        return [p[0], p[1], p[2], depthC(yy), rr(0.6, 0.95), 0.55];
      });
      // collagen bundles: wavy fibres
      for (var k = 0; k < 9; k++) {
        var yk = rr(Y_DERM + 0.06, Y_EPI - 0.1), ph = rr(0, 6), amp = rr(0.01, 0.025), fr = rr(9, 16);
        var u0 = rr(-span, 0), u1 = u0 + rr(0.6, 1.4);
        for (j = 0; j < 160; j++) {
          u = u0 + (u1 - u0) * (j / 160);
          if (u > span) break;
          var p3 = onFace(fc, u, yk + Math.sin(u * fr + ph) * amp + gauss() * 0.006);
          add(p3[0], p3[1], p3[2], depthC(yk) + 0.05, 1.05, 0.9);
        }
      }
      // dermis / hypodermis boundary
      for (j = 0; j < 260; j++) {
        u = rr(-span, span);
        var p4 = onFace(fc, u, Y_DERM + 0.012 * Math.sin(u * 6) + gauss() * 0.006);
        add(p4[0], p4[1], p4[2], 0.7, 1.15, 0.9);
      }
      // hypodermis: packed fat cells (circles)
      var cells = [];
      for (var t = 0; t < 1400 && cells.length < 40; t++) {
        var cu = rr(-span + 0.06, span - 0.06), cy = rr(Y_BOT + 0.07, Y_DERM - 0.07), cr = rr(0.045, 0.085), ok = true;
        for (j = 0; j < cells.length; j++) {
          var dx = cells[j][0] - cu, dy = cells[j][1] - cy;
          if (Math.sqrt(dx * dx + dy * dy) < cells[j][2] + cr + 0.006) { ok = false; break; }
        }
        if (ok) cells.push([cu, cy, cr]);
      }
      cells.forEach(function (cl) {
        var poly = [];
        for (var q2 = 0; q2 < 18; q2++) {
          var a2 = q2 / 18 * Math.PI * 2;
          poly.push(onFace(fc, cl[0] + Math.cos(a2) * cl[2], cl[1] + Math.sin(a2) * cl[2] * 0.92));
        }
        FATS.push(poly);
        var n = Math.round(cl[2] * 380);
        for (j = 0; j < n; j++) {
          var a = (j / n) * Math.PI * 2;
          var p5 = onFace(fc, cl[0] + Math.cos(a) * cl[2], cl[1] + Math.sin(a) * cl[2] * 0.92);
          add(p5[0], p5[1], p5[2], depthC(cl[1]), 1.05, 0.9);
        }
        // a few particles inside each cell (nucleus speck)
        var pn = onFace(fc, cl[0] + cl[2] * 0.5, cl[1] - cl[2] * 0.3);
        add(pn[0], pn[1], pn[2], 1, 1.6, 1);
      });
    }

    // top surface polygon (perimeter follows the surface relief)
    var tp2 = [], M = 40;
    for (j = 0; j < M; j++) { x = -W + 2 * W * j / M; tp2.push([x, surf(x, DZ), DZ]); }
    for (j = 0; j < M; j++) { z = DZ - 2 * DZ * j / M; tp2.push([W, surf(W, z), z]); }
    for (j = 0; j < M; j++) { x = W - 2 * W * j / M; tp2.push([x, surf(x, -DZ), -DZ]); }
    for (j = 0; j < M; j++) { z = -DZ + 2 * DZ * j / M; tp2.push([-W, surf(-W, z), z]); }
    BANDS.unshift({ pts: tp2, layer: "top", fc: 2 });

    // 3. Block edges
    function line(ax, ay, az, bx, by, bz, n, c, sz) {
      for (var q = 0; q <= n; q++) {
        var tt = q / n;
        add(ax + (bx - ax) * tt, ay + (by - ay) * tt, az + (bz - az) * tt, c, sz, 1);
      }
    }
    line(W, Y_TOP, DZ, W, Y_BOT, DZ, 140, 0.5, 1.2);
    line(-W, Y_TOP, DZ, -W, Y_BOT, DZ, 140, 0.55, 1.0);
    line(W, Y_TOP, -DZ, W, Y_BOT, -DZ, 140, 0.55, 1.0);
    line(-W, Y_BOT, DZ, W, Y_BOT, DZ, 200, 0.9, 1.1);
    line(W, Y_BOT, DZ, W, Y_BOT, -DZ, 120, 0.9, 1.1);
    for (j = 0; j < 220; j++) { u = -W + 2 * W * j / 220; add(u, surf(u, DZ), DZ, 0.1, 1.2, 1); }
    for (j = 0; j < 140; j++) { z = -DZ + 2 * DZ * j / 140; add(W, surf(W, z), z, 0.1, 1.2, 1); }

    // 4. Follicles, bulbs, hair shafts, sebaceous glands
    FOLLICLES.forEach(function (f, fi) {
      var top = surf(f.x, f.z), len = top - f.depth;
      function axis(tt) { // tt: 0 at bulb, 1 at surface
        return [f.x + (1 - tt) * f.lean, f.depth + tt * len, f.z + (1 - tt) * f.lean * 0.4];
      }
      // sheath
      for (j = 0; j < 520; j++) {
        var tt = rnd(), a = rnd() * Math.PI * 2, r = 0.036 - tt * 0.006, ax = axis(tt);
        add(ax[0] + Math.cos(a) * r, ax[1], ax[2] + Math.sin(a) * r, depthC(ax[1]) * 0.85 + 0.1, 0.9, 0.75);
      }
      // bulb
      var b = axis(0);
      for (j = 0; j < 160; j++) {
        var th = rnd() * Math.PI * 2, ph = Math.acos(rr(-1, 1)), rb = 0.06;
        add(b[0] + Math.sin(ph) * Math.cos(th) * rb, b[1] + Math.cos(ph) * rb * 0.85, b[2] + Math.sin(ph) * Math.sin(th) * rb, 4, 1.2, 0.9);
      }
      // shaft: inside the follicle, then out of the skin with a soft curve
      var out = rr(0.32, 0.5), bend = rr(-0.12, 0.12);
      for (j = 0; j < 260; j++) {
        var s = j / 260, hx, hy, hz;
        if (s < 0.55) { var ax2 = axis(s / 0.55); hx = ax2[0]; hy = ax2[1]; hz = ax2[2]; }
        else {
          var o = (s - 0.55) / 0.45;
          hx = f.x - o * f.lean * 0.9 + bend * o * o; hy = top + o * out; hz = f.z + bend * 0.5 * o * o;
        }
        add(hx + gauss() * 0.004, hy, hz + gauss() * 0.004, 4, 1.35, 1);
      }
      // sebaceous gland: grape-like cluster beside the upper follicle
      var sg = axis(0.62), side = fi % 2 ? 1 : -1;
      for (var lobe = 0; lobe < 3; lobe++) {
        var cx = sg[0] + side * (0.06 + lobe * 0.012), cy = sg[1] - lobe * 0.035, cz = sg[2] + (lobe - 1) * 0.03, rl = 0.028;
        for (j = 0; j < 55; j++) {
          var th2 = rnd() * Math.PI * 2, ph2 = Math.acos(rr(-1, 1));
          add(cx + Math.sin(ph2) * Math.cos(th2) * rl, cy + Math.cos(ph2) * rl, cz + Math.sin(ph2) * Math.sin(th2) * rl, 0.8, 1.1, 0.95);
        }
      }
    });

    // 5. Sweat glands: coiled tangle in the deep dermis + spiral duct to the surface
    [[-0.28, -0.12], [0.3, 0.12], [0.66, -0.2]].forEach(function (g) {
      var gy = Y_DERM + 0.06;
      for (j = 0; j < 320; j++) {
        var a = j / 320 * Math.PI * 2 * 3;
        var rx = 0.05 * Math.cos(a) + 0.02 * Math.cos(a * 2.3);
        var ry = 0.03 * Math.sin(a * 1.7);
        var rz = 0.05 * Math.sin(a) + 0.02 * Math.sin(a * 2.9);
        add(g[0] + rx, gy + ry, g[1] + rz, 0.6, 1.1, 0.95);
      }
      var top2 = surf(g[0], g[1]);
      for (j = 0; j < 220; j++) {
        var s2 = j / 220, yy2 = gy + 0.03 + s2 * (top2 - gy - 0.03);
        var ta = s2 * Math.PI * 2 * (s2 > 0.8 ? 6 : 2);
        add(g[0] + Math.cos(ta) * 0.012, yy2, g[1] + Math.sin(ta) * 0.012, 0.25 + 0.3 * (1 - s2), 1, 0.9);
      }
    });

    // 6. Blood vessels: two tubes across the dermis with capillary loops
    [[-0.02, 0.0, 0.05], [-0.24, -0.2, -0.05]].forEach(function (v, vi) {
      for (j = 0; j < 900; j++) {
        var xx = rr(-W, W), a = rnd() * Math.PI * 2, r = 0.022;
        var cyv = v[0] + 0.04 * Math.sin(xx * 3 + vi), czv = v[1] + 0.18 * Math.sin(xx * 2.2 + vi * 2);
        add(xx, cyv + Math.cos(a) * r, czv + Math.sin(a) * r, vi ? 3 : 2, 0.95, 0.85);
      }
      if (vi === 0) {
        for (var lp = 0; lp < 7; lp++) {
          var lx = -0.85 + lp * 0.27, lz = 0.18 * Math.sin(lx * 2.2);
          for (j = 0; j < 70; j++) {
            var s3 = j / 70, la = s3 * Math.PI;
            add(lx + Math.cos(la) * 0.02, -0.02 + 0.04 * Math.sin(lx * 3) + Math.sin(la) * epiBottom(lx), lz, 2, 0.85, 0.75);
          }
        }
      }
    });

    // 7. The dissolving corner: particles near the back-left stream away
    var n0 = P.x.length;
    for (i = 0; i < n0; i++) {
      var k2 = Math.max(0, (-P.x[i] - 0.35) / 0.65) * 0.75 + Math.max(0, (-P.z[i] - 0.1) / 0.52) * 0.45;
      if (k2 > 0 && rnd() < Math.min(0.75, k2 * 0.8)) P.loose[i] = 0.25 + rnd() * 0.75;
    }
    // 8. Ambient dust around the sample
    for (i = 0; i < 520; i++) {
      var dx2 = gauss() * 1.6 - 0.5, dy2 = gauss() * 1.2 + 0.1, dz2 = gauss() * 1.1;
      add(dx2, dy2, dz2, rnd(), rr(0.6, 1.1), rr(0.25, 0.6));
      P.loose[P.x.length - 1] = -1; // marker: dust
    }
  }
  build();
  var N = P.x.length;

  /* ---------- palette ---------- */
  var STOPS = TH.stops, SPECIAL = TH.special;
  var BUCKETS = 28, COLORS = [];
  for (var b = 0; b < BUCKETS; b++) {
    var t = b / (BUCKETS - 1), s0 = STOPS[0], s1 = STOPS[STOPS.length - 1];
    for (var q = 0; q < STOPS.length - 1; q++) if (t >= STOPS[q][0] && t <= STOPS[q + 1][0]) { s0 = STOPS[q]; s1 = STOPS[q + 1]; break; }
    var k = (t - s0[0]) / (s1[0] - s0[0] || 1);
    COLORS.push("rgb(" + [0, 1, 2].map(function (ch) { return Math.round(s0[1][ch] + (s1[1][ch] - s0[1][ch]) * k); }).join(",") + ")");
  }

  // sort by colour bucket so fillStyle changes only BUCKETS times per frame
  var order = [];
  for (var i0 = 0; i0 < N; i0++) order.push(i0);
  var bucketOf = new Uint8Array(N);
  SPECIAL.forEach(function (col) { COLORS.push(col); });
  for (i0 = 0; i0 < N; i0++) bucketOf[i0] = P.c[i0] >= 2 ? BUCKETS + Math.round(P.c[i0]) - 2
    : Math.min(BUCKETS - 1, Math.round(Math.max(0, Math.min(1, P.c[i0])) * (BUCKETS - 1)));
  order.sort(function (a, c) { return bucketOf[a] - bucketOf[c]; });

  var X = new Float32Array(P.x), Y = new Float32Array(P.y), Z = new Float32Array(P.z);
  var S = new Float32Array(P.s), A = new Float32Array(P.a), L = new Float32Array(P.loose);
  // entrance: start inside a small seed, then fly out to place
  var SX = new Float32Array(N), SY = new Float32Array(N), SZ = new Float32Array(N), DEL = new Float32Array(N);
  var PH = new Float32Array(N), DIRX = new Float32Array(N), DIRY = new Float32Array(N), DIRZ = new Float32Array(N);
  var OX = new Float32Array(N), OY = new Float32Array(N);
  for (var n = 0; n < N; n++) {
    var th = rnd() * Math.PI * 2, ph = Math.acos(rr(-1, 1)), rs = 0.05 * Math.cbrt(rnd());
    SX[n] = Math.sin(ph) * Math.cos(th) * rs; SY[n] = Math.cos(ph) * rs; SZ[n] = Math.sin(ph) * Math.sin(th) * rs;
    DEL[n] = 0.2 + (Y_TOP - Y[n]) * 0.12 + rnd() * 0.75;
    PH[n] = rnd();
    DIRX[n] = -0.55 - rnd() * 0.6; DIRY[n] = rr(-0.25, 0.55); DIRZ[n] = rr(-0.6, 0.2);
  }

  /* ---------- canvas sizing ---------- */
  var cw = 0, ch = 0, dpr = 1;
  function resize() {
    var r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cw = r.width; ch = r.height;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    if (reduce || !running) draw(performance.now());
  }

  /* ---------- pointer ---------- */
  var mx = -9999, my = -9999, tiltX = 0, tiltY = 0, tTiltX = 0, tTiltY = 0;
  var section = canvas.closest(".home-hero") || document.body;
  section.addEventListener("pointermove", function (e) {
    var r = canvas.getBoundingClientRect();
    mx = e.clientX - r.left; my = e.clientY - r.top;
    tTiltY = ((e.clientX / window.innerWidth) - 0.5) * 0.35;
    tTiltX = ((e.clientY / window.innerHeight) - 0.5) * 0.18;
  });
  section.addEventListener("pointerleave", function () { mx = my = -9999; tTiltX = tTiltY = 0; });

  /* ---------- render ---------- */
  var t0 = performance.now(), last = t0;
  function ease(x) { return x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3); }

  function draw(now) {
    var t = (now - t0) / 1000;
    if (reduce) t = 99;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    tiltX += (tTiltX - tiltX) * Math.min(1, dt * 3);
    tiltY += (tTiltY - tiltY) * Math.min(1, dt * 3);

    var narrow = cw < 640;
    var yaw = -0.6 + (reduce ? 0 : 0.34 * Math.sin(t * 0.22)) + tiltY;
    var pitch = 0.4 + (reduce ? 0 : 0.05 * Math.sin(t * 0.31)) + tiltX;
    var cy_ = Math.cos(yaw), sy_ = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    var scale = Math.min(cw * (narrow ? 0.36 : 0.3), ch * 0.37);
    var ox = cw * (narrow ? 0.52 : 0.5), oy = ch * 0.5 + (reduce ? 0 : Math.sin(t * 0.6) * 6);
    var F = 3.4, R = 90, R2 = R * R;
    var grow = reduce ? 1 : ease((t - 0.1) / 1.2); // whole-shape fade/scale in

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    function proj(px, py, pz) {
      var x1 = px * cy_ + pz * sy_, z1 = -px * sy_ + pz * cy_;
      var y2 = py * cp - z1 * sp, z2 = py * sp + z1 * cp, pr = F / (F + z2);
      return [ox + x1 * pr * scale, oy - y2 * pr * scale];
    }
    function path(pts) {
      ctx.beginPath();
      for (var q = 0; q < pts.length; q++) {
        var pp = proj(pts[q][0], pts[q][1], pts[q][2]);
        if (q) ctx.lineTo(pp[0], pp[1]); else ctx.moveTo(pp[0], pp[1]);
      }
      ctx.closePath();
    }

    // Solid tissue: filled once the particles have settled
    var fillA = reduce ? 1 : ease((t - 1.1) / 1.2);
    if (fillA > 0) {
      // soft shadow under the sample
      var sh = proj(0, Y_BOT - 0.08, 0);
      var shg = ctx.createRadialGradient(sh[0], sh[1], 0, sh[0], sh[1], scale * 1.15);
      var sc = TH.shadow.slice(0, 3).join(", ");
      shg.addColorStop(0, "rgba(" + sc + ", " + TH.shadow[3] * fillA + ")");
      shg.addColorStop(1, "rgba(" + sc + ", 0)");
      ctx.save();
      ctx.translate(sh[0], sh[1]); ctx.scale(1, 0.26); ctx.translate(-sh[0], -sh[1]);
      ctx.fillStyle = shg; ctx.fillRect(sh[0] - scale * 1.2, sh[1] - scale * 1.2, scale * 2.4, scale * 2.4);
      ctx.restore();

      ctx.globalAlpha = fillA;
      for (var bi = 0; bi < BANDS.length; bi++) {
        var bd = BANDS[bi];
        path(bd.pts);
        if (bd.layer === "top") {
          var g0 = proj(-W, Y_TOP, -DZ), g1 = proj(W, Y_TOP, DZ);
          var tg = ctx.createLinearGradient(g0[0], g0[1], g1[0], g1[1]);
          tg.addColorStop(0, TH.top[0]); tg.addColorStop(1, TH.top[1]);
          ctx.fillStyle = tg;
        } else {
          var e0 = proj(0, Y_TOP, 0), e1 = proj(0, Y_BOT, 0);
          var lg = ctx.createLinearGradient(e0[0], e0[1], e1[0], e1[1]);
          TH[bd.layer](bd.fc === 1 ? TH.side : 0).forEach(function (st) { lg.addColorStop(st[0], st[1]); });
          ctx.fillStyle = lg;
        }
        ctx.fill();
      }
      // fat lobules
      ctx.fillStyle = TH.fat;
      for (var fi = 0; fi < FATS.length; fi++) { path(FATS[fi]); ctx.fill(); }
      // glossy rim where the surface meets the cut faces
      ctx.globalAlpha = fillA;
      ctx.strokeStyle = TH.rim; ctx.lineWidth = 1.6; ctx.lineJoin = "round";
      ctx.beginPath();
      for (var ri = 0; ri <= 80; ri++) {
        var rx, rz;
        if (ri <= 40) { rx = -W + 2 * W * ri / 40; rz = DZ; } else { rx = W; rz = DZ - 2 * DZ * (ri - 40) / 40; }
        var rp = proj(rx, surf(rx, rz) + 0.004, rz);
        if (ri) ctx.lineTo(rp[0], rp[1]); else ctx.moveTo(rp[0], rp[1]);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;

      // dissolve the back-left corner of the solid fill
      var dc = proj(-W, 0.05, -DZ * 0.6);
      var rg = ctx.createRadialGradient(dc[0], dc[1], 0, dc[0], dc[1], scale * 1.05);
      rg.addColorStop(0, "rgba(0,0,0,1)"); rg.addColorStop(0.45, "rgba(0,0,0,0.85)"); rg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = rg; ctx.fillRect(0, 0, cw, ch);
      ctx.globalCompositeOperation = "source-over";
    }

    var curB = -1;
    for (var oi = 0; oi < N; oi++) {
      var i = order[oi];
      var e = reduce ? 1 : ease((t - DEL[i]) / 1.5);
      var x = X[i], y = Y[i], z = Z[i], alpha = A[i];

      var lo = L[i];
      if (lo > 0 && !reduce) {           // streaming away from the dissolving corner
        var cyc = (t * 0.07 * (0.6 + lo) + PH[i]) % 1;
        var d = cyc * cyc * 0.9 * lo;
        x += DIRX[i] * d; y += DIRY[i] * d + Math.sin(t + PH[i] * 6) * 0.01 * cyc; z += DIRZ[i] * d;
        alpha *= 1 - cyc * 0.85;
      } else if (lo > 0) {
        x += DIRX[i] * 0.25 * lo; y += DIRY[i] * 0.25 * lo; z += DIRZ[i] * 0.25 * lo; alpha *= 0.6;
      } else if (lo < 0 && !reduce) {    // ambient dust drifts slowly
        x += Math.sin(t * 0.15 + PH[i] * 9) * 0.04; y += Math.cos(t * 0.12 + PH[i] * 7) * 0.04;
      }
      if (e < 1) { x = SX[i] + (x - SX[i]) * e; y = SY[i] + (y - SY[i]) * e; z = SZ[i] + (z - SZ[i]) * e; alpha *= 0.3 + 0.7 * e; }

      // rotate (yaw about Y, then pitch about X)
      var x1 = x * cy_ + z * sy_, z1 = -x * sy_ + z * cy_;
      var y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
      var pr = F / (F + z2);
      var sx = ox + x1 * pr * scale, sy = oy - y2 * pr * scale;

      // pointer push
      if (!reduce) {
        var dx = sx - mx, dy = sy - my, dd = dx * dx + dy * dy, tx = 0, ty = 0;
        if (dd < R2 && dd > 0.01) {
          var dl = Math.sqrt(dd), f = (1 - dl / R); f = f * f * 22;
          tx = dx / dl * f; ty = dy / dl * f;
        }
        OX[i] += (tx - OX[i]) * 0.12; OY[i] += (ty - OY[i]) * 0.12;
        sx += OX[i]; sy += OY[i];
      }

      var depthA = 0.55 + 0.45 * Math.max(0, Math.min(1, (1.2 - z2) / 2.2));
      var a2 = alpha * depthA * grow;
      if (a2 < 0.02) continue;
      if (bucketOf[i] !== curB) { curB = bucketOf[i]; ctx.fillStyle = COLORS[curB]; }
      ctx.globalAlpha = a2;
      var size = S[i] * pr * (narrow ? 1.2 : 1.55);
      ctx.fillRect(sx - size / 2, sy - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }

  var running = false, visible = true, raf = 0;
  function loop(now) {
    if (!running) return;
    draw(now);
    raf = requestAnimationFrame(loop);
  }
  function start() {
    if (running || reduce || !visible || document.hidden) return;
    running = true; last = performance.now(); raf = requestAnimationFrame(loop);
  }
  function stop() { running = false; cancelAnimationFrame(raf); }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) start(); else stop();
    }).observe(canvas);
  }
  document.addEventListener("visibilitychange", function () { if (document.hidden) stop(); else start(); });
  if (reduceMq.addEventListener) reduceMq.addEventListener("change", function (ev) {
    reduce = ev.matches; if (reduce) { stop(); draw(performance.now()); } else start();
  });
  window.addEventListener("resize", resize);
  resize();
  start();
})();
