/* The Edit demo: one recorded reach (TR3 wandering target, seed 9001), replayed at its real speed from
   static/data/edit_demo.json (tools/edit_demo_data.py). The motion's curve as stored (dashed), the DM's edit that moves
   its control points onto the object, and the five re-edits that follow the object while it keeps moving. The hand's
   marker rides the curve at the progress of the recorded hand; the faint rings are the DM's looks (about every 250 ms). */
(function () {
  'use strict';

  var canvas = document.getElementById('edit-canvas');
  if (!canvas) return;
  var box = document.getElementById('edit-demo');
  var ctx = canvas.getContext('2d');
  var clockEl = document.getElementById('ed-clock'), countEl = document.getElementById('ed-count');
  var progEl = document.getElementById('ed-progress'), toggle = document.getElementById('ed-toggle');
  var card = box.parentElement;
  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var COL = {
    ink: '#15171a', muted: '#6a7079', stored: '#8a93a3', teal: '#2dd4bf', tealInk: '#0f766e', tealDeep: '#0d9488',
    red: '#e11d2a', redTop: '#f87171', table: '#efe9dc', tableEdge: '#d9cfba', grid: 'rgba(120, 100, 60, .10)',
    ok: '#059669', amber: '#d97706'
  };
  var MORPH = 0.28;          // s: a re-edit glides from the old curve to the new one
  var LOOK = 0.25;           // s: the DM's look (the paper: about 250 ms per request)
  var LEAD = 0.9;            // s of the stored motion before the edit
  var HOLD = 1.4;            // s at the end before the loop starts again

  var D, T0, T1, view = { w: 0, h: 0, dpr: 1, s: 1, cx: 0, cy: 0 };
  var state = { t: 0, playing: !REDUCED, inView: false, last: null };

  fetch('static/data/edit_demo.json').then(function (r) { return r.json(); }).then(function (d) {
    D = d;
    prepare();
    resize();
    window.addEventListener('resize', resize);
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { state.inView = e.isIntersecting; }); },
      { threshold: 0.2 });
    io.observe(box);
    canvas.addEventListener('click', function () { setPlaying(!state.playing); });
    toggle.addEventListener('click', function () { setPlaying(!state.playing); });
    setPlaying(state.playing);
    if (REDUCED) state.t = D.plans[2].t;          // a still: the moment of the second re-edit
    var dbg = parseFloat(new URLSearchParams(location.search).get('edit_t'));     // a still at that time (checks)
    if (isFinite(dbg)) { state.t = dbg; setPlaying(false); state.inView = true; }
    requestAnimationFrame(frame);
  });

  function setPlaying(on) {
    state.playing = on;
    card.classList.toggle('paused', !on);
    toggle.setAttribute('aria-label', on ? 'Pause the demo' : 'Play the demo');
    state.last = null;
  }

  // ---- data ------------------------------------------------------------------------------------------------------------
  function prepare() {
    T0 = D.plans[0].t - LEAD;
    T1 = D.run_end + HOLD;
    state.t = T0;
    // the hand's progress along the curve in force: the recorded hand projected on that curve, never going back
    var s = 0;
    D.frames.forEach(function (f) {
      var c = planAt(f.t).edited;
      var best = 0, bd = 1e9;
      for (var i = 0; i < c.length; i++) {
        var dd = dist(f.hand, c[i]);
        if (dd < bd) { bd = dd; best = i; }
      }
      s = Math.max(s, best / (c.length - 1));
      f.s = f.t < D.plans[0].t ? 0 : s;
    });
    // the view: centred on the reach, a little from the robot's right and above
    var pts = [];
    D.plans.forEach(function (p) { pts = pts.concat(p.edited, p.ghost); });
    D.frames.forEach(function (f) { pts.push(f.obj); });
    var c = [0, 0, 0];
    pts.forEach(function (p) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; });
    D.center = c.map(function (v) { return v / pts.length; });
    D.pts = pts;
  }

  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
  function lerp(a, b, u) { return a + (b - a) * u; }
  function lerp3(a, b, u) { return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)]; }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function easeOut(x) { x = clamp(x, 0, 1); return 1 - Math.pow(1 - x, 3); }

  function planIndexAt(t) {
    var k = -1;
    for (var i = 0; i < D.plans.length; i++) if (D.plans[i].t <= t) k = i;
    return k;
  }
  function planAt(t) { return D.plans[Math.max(0, planIndexAt(t))]; }

  function frameAt(t) {
    var F = D.frames, i = clamp(Math.floor((t - F[0].t) * D.hz), 0, F.length - 2), a = F[i], b = F[i + 1];
    var u = clamp((t - a.t) / (b.t - a.t), 0, 1);
    return { obj: lerp3(a.obj, b.obj, u), s: lerp(a.s, b.s, u) };
  }

  // the curve and control points in force at t: the stored curve before the edit; each (re-)edit glides in
  function curveAt(t) {
    var k = planIndexAt(t);
    if (k < 0) return { pts: D.plans[0].ghost, cps: null, k: -1, u: 1 };
    var p = D.plans[k], prev = k === 0 ? null : D.plans[k - 1];
    var u = easeOut((t - p.t) / MORPH);
    var from = prev ? prev.edited : p.ghost;
    var pts = p.edited.map(function (q, i) { return lerp3(from[i], q, u); });
    var cps = prev ? p.points.map(function (q, i) { return lerp3(prev.points[i], q, u); }) : p.points;
    return { pts: pts, cps: cps, k: k, u: u, prev: prev ? prev.edited : p.ghost };
  }

  // ---- projection: orthographic, from behind the robot's right shoulder, slowly swaying ---------------------------
  var cam = { az: 0, el: 0 };
  function setCam(t) {
    var phase = (t - T0) / (T1 - T0);
    cam.az = (-142 + 7 * Math.sin(phase * Math.PI * 2)) * Math.PI / 180;
    cam.el = 38 * Math.PI / 180;
    var ca = Math.cos(cam.az), sa = Math.sin(cam.az), ce = Math.cos(cam.el), se = Math.sin(cam.el);
    // camera direction (from the scene to the eye), right and up vectors of the screen
    cam.c = [ce * ca, ce * sa, se];
    cam.r = [-sa, ca, 0];
    cam.u = [-se * ca, -se * sa, ce];
  }
  function P(p) {
    var x = p[0] - D.center[0], y = p[1] - D.center[1], z = p[2] - D.center[2];
    var sx = x * cam.r[0] + y * cam.r[1] + z * cam.r[2];
    var sy = x * cam.u[0] + y * cam.u[1] + z * cam.u[2];
    return [view.cx + sx * view.s, view.cy - sy * view.s];
  }

  function resize() {
    var r = box.getBoundingClientRect();
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    view.w = r.width; view.h = r.height;
    canvas.width = Math.round(r.width * view.dpr);
    canvas.height = Math.round(r.height * view.dpr);
    // fit the reach (curves and object track) in the box, whatever the sway
    setCam(T0);
    var ext = 0;
    D.pts.forEach(function (p) {
      var x = p[0] - D.center[0], y = p[1] - D.center[1], z = p[2] - D.center[2];
      ext = Math.max(ext, Math.abs(x * cam.r[0] + y * cam.r[1]) / (r.width * 0.5),
        Math.abs(x * cam.u[0] + y * cam.u[1] + z * cam.u[2]) / (r.height * 0.5));
    });
    view.s = 0.74 / ext;
    view.cx = r.width * 0.5;
    view.cy = r.height * 0.53;
  }

  // ---- drawing ---------------------------------------------------------------------------------------------------------
  function path(pts, close) {
    ctx.beginPath();
    pts.forEach(function (p, i) { var q = P(p); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); });
    if (close) ctx.closePath();
  }

  function drawTable() {
    var tb = D.table, z = tb.top_z;
    var x0 = tb.center[0] - tb.half_size[0], x1 = Math.min(tb.center[0] + tb.half_size[0], 0.62);
    var y0 = -0.46, y1 = 0.3;
    var corners = [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
    // the top, fading towards the far side (the table goes on)
    var a = P([x0, 0, z]), b = P([x1, 0, z]);
    var g = ctx.createLinearGradient(a[0], a[1], b[0], b[1]);
    g.addColorStop(0, 'rgba(239, 233, 220, 1)');
    g.addColorStop(1, 'rgba(239, 233, 220, 0)');
    path(corners, true);
    ctx.fillStyle = g;
    ctx.fill();
    // a 5 cm grid on it
    ctx.lineWidth = 1;
    ctx.strokeStyle = COL.grid;
    for (var x = Math.ceil(x0 / 0.05) * 0.05; x <= x1 + 1e-6; x += 0.05) { path([[x, y0, z], [x, y1, z]]); ctx.stroke(); }
    for (var y = Math.ceil(y0 / 0.05) * 0.05; y <= y1 + 1e-6; y += 0.05) { path([[x0, y, z], [x1, y, z]]); ctx.stroke(); }
    // its near edge
    ctx.strokeStyle = COL.tableEdge;
    ctx.lineWidth = 1.6;
    path([[x0, y0, z], [x0, y1, z]]);
    ctx.stroke();
  }

  function ellipse(c, r, z, n) {
    var out = [];
    for (var i = 0; i <= n; i++) {
      var a = i / n * Math.PI * 2;
      out.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a), z]);
    }
    return out;
  }

  function drawObject(o, t) {
    var r = D.object.radius, hh = D.object.half_height, zb = o[2] - hh, zt = o[2] + hh;
    // shadow on the table
    ctx.fillStyle = 'rgba(40, 30, 10, .13)';
    path(ellipse([o[0] + 0.012, o[1] - 0.008], r * 1.5, D.table.top_z, 28), true);
    ctx.fill();
    // the side: the outline of the two rims, filled with a shaded red
    var top = ellipse(o, r, zt, 36).map(P), bot = ellipse(o, r, zb, 36).map(P);
    var all = top.concat(bot);
    var hull = convexHull(all);
    var left = P([o[0], o[1], o[2]]);
    var g = ctx.createLinearGradient(left[0] - r * view.s, 0, left[0] + r * view.s, 0);
    g.addColorStop(0, '#f43f4a'); g.addColorStop(0.55, '#d61f2c'); g.addColorStop(1, '#9f1219');
    ctx.beginPath();
    hull.forEach(function (q, i) { if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); });
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.beginPath();
    top.forEach(function (q, i) { if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); });
    ctx.closePath();
    ctx.fillStyle = COL.redTop;
    ctx.fill();
  }

  function convexHull(p) {
    p = p.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    function cross(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    var lo = [], up = [];
    p.forEach(function (q) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); });
    for (var i = p.length - 1; i >= 0; i--) {
      var q = p[i];
      while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
      up.push(q);
    }
    up.pop(); lo.pop();
    return lo.concat(up);
  }

  function drawTrack(t) {
    // where the object has been over the last 2.5 s, on the table
    var F = D.frames, z = D.table.top_z + 0.001, pts = [];
    for (var i = 0; i < F.length; i++) if (F[i].t <= t && F[i].t >= t - 2.5) pts.push([F[i].obj[0], F[i].obj[1], z]);
    if (pts.length < 2) return;
    ctx.save();
    ctx.setLineDash([1.5, 4]);
    ctx.lineCap = 'round';
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(225, 29, 42, .38)';
    path(pts);
    ctx.stroke();
    ctx.restore();
  }

  function stroke(pts, color, width, dash, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (dash) ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    path(pts);
    ctx.stroke();
    ctx.restore();
  }

  function along(pts, s) {
    var n = pts.length - 1, x = clamp(s, 0, 1) * n, i = Math.min(n - 1, Math.floor(x));
    return lerp3(pts[i], pts[i + 1], x - i);
  }

  function label(q, text, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '500 12px "JetBrains Mono", ui-monospace, monospace';
    var w = ctx.measureText(text).width + 14, h = 22, x = q[0] + 14, y = q[1] - 34;
    if (x + w > view.w - 8) x = q[0] - w - 14;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    roundRect(x, y, w, h, 11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillText(text, x + 7, y + 15);
    ctx.restore();
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function diamond(q, s, fill) {
    ctx.beginPath();
    ctx.moveTo(q[0], q[1] - s); ctx.lineTo(q[0] + s, q[1]); ctx.lineTo(q[0], q[1] + s); ctx.lineTo(q[0] - s, q[1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function draw(t) {
    setCam(t);
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.clearRect(0, 0, view.w, view.h);
    var tc = Math.min(t, D.run_end);
    var f = frameAt(tc);
    var cv = curveAt(tc);
    var obj = f.obj;
    drawTable();
    drawTrack(tc);

    // the motion as stored: always there, dashed
    stroke(D.plans[0].ghost, COL.stored, 1.8, [6, 5], 0.9);

    // the DM's looks: a faint ring from the object, about every 250 ms
    if (tc >= D.plans[0].t && tc <= D.close) {
      var ph = ((tc - D.plans[0].t) % LOOK) / LOOK;
      var ring = ellipse([obj[0], obj[1]], 0.03 + 0.05 * ph, obj[2] + D.object.half_height, 36);
      ctx.save();
      ctx.globalAlpha = 0.45 * (1 - ph);
      ctx.strokeStyle = COL.teal;
      ctx.lineWidth = 1.4;
      path(ring, true);
      ctx.stroke();
      ctx.restore();
    }

    drawObject(obj, tc);

    // where the goal was before each re-edit: faint rings, so the goal's following shows
    for (var gi = 0; gi < Math.max(0, cv.k); gi++) {
      var gp = D.plans[gi].edited, gq = P(gp[gp.length - 1]);
      ctx.beginPath();
      ctx.arc(gq[0], gq[1], 3.4, 0, Math.PI * 2);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(15, 118, 110, ' + (0.18 + 0.12 * gi / Math.max(1, cv.k)).toFixed(2) + ')';
      ctx.stroke();
    }

    // the curve before this (re-)edit, fading out while the new one glides in
    if (cv.k >= 0 && cv.u < 1) stroke(cv.prev, COL.teal, 2.2, null, 0.35 * (1 - cv.u));

    if (cv.k >= 0) {
      // the edited curve: the stretch the hand has covered darker, the rest bright
      var s = f.s, pts = cv.pts, n = pts.length - 1, cut = Math.max(1, Math.round(s * n));
      stroke(pts, '#ffffff', 7, null, 0.9);
      stroke(pts.slice(cut - 1), COL.teal, 3.4, null, 1);
      stroke(pts.slice(0, cut + 1), COL.tealInk, 3.4, null, 1);
      // control points
      cv.cps.forEach(function (q, i) {
        var role = D.plans[cv.k].roles[i], big = role === 'goal' || role === 'approach', p = P(q);
        ctx.beginPath();
        ctx.arc(p[0], p[1], big ? 5.2 : 4, 0, Math.PI * 2);
        ctx.fillStyle = big ? '#ffffff' : '#ccfbf1';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = COL.tealInk;
        ctx.stroke();
      });
    }

    // the hand, riding its curve
    if (cv.k >= 0) {
      var h = P(along(cv.pts, f.s)), caught = tc >= D.close;
      ctx.beginPath();
      ctx.arc(h[0], h[1], 7.5, 0, Math.PI * 2);
      ctx.fillStyle = caught ? COL.ok : COL.ink;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    } else {
      var h0 = P(D.plans[0].ghost[0]);
      ctx.beginPath();
      ctx.arc(h0[0], h0[1], 7.5, 0, Math.PI * 2);
      ctx.fillStyle = COL.ink;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }

    // events: the edit, each re-edit (a diamond at the new goal and what moved), the close
    var goal = cv.k >= 0 ? P(cv.pts[cv.pts.length - 1]) : P(D.plans[0].ghost[D.plans[0].ghost.length - 1]);
    var shown = false;
    if (cv.k === 0 && tc - D.plans[0].t < 1.4) {
      label(goal, 'edit · goal onto the object', COL.tealInk, 1 - clamp((tc - D.plans[0].t - 1.0) / 0.4, 0, 1));
      shown = true;
    }
    D.reedits.forEach(function (r) {
      var dt = tc - r.t;
      if (dt >= 0 && dt < 1.25) {
        diamond(goal, 7 * (1 + 0.5 * Math.max(0, 1 - dt / 0.25)), COL.teal);
        if (!shown) label(goal, 're-edit · moved ' + r.moved_cm.toFixed(1) + ' cm', COL.tealInk, 1 - clamp((dt - 0.9) / 0.35, 0, 1));
        shown = true;
      }
    });
    if (cv.k < 0) label(P(D.plans[0].ghost[D.plans[0].ghost.length - 1]), 'the motion as stored', COL.muted, 1);
    if (tc >= D.close) label(goal, 'close · caught', COL.ok, clamp((tc - D.close) / 0.25, 0, 1));

    // the corner readouts
    var nre = D.reedits.filter(function (r) { return r.t <= tc; }).length;
    clockEl.textContent = 't = ' + tc.toFixed(1) + ' s';
    countEl.innerHTML = 're-edits <b>' + nre + '</b> / ' + D.reedits.length + '<br>LLM calls <span class="zero">0</span>';
    progEl.style.width = (100 * (t - T0) / (T1 - T0)).toFixed(1) + '%';
  }

  function frame(now) {
    if (state.last == null) state.last = now;
    var dt = Math.min(0.1, (now - state.last) / 1000);
    state.last = now;
    if (D && state.playing && state.inView && !document.hidden) {
      state.t += dt;
      if (state.t > T1) state.t = T0;
    }
    if (D && (state.inView || state.t === T0 || !state.playing)) draw(state.t);
    requestAnimationFrame(frame);
  }
})();

/* Where the demo sits in the method figure: a small second copy of the figure above the demo, everything veiled but the
   DM's Edit and Watch panels (the two pictures the demo replays), and a zoom from those panels down to the demo. */
(function () {
  'use strict';

  var link = document.getElementById('ed-where'), host = document.getElementById('ed-where-fig');
  var zoom = document.getElementById('ed-zoom'), card = document.getElementById('edit-card');
  var demo = document.getElementById('edit-demo');
  if (!link || !host || !zoom || !card || !demo || !window.fetch) return;
  var NS = 'http://www.w3.org/2000/svg';
  var PANELS = ['dm-edit-panel', 'dm-watch'], PAD = 2.5, BOTTOM = 163;   // figure units; the timeline below is left out
  var hl = null;

  fetch('static/figure/method.svg').then(function (r) {
    if (!r.ok) throw new Error(r.status);
    return r.text();
  }).then(function (text) {
    // the copy's ids get a prefix, so they clash with nothing in the figure above
    host.innerHTML = text.replace(/\bid="/g, 'id="ew-').replace(/url\(#/g, 'url(#ew-').replace(/href="#/g, 'href="#ew-');
    var svg = host.querySelector('svg');
    if (!svg) throw new Error('no svg');
    svg.removeAttribute('width');
    svg.removeAttribute('height');
    svg.setAttribute('focusable', 'false');
    var vb = svg.viewBox.baseVal, box = null;
    PANELS.forEach(function (id) {
      var n = svg.querySelector('#ew-' + id);
      if (!n) return;
      var b = n.getBBox();
      box = box ? { x0: Math.min(box.x0, b.x), y0: Math.min(box.y0, b.y), x1: Math.max(box.x1, b.x + b.width), y1: Math.max(box.y1, b.y + b.height) }
                : { x0: b.x, y0: b.y, x1: b.x + b.width, y1: b.y + b.height };
    });
    if (!box) throw new Error('no panels');
    var h = Math.min(vb.height, BOTTOM - vb.y);
    svg.setAttribute('viewBox', [vb.x, vb.y, vb.width, h].join(' '));
    var x0 = box.x0 - PAD, y0 = box.y0 - PAD, x1 = box.x1 + PAD, y1 = box.y1 + PAD;
    var veil = document.createElementNS(NS, 'path');
    veil.setAttribute('class', 'ew-veil');
    veil.setAttribute('fill-rule', 'evenodd');
    veil.setAttribute('d', 'M' + vb.x + ' ' + vb.y + 'h' + vb.width + 'v' + h + 'h' + (-vb.width) + 'Z' +
      'M' + x0 + ' ' + y0 + 'V' + y1 + 'H' + x1 + 'V' + y0 + 'Z');
    svg.appendChild(veil);
    hl = document.createElementNS(NS, 'rect');
    hl.setAttribute('class', 'ew-hl');
    [['x', x0], ['y', y0], ['width', x1 - x0], ['height', y1 - y0], ['rx', 3]].forEach(function (a) { hl.setAttribute(a[0], a[1]); });
    svg.appendChild(hl);
    draw();
  }).catch(function () { link.hidden = true; zoom.hidden = true; });

  // the zoom: from the lit panels' lower corners to the demo's upper corners
  function draw() {
    if (!hl) return;
    var c = card.getBoundingClientRect(), r = hl.getBoundingClientRect(), d = demo.getBoundingClientRect();
    if (!c.width || !r.width) return;
    var f = function (v) { return Math.round(v * 10) / 10; };
    var ax = f(r.left - c.left), bx = f(r.right - c.left), ay = f(r.bottom - c.top);
    var cx = f(d.left - c.left + 1), dx = f(d.right - c.left - 1), cy = f(d.top - c.top + 1);
    zoom.setAttribute('width', f(c.width));
    zoom.setAttribute('height', f(c.height));
    zoom.setAttribute('viewBox', '0 0 ' + f(c.width) + ' ' + f(c.height));
    zoom.innerHTML = '<path class="ez-fill" d="M' + ax + ' ' + ay + 'L' + cx + ' ' + cy + 'H' + dx + 'L' + bx + ' ' + ay + 'Z"/>' +
      '<path class="ez-line" d="M' + ax + ' ' + ay + 'L' + cx + ' ' + cy + 'M' + bx + ' ' + ay + 'L' + dx + ' ' + cy + '"/>';
  }
  window.addEventListener('resize', draw);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
  if ('ResizeObserver' in window) new ResizeObserver(draw).observe(card);
})();
