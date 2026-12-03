/* The method figure, animated: the pipeline in eight steps (~53 s at PACE 4, then it loops), in the pipeline HUD's
   manner. A step lights the parts that act (the others dim); a message travels its arrow as a dot with two fainter dots
   trailing it, in the sender's colour; the Edit panel's confidence grows and its curve is drawn; the Watch panel's
   curves re-edit one after another; and the timeline's playhead runs over the recorded episode (TR3), in sync with the
   steps. The Animation switch turns all of it off: the figure as in the paper, every part shown, nothing moving (the
   default under prefers-reduced-motion).
   The figure is static/figure/method.svg (built by ADLIB-figures/src/site_figure.py); its ids are fig1.py's. */
(function () {
  'use strict';

  var host = document.getElementById('method-fig');
  if (!host) return;
  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var C = { mem: '#64748b', llm: '#7c3aed', dm: '#0f766e', dmHue: '#14b8a6', eng: '#d97706', ok: '#059669', fail: '#dc2626' };
  // a pulse: a dot with two fainter dots trailing it -- [lag behind the head (fraction of the travel), radius, opacity]
  var TRAIL = [[0, 1.9, 1], [0.05, 1.5, 0.55], [0.1, 1.2, 0.3]];
  // the pace: STEPS below are timed in figure seconds (the whole pipeline in ~13 s); PACE stretches all of it -- the
  // steps, the messages on the arrows, the curves being drawn -- so 4 plays the pipeline in ~53 s
  var PACE = 4;
  var PULSE_MS = 720 * PACE;

  // ---- the steps: what lights, what travels, what the caption says, and the episode time the playhead covers ----
  var STEPS = [
    { key: 'perceive', label: 'Perceive', c: C.mem, dur: 1.1, te: [8.7, 12.9],
      on: ['task'], lit: { task: 'mem' },
      pulses: [['flow-task-agent', 0.1, C.mem], ['flow-obs-dm', 0.3, C.mem]],
      text: '<b>Perceive.</b> The robot sees the scene through its head camera: the image I<sub>t</sub> and, from depth, 3-D boxes G<sub>t</sub> of what is in it.' },
    { key: 'decide', label: 'Decide what', c: C.llm, dur: 1.7, te: [12.9, 50.2],
      on: ['agent', 'library'], half: ['task'], lit: { agent: 'llm' },
      pulses: [['flow-lib-agent', 0.15, C.mem], ['flow-action', 1.05, C.llm]],
      text: '<b>The language agent (LA) decides what.</b> It picks a motion <i>m</i> from the library, binds it (<i>b</i>) to something it sees, and adds a one-line hint <i>h</i>.' },
    { key: 'ground', label: 'Ground', c: C.dm, dur: 1.2, te: [50.2, 55.3],
      on: ['dm'], half: ['library'], sub: { 'dm-ground': 'on', 'dm-edit': 'half', 'dm-watch': 'half' }, lit: { 'dm-ground': 'dm' },
      pulses: [['flow-lib-dm', 0.0, C.mem]], fx: 'ground',
      text: '<b>Ground.</b> The DM lists the options for the motion in this scene: from which side, with which grip, how high, at what angle.' },
    { key: 'edit', label: 'Edit', c: C.dm, dur: 1.6, te: [55.3, 56.94],
      on: ['dm'], sub: { 'dm-ground': 'half', 'dm-edit': 'on', 'dm-watch': 'half' }, lit: { 'dm-edit': 'dm' }, fx: 'edit',
      text: '<b>Edit: how.</b> The DM takes the option it is most confident in and moves the motion\'s control points onto the object.' },
    { key: 'execute', label: 'Execute', c: C.eng, dur: 0.9, te: [56.94, 58.8],
      on: ['robot', 'dm'], sub: { 'dm-ground': 'half', 'dm-edit': 'on', 'dm-watch': 'half' }, lit: { robot: 'eng' },
      pulses: [['flow-joint-targets', 0.05, C.dm]],
      text: '<b>Execute.</b> The edited motion goes to the robot\'s own low-level controllers, which play it.' },
    { key: 'watch', label: 'Watch & re-edit', c: C.dm, dur: 3.5, te: [58.8, 68.19],
      on: ['dm', 'robot'], sub: { 'dm-ground': 'half', 'dm-edit': 'half', 'dm-watch': 'on' }, lit: { 'dm-watch': 'dm' },
      pulses: [['flow-state', 0.2, C.eng], ['flow-state', 1.3, C.eng], ['flow-state', 2.4, C.eng]], fx: 'watch',
      text: '<b>Watch: when.</b> The object keeps moving. The DM re-edits the running motion five times on its own, without calling the LA.' },
    { key: 'keep', label: 'Keep', c: C.ok, dur: 1.3, te: [68.19, 76.2],
      on: ['robot', 'library'], half: ['dm'], lit: { 'lib-kept': 'ok', robot: 'eng' },
      pulses: [['flow-kept', 0.1, C.ok]],
      text: '<b>Keep.</b> The object is caught. The success is kept in the library, as a child of the motion it came from.' },
    { key: 'rethink', label: 'On demand', c: C.fail, dur: 2.0, te: [76.2, 76.2],
      on: ['dm', 'agent'], lit: { agent: 'llm' },
      pulses: [['flow-rethink', 0.15, C.fail]],
      text: '<b>On demand.</b> The DM calls the LA back only to ask for a hint, when Ground has no confident option, or to rethink, when Watch finds that no option fits. In this episode it never had to.' }
  ];
  var t0 = 0;
  STEPS.forEach(function (s) { s.t0 = t0; t0 += s.dur; });
  var TOTAL = t0;

  var BLOCKS = ['task', 'agent', 'library', 'dm', 'robot'];
  var SUBS = ['dm-ground', 'dm-edit', 'dm-watch'];
  var FLOWS = ['flow-task-agent', 'flow-obs-dm', 'flow-action', 'flow-joint-targets', 'flow-state', 'flow-lib-agent',
    'flow-lib-dm', 'flow-rethink', 'flow-kept', 'loop-reedit'];
  var REEDITS = [60.48, 62.07, 64.79, 65.69, 67.08];

  var svg, E = {}, NS = 'http://www.w3.org/2000/svg';
  var stepsEl = document.getElementById('method-steps');
  var capNum = document.getElementById('mc-num'), capText = document.getElementById('mc-text');
  var card = document.getElementById('method-card'), playBtn = document.getElementById('method-play');
  var animBtn = document.getElementById('method-anim');
  var state = { t: 0, animated: !REDUCED, playing: !REDUCED, inView: false, step: -1, last: null, fired: {} };

  fetch('static/figure/method.svg').then(function (r) {
    if (!r.ok) throw new Error(r.status);
    return r.text();
  }).then(function (text) {
    host.innerHTML = text;
    svg = host.querySelector('svg');
    init();
  }).catch(function () { /* the <img> stays: the figure without its animation */ });

  function $(id) { return svg.getElementById ? svg.getElementById(id) : svg.querySelector('#' + id); }
  function el(tag, attrs) {
    var n = document.createElementNS(NS, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function ease(x) { x = clamp(x, 0, 1); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function easeOut(x) { x = clamp(x, 0, 1); return 1 - Math.pow(1 - x, 3); }

  // ---- set-up --------------------------------------------------------------------------------------------------------
  function init() {
    BLOCKS.concat(SUBS, FLOWS, ['lib-kept']).forEach(function (id) {
      var n = $(id);
      if (n) { n.classList.add('fx'); E[id] = n; }
    });
    // curves drawn by the animation: a path and the white halo just before it
    E.curves = {};
    ['edit-edited', 'watch-curve-0', 'watch-curve-1', 'watch-curve-now'].forEach(function (id) {
      var p = $(id);
      if (!p) return;
      var halo = p.previousElementSibling && !p.previousElementSibling.id ? p.previousElementSibling : null;
      var len = p.getTotalLength();
      [p, halo].forEach(function (q) {
        if (!q) return;
        q.dataset.len = len;
        q.dataset.op = q.getAttribute('opacity') || '1';
      });
      E.curves[id] = { p: p, halo: halo, len: len };
    });
    E.goalShift = $('edit-goal-shift');
    E.goals = [0, 1, 2].map(function (k) { return $('watch-goal-' + k); });
    E.trail = $('watch-object-path');
    E.bars = ['A', 'B', 'C'].map(function (k) {
      var r = $('edit-bar-' + k);
      return r ? { r: r, w: parseFloat(r.getAttribute('width')) } : null;
    }).filter(Boolean);
    E.optA = $('ground-opt-A');
    setupTimeline();
    E.layer = el('g', { 'class': 'anim-layer' });
    svg.appendChild(E.layer);
    buildSteps();
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { state.inView = e.isIntersecting; });
    }, { threshold: 0.25 });
    io.observe(host);
    playBtn.addEventListener('click', function () { setPlaying(!state.playing); });
    animBtn.addEventListener('click', function () { setAnimated(!state.animated); });
    // ?method_t=6.3: a still at that time, in figure seconds (checks); ?method=paper: the switch off
    var q = new URLSearchParams(location.search), dbg = parseFloat(q.get('method_t'));
    if (isFinite(dbg)) {
      setAnimated(true);
      svg.classList.add('still');
      setPlaying(false);
      state.inView = true;
      seek(0);
      for (var k = 0; k <= dbg * 20; k++) { state.t = k / 20; render(false); }
      requestAnimationFrame(frame);
      return;
    }
    setAnimated(q.get('method') === 'paper' ? false : state.animated);
    requestAnimationFrame(frame);
  }

  // the switch: the animation from its start, or the figure as in the paper
  function setAnimated(on) {
    state.animated = on;
    card.classList.toggle('static', !on);
    animBtn.setAttribute('aria-checked', on ? 'true' : 'false');
    animBtn.title = on ? 'Turn the animation off to see the figure as in the paper' : 'Turn the animation on';
    clearPulses();
    if (on) {
      svg.classList.add('animated');
      Object.keys(E.curves).forEach(function (id) {
        var cv = E.curves[id];
        [cv.p, cv.halo].forEach(function (q) { if (q) q.style.strokeDasharray = cv.len + ' ' + cv.len; });
      });
      seek(0);
      setPlaying(true);
    } else {
      setPlaying(false);
      svg.classList.remove('animated');
      paperView();
    }
  }

  function buildSteps() {
    STEPS.forEach(function (s, i) {
      var li = document.createElement('li');
      var b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = '<span class="n">' + (i + 1) + '</span>' + s.label;
      b.style.setProperty('--c', s.c);
      b.addEventListener('click', function () { seek(s.t0 + 0.001); if (!state.playing) render(true); });
      li.appendChild(b);
      stepsEl.appendChild(li);
      s.btn = b;
    });
  }

  function setPlaying(on) {
    state.playing = on;
    card.classList.toggle('paused', !on);
    playBtn.setAttribute('aria-label', on ? 'Pause the animation' : 'Play the animation');
    state.last = null;
  }

  // ---- the timeline: a playhead over the recorded episode, the bars not yet reached dimmed ----------------------------
  function setupTimeline() {
    var tl = $('timeline');
    if (!tl) return;
    E.anchors = JSON.parse(tl.getAttribute('data-anchors'));
    var ly = JSON.parse(tl.getAttribute('data-lanes-y'));
    var lh = parseFloat(tl.getAttribute('data-lane-h'));
    E.tlItems = [];
    tl.querySelectorAll('[data-t0], [data-t]').forEach(function (n) {
      var a = parseFloat(n.getAttribute('data-t0') || n.getAttribute('data-t'));
      E.tlItems.push({ n: n, t: a });
    });
    [['tl-dm-watch', 56.94], ['tl-dm-watch2', 72.7], ['tl-agent-idle', 50.2]].forEach(function (x) {
      var n = $(x[0]);
      if (n) E.tlItems.push({ n: n, t: x[1] });
    });
    E.reeditMarks = Array.prototype.slice.call(tl.querySelectorAll('.tl-reedit'));
    var y0 = ly[0] - 2.4, y1 = ly[2] + lh + 1.6;
    E.playhead = el('g', { 'class': 'playhead' });
    E.playhead.appendChild(el('line', { x1: 0, x2: 0, y1: y0, y2: y1, stroke: '#15171a', 'stroke-width': 0.6, 'stroke-opacity': 0.8 }));
    E.playhead.appendChild(el('path', { d: 'M-1.6 ' + (y0 - 2.2) + ' L1.6 ' + (y0 - 2.2) + ' L0 ' + y0 + ' Z', fill: '#15171a' }));
    tl.appendChild(E.playhead);
  }

  function xAt(te) {
    var A = E.anchors;
    if (te <= A[0][0]) return A[0][1];
    for (var i = 0; i < A.length - 1; i++) {
      var a = A[i], b = A[i + 1];
      if (te >= a[0] && te <= b[0]) {
        if (b[0] === a[0]) continue;
        return a[1] + (te - a[0]) / (b[0] - a[0]) * (b[1] - a[1]);
      }
    }
    return A[A.length - 1][1];
  }

  // ---- pulses (as the HUD's connectors) -------------------------------------------------------------------------------
  var live = [];
  function pulse(id, color) {
    var g = E[id];
    if (!g || !state.animated) return;
    var path = g.tagName.toLowerCase() === 'path' ? g : g.querySelector('path');
    if (!path) return;
    var len = path.getTotalLength();
    var dots = TRAIL.map(function (tr) {
      var c = el('circle', { r: tr[1], fill: color, 'class': 'pulse-dot', opacity: 0 });
      if (!tr[0]) c.style.filter = 'drop-shadow(0 0 1.6px ' + color + ')';
      return { c: c, lag: tr[0], op: tr[2] };
    });
    dots.slice().reverse().forEach(function (d) { E.layer.appendChild(d.c); });
    g.classList.add('lit-flow');
    live.push({ g: g, path: path, len: len, dots: dots, start: performance.now() });
  }
  function tickPulses(now) {
    for (var i = live.length - 1; i >= 0; i--) {
      var a = live[i], f = (now - a.start) / PULSE_MS;
      var strength = Math.min(1, f * 6, (1 - f) * 6 + 0.3);
      a.dots.forEach(function (d) {
        var fd = f - d.lag;
        if (fd < 0 || fd > 1) { d.c.setAttribute('opacity', 0); return; }
        var p = a.path.getPointAtLength(a.len * ease(fd));
        d.c.setAttribute('cx', p.x.toFixed(2));
        d.c.setAttribute('cy', p.y.toFixed(2));
        d.c.setAttribute('opacity', (strength * d.op).toFixed(3));
      });
      if (f > 1 + TRAIL[TRAIL.length - 1][0]) {
        a.dots.forEach(function (d) { d.c.remove(); });
        live.splice(i, 1);
      }
    }
  }
  function clearPulses() {
    live.forEach(function (a) { a.dots.forEach(function (d) { d.c.remove(); }); });
    live = [];
  }

  // ---- the parts' states for a step ----------------------------------------------------------------------------------
  function applyStep(i) {
    var s = STEPS[i];
    BLOCKS.forEach(function (id) {
      var n = E[id];
      if (!n) return;
      var on = s.on.indexOf(id) >= 0, half = (s.half || []).indexOf(id) >= 0;
      n.classList.toggle('dim', !on && !half);
      n.classList.toggle('half', half);
    });
    SUBS.forEach(function (id) {
      var n = E[id];
      if (!n) return;
      var m = s.sub ? s.sub[id] : 'on';
      n.classList.toggle('half', m === 'half');
      n.classList.toggle('dim', m === 'dim');
    });
    FLOWS.forEach(function (id) { if (E[id]) E[id].classList.add('half'); });
    Object.keys(E).forEach(function (k) {
      var n = E[k];
      if (n && n.classList) ['llm', 'dm', 'eng', 'mem', 'ok', 'fail'].forEach(function (c) { n.classList.remove('lit-' + c); });
    });
    Object.keys(s.lit || {}).forEach(function (id) { if (E[id]) E[id].classList.add('lit-' + s.lit[id]); });
    STEPS.forEach(function (x, k) {
      x.btn.classList.toggle('active', k === i);
      x.btn.classList.toggle('done', k < i);
    });
    capNum.textContent = String(i + 1);
    capNum.style.setProperty('--c', s.c);
    capText.innerHTML = s.text;
    state.fired = {};
  }

  // the figure as in the paper: every class and inline style the animation set is taken off again
  function paperView() {
    Object.keys(E).forEach(function (k) {
      var n = E[k];
      if (n && n.classList) {
        n.classList.remove('dim', 'half', 'lit-flow', 'lit-llm', 'lit-dm', 'lit-eng', 'lit-mem', 'lit-ok', 'lit-fail');
      }
    });
    Object.keys(E.curves).forEach(function (id) {
      var cv = E.curves[id];
      [cv.p, cv.halo].forEach(function (q) {
        if (q) { q.style.strokeDasharray = ''; q.style.strokeDashoffset = ''; q.style.opacity = ''; }
      });
    });
    E.bars.forEach(function (b) { b.r.setAttribute('width', b.w); });
    [E.goalShift, E.optA].concat(E.goals).forEach(function (n) { if (n) n.style.opacity = ''; });
    if (E.trail) E.trail.style.strokeDashoffset = '';
    (E.tlItems || []).forEach(function (it) { it.n.classList.remove('tl-future'); });
    (E.reeditMarks || []).forEach(function (m) { m.classList.remove('pop'); });
  }

  function setDraw(cv, f, fade) {
    if (!cv) return;
    var off = cv.len * (1 - clamp(f, 0, 1));
    [cv.p, cv.halo].forEach(function (q) {
      if (!q) return;
      q.style.strokeDashoffset = off;
      if (fade != null) q.style.opacity = String(parseFloat(q.dataset.op) * fade);
    });
  }

  function setTimelineAt(te) {
    if (!E.playhead) return;
    E.playhead.setAttribute('transform', 'translate(' + xAt(te).toFixed(2) + ' 0)');
    E.tlItems.forEach(function (it) { it.n.classList.toggle('tl-future', it.t > te + 0.01); });
  }

  // ---- per-frame effects within a step -------------------------------------------------------------------------------
  function effects(s, u, dt) {
    var cv = E.curves;
    // the Edit panel: hidden until its step, drawn in it, kept after
    var iEdit = indexOf('edit'), iWatch = indexOf('watch'), iCur = indexOf(s.key);
    var editF = iCur < iEdit ? 0 : iCur > iEdit ? 1 : 1;
    if (iCur === iEdit) {
      var barF = easeOut(u / 0.4);
      E.bars.forEach(function (b, k) { b.r.setAttribute('width', (b.w * clamp(barF - k * 0.08, 0, 1)).toFixed(2)); });
      setDraw(cv['edit-edited'], ease((u - 0.3) / 0.9));
      if (E.goalShift) E.goalShift.style.opacity = clamp((u - 1.05) / 0.3, 0, 1);
    } else {
      E.bars.forEach(function (b) { b.r.setAttribute('width', iCur < iEdit ? 0 : b.w); });
      setDraw(cv['edit-edited'], editF);
      if (E.goalShift) E.goalShift.style.opacity = iCur < iEdit ? 0 : 1;
    }
    // Ground: the chosen option's column flashes
    if (E.optA) E.optA.style.opacity = s.key === 'ground' ? String(0.55 + 0.45 * Math.abs(Math.sin(u * Math.PI * 2.2))) : '';
    // Watch: the curve of the edit, then of each re-edit, each drawn as the playhead passes it; older ones fade
    var te = teAt(s, u);
    var w0 = cv['watch-curve-0'], w1 = cv['watch-curve-1'], wn = cv['watch-curve-now'];
    if (iCur < iWatch) {
      setDraw(w0, iCur >= indexOf('execute') ? 1 : 0, 1); setDraw(w1, 0, 1); setDraw(wn, 0, 1);
      E.goals.forEach(function (g, k) { if (g) g.style.opacity = k === 0 && iCur >= indexOf('execute') ? 1 : 0; });
    } else {
      var f1 = (te - REEDITS[0]) / 0.9, f2 = (te - REEDITS[1]) / 0.9;
      setDraw(w0, 1, f1 > 0 ? 0.55 : 1);
      setDraw(w1, ease(f1), f2 > 0 ? 0.7 : 1);
      setDraw(wn, ease(f2), 1);
      E.goals.forEach(function (g, k) {
        if (g) g.style.opacity = k === 0 ? 1 : k === 1 ? clamp(f1 * 1.5, 0, 1) : clamp(f2 * 1.5, 0, 1);
      });
    }
    if (E.trail) E.trail.style.strokeDashoffset = s.key === 'watch' ? String(-(performance.now() / (160 * PACE)) % 1.4) : '';
    // the re-edits: as the playhead passes one, its diamond on the timeline pops and a pulse runs the re-edit loop
    if (s.key === 'watch') {
      REEDITS.forEach(function (tr, k) {
        if (te >= tr && !state.fired['r' + k]) {
          state.fired['r' + k] = true;
          var m = E.reeditMarks[k];
          if (m) { m.classList.remove('pop'); void m.getBBox(); m.classList.add('pop'); }
          pulse('loop-reedit', C.dmHue);
        }
      });
    }
  }

  function indexOf(key) { for (var i = 0; i < STEPS.length; i++) if (STEPS[i].key === key) return i; return -1; }
  function teAt(s, u) { return s.te[0] + clamp(u / s.dur, 0, 1) * (s.te[1] - s.te[0]); }

  // ---- the clock -----------------------------------------------------------------------------------------------------
  function seek(t) {
    clearPulses();
    state.t = t;
    state.step = -1;
    render(false);
  }

  function render(force) {
    var t = state.t, i = 0;
    while (i < STEPS.length - 1 && t >= STEPS[i + 1].t0) i++;
    var s = STEPS[i], u = t - s.t0;
    if (i !== state.step || force) {
      applyStep(i);
      state.step = i;
    }
    // the step's messages, each once
    (s.pulses || []).forEach(function (p, k) {
      if (u >= p[1] && !state.fired['p' + k]) { state.fired['p' + k] = true; pulse(p[0], p[2]); }
    });
    effects(s, u);
    setTimelineAt(teAt(s, u));
    STEPS.forEach(function (x, k) {
      x.btn.style.setProperty('--p', k < i ? 1 : k > i ? 0 : clamp(u / x.dur, 0, 1));
    });
  }

  function frame(now) {
    if (state.last == null) state.last = now;
    var dt = Math.min(0.1, (now - state.last) / 1000);
    state.last = now;
    if (state.animated && state.playing && state.inView && !document.hidden) {
      state.t += dt / PACE;
      if (state.t >= TOTAL) {          // loop: a breath with everything shown, then from the start
        state.t = 0;
        state.step = -1;
        clearPulses();
      }
      render(false);
    }
    tickPulses(now);
    requestAnimationFrame(frame);
  }
})();
