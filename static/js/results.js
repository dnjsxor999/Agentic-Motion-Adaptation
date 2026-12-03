/* Results: three findings of the paper, each a takeaway, a chart, then a short explanation. The charts are drawn here as SVG from
   static/data/results.json, which tools/results_data.py reads off the paper's own sources (Table I, Table IV, the target-speed
   figure).
   After MeMoREval's page: a chart waits until it scrolls into view, then its bars grow from the baseline and its lines
   draw; every mark has a hover and keyboard-focus tooltip; every card has a table view with all of its numbers.
   Colours were checked for colour-blind separation with the dataviz validator: ADLIB teal, AgP blue, HuGo orange
   (their cold runs a lighter step); re-edit teal against rethink violet; anticipating teal against not anticipating
   amber; the two ablations in greys beside ADLIB's teal. */
(function () {
  'use strict';

  var root = document.getElementById('results');
  if (!root) return;
  var NS = 'http://www.w3.org/2000/svg';
  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var C = {
    adlib: '#0d9488', agp: '#2a78d6', agpCold: '#6da7ec', hugo: '#eb6834', hugoCold: '#f39b72',
    reedit: '#0d9488', rethink: '#8b5cf6', noReedit: '#aab2bd', noRethink: '#5b6472',
    antic: '#0d9488', naive: '#cc7814'
  };
  var METHOD = {
    'ADLIB': { c: C.adlib, run: 'cold' },
    'AgP': { c: C.agpCold, run: 'cold' }, 'AgP+': { c: C.agp, run: 'warm' },
    'HuGo': { c: C.hugoCold, run: 'cold' }, 'HuGo+': { c: C.hugo, run: 'warm' }
  };
  var GROUP_NOTE = {
    TRACK: 'HuGo+ is the strongest baseline here. Its program steers the hand toward the detected box 50 times a ' +
      'second, so it follows a jumping or drifting target (TR1–TR3). But it keeps sending the same hand when the target ' +
      'slides out of reach (TR4).',
    PLAN: 'AgP+ is the strongest baseline here. In a still scene with time to think, it reasons through PL3–PL5. ' +
      'HuGo+’s program looks at no image while it runs, so it cannot read the sign of PL5 (0 of 10).',
    FAST: 'HuGo+ is the strongest baseline here, at 33.3% against 11.7% for AgP+. Its program reads no images, so it ' +
      'cannot read the maze of FA2 (0 of 10). AgP+ aims each motion where the target was at its last look. ADLIB ' +
      'completes 73.3%.'
  };
  var D;

  fetch('static/data/results.json').then(function (r) {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }).then(function (d) {
    D = d;
    D.task = {};
    D.tasks.forEach(function (t) { D.task[t.code] = t; });
    successCard();
    routingCard();
    speedCard();
  }).catch(function () { root.classList.add('r-nodata'); });

  // ---- a small SVG kit ------------------------------------------------------------------------------------------------
  function S(tag, a, parent) {
    var e = document.createElementNS(NS, tag);
    if (a) for (var k in a) if (a[k] != null) e.setAttribute(k, a[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function T(parent, x, y, s, cls, a) {
    var t = S('text', Object.assign({ x: x, y: y, 'class': cls }, a || {}), parent);
    t.textContent = s;
    return t;
  }
  function H(tag, cls, text, parent) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  // a column from the baseline y0 up to y1 and a bar from the baseline x0 out to x1: 4px rounded data-end, square base
  function colPath(x, w, y0, y1) {
    var h = y0 - y1, r = Math.min(4, h, w / 2);
    if (h <= 0.01) return 'M0 0';
    return 'M' + x + ' ' + y0 + 'V' + (y1 + r) + 'Q' + x + ' ' + y1 + ' ' + (x + r) + ' ' + y1 + 'H' + (x + w - r) +
      'Q' + (x + w) + ' ' + y1 + ' ' + (x + w) + ' ' + (y1 + r) + 'V' + y0 + 'Z';
  }
  function rowPath(x0, x1, y, h) {
    var w = x1 - x0, r = Math.min(4, w, h / 2);
    if (w <= 0.01) return 'M0 0';
    return 'M' + x0 + ' ' + y + 'H' + (x1 - r) + 'Q' + x1 + ' ' + y + ' ' + x1 + ' ' + (y + r) + 'V' + (y + h - r) +
      'Q' + x1 + ' ' + (y + h) + ' ' + (x1 - r) + ' ' + (y + h) + 'H' + x0 + 'Z';
  }
  function lin(d0, d1, r0, r1) { return function (v) { return r0 + (v - d0) / (d1 - d0) * (r1 - r0); }; }
  function f1(v) { return (Math.round(v * 10) / 10).toFixed(1); }
  function anim(el, kind, delay) {           // a mark that plays its reveal (see .r-play in the CSS)
    el.classList.add('mk', kind);
    if (delay) el.style.animationDelay = delay + 'ms';
    return el;
  }
  function newSvg(parent, w, h, label) {
    var s = S('svg', { viewBox: '0 0 ' + w + ' ' + h, width: w, height: h, role: 'img', 'aria-label': label });
    parent.appendChild(s);
    return s;
  }

  // ---- tooltips -------------------------------------------------------------------------------------------------------
  function tipFor(card) {
    var el = H('div', 'tip');
    el.setAttribute('aria-hidden', 'true');
    card.appendChild(el);
    return {
      show: function (evt, rows, anchor) {
        el.textContent = '';
        rows.forEach(function (r) {
          var d = H('div', r.head ? 'tt-h' : 'tt-r', null, el);
          if (r.c) { var k = H('i', r.dash ? 'dash' : '', null, d); k.style.background = r.c; }
          if (r.v != null) H('b', null, r.v, d);
          H('span', null, r.t, d);
        });
        var br = card.getBoundingClientRect(), x, y;
        if (evt && evt.clientX != null && evt.type !== 'focus') { x = evt.clientX - br.left; y = evt.clientY - br.top; }
        else { var ar = anchor.getBoundingClientRect(); x = ar.left + ar.width / 2 - br.left; y = ar.top - br.top; }
        el.classList.add('on');
        var w = el.offsetWidth, h = el.offsetHeight;
        el.style.left = Math.max(6, Math.min(br.width - w - 6, x + 14)) + 'px';
        el.style.top = (y - h - 12 < 6 ? y + 18 : y - h - 12) + 'px';
      },
      hide: function () { el.classList.remove('on'); }
    };
  }
  function hover(g, tp, rows, label) {       // a mark with its tooltip, on pointer and on keyboard focus
    g.setAttribute('tabindex', '0');
    g.setAttribute('role', 'img');
    g.setAttribute('aria-label', label);
    g.classList.add('hit');
    var on = function (e) { tp.show(e, rows(), g); g.classList.add('hot'); };
    var off = function () { tp.hide(); g.classList.remove('hot'); };
    g.addEventListener('pointerenter', on);
    g.addEventListener('pointermove', on);
    g.addEventListener('focus', on);
    g.addEventListener('pointerleave', off);
    g.addEventListener('blur', off);
  }

  // ---- the reveal: marks wait hidden until the card first scrolls into view, then grow; later redraws play at once ----
  function watch(card) {
    if (REDUCED) { card._seen = true; return; }
    card.classList.add('r-wait');
    var io = new IntersectionObserver(function (es) {
      if (!es.some(function (e) { return e.isIntersecting; })) return;
      io.disconnect();
      card._seen = true;
      card.classList.remove('r-wait');
      card.classList.add('r-play');
      (card._onPlay || []).forEach(function (f) { f(); });
      card._onPlay = [];
    }, { threshold: 0.28 });
    io.observe(card);
  }
  function countUp(card, el, to, fmt, delay) {   // a value label that counts up with its bar
    if (REDUCED || card.classList.contains('r-still')) { el.textContent = fmt(to); return; }
    var run = function () {
      var t0 = performance.now() + (delay || 0);
      el.textContent = fmt(0);
      (function step(now) {
        var u = Math.max(0, Math.min(1, (now - t0) / 750));
        el.textContent = fmt(to * (1 - Math.pow(1 - u, 3)));
        if (u < 1) requestAnimationFrame(step);
      })(performance.now());
    };
    if (card._seen) run(); else { el.textContent = fmt(0); (card._onPlay = card._onPlay || []).push(run); }
  }
  // redraw on resize and once the web fonts are in (no reveal then, if the card has been seen), and on a control (the
  // reveal plays). Labels are measured, so a redraw after the fonts load keeps them in place.
  function redrawer(card, draw) {
    var lastW = 0, timer = null;
    function quiet() {
      if (card._seen) card.classList.add('r-still');
      card._onPlay = [];
      draw();
    }
    window.addEventListener('resize', function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        var w = card.clientWidth;
        if (Math.abs(w - lastW) < 8) return;
        lastW = w;
        quiet();
      }, 160);
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(quiet);
    return function (byUser) {
      lastW = card.clientWidth;
      if (byUser) card.classList.remove('r-still');
      card._onPlay = [];
      draw();
    };
  }

  // ---- the card's head, legend, body, table and caption --------------------------------------------------------------
  function scaffold(card, title, segs) {
    var head = H('div', 'cc-head', null, card);
    var t = H('div', 'cc-title', null, head);
    H('h4', null, title, t);
    var sub = H('p', 'cc-sub', null, t);
    var ctrl = H('div', 'cc-ctrl', null, head);
    var segEls = {};
    (segs || []).forEach(function (sg) {
      var box = H('div', 'seg', null, ctrl);
      box.setAttribute('role', 'group');
      box.setAttribute('aria-label', sg.label);
      sg.options.forEach(function (o) {
        var b = H('button', null, o[1], box);
        b.type = 'button';
        b.dataset.v = o[0];
        b.setAttribute('aria-pressed', o[0] === sg.value ? 'true' : 'false');
      });
      box.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-v]');
        if (!b) return;
        Array.prototype.forEach.call(box.children, function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        sg.onChange(b.dataset.v);
      });
      segEls[sg.key] = box;
    });
    var tb = H('button', 'cc-tablebtn', 'Table', ctrl);
    tb.type = 'button';
    tb.setAttribute('aria-pressed', 'false');
    var legend = H('div', 'legend-row', null, card);
    var body = H('div', 'cc-body', null, card);
    var table = H('div', 'cc-table', null, card);
    table.hidden = true;
    var cap = H('figcaption', 'cc-cap', null, card);
    tb.addEventListener('click', function () {
      var on = tb.getAttribute('aria-pressed') !== 'true';
      tb.setAttribute('aria-pressed', on ? 'true' : 'false');
      table.hidden = !on;
      body.hidden = on;
      legend.hidden = on;
    });
    return { head: head, sub: sub, ctrl: ctrl, seg: segEls, legend: legend, body: body, table: table, cap: cap };
  }
  function legendItems(el, items) {
    el.textContent = '';
    items.forEach(function (it) {
      var s = H('span', null, null, el);
      var k = H('i', it.line ? 'line' : '', null, s);
      k.style.background = it.c;
      s.appendChild(document.createTextNode(it.t));
    });
  }
  function tableFrom(el, head, rows) {
    el.textContent = '';
    var tb = H('table', null, null, el);
    var tr = H('tr', null, null, H('thead', null, null, tb));
    head.forEach(function (h, i) { H('th', i ? 'num' : '', h, tr); });
    var bd = H('tbody', null, null, tb);
    rows.forEach(function (r) {
      var row = H('tr', r.cls || '', null, bd);
      r.cells.forEach(function (c, i) {
        var td = H('td', i ? 'num' : '', null, row);
        if (r.span && i === 0) td.colSpan = head.length;
        td.textContent = c;
      });
    });
  }

  // ==== 1. task success: all 150 episodes, or one group's tasks ========================================================
  function successCard() {
    var card = document.getElementById('r-success');
    if (!card) return;
    var st = { view: 'all', runs: 'warm' };
    var redraw;
    var ui = scaffold(card, 'Task success in changing scenes', [
      { key: 'view', label: 'Tasks shown', value: 'all', options: [['all', 'All 150 episodes'], ['TRACK', 'TRACK'],
        ['PLAN', 'PLAN'], ['FAST', 'FAST']], onChange: function (v) { st.view = v; redraw(true); } },
      { key: 'runs', label: 'Baseline runs', value: 'warm', options: [['warm', 'Warm runs (+)'], ['cold', 'Cold runs']],
        onChange: function (v) { st.runs = v; redraw(true); } }
    ]);
    var tp = tipFor(card);
    var M = D.methods;
    // the table: Table I, every method on every task
    var rows = [];
    D.groups.forEach(function (g) {
      rows.push({ cls: 'grp', span: true, cells: [g.name + ': ' + g.what] });
      g.tasks.forEach(function (code) {
        var t = D.task[code];
        rows.push({ cells: [code + ' ' + t.name].concat(M.map(function (m) { return t.success[m] + ' / 10'; })) });
      });
      rows.push({ cls: 'sum', cells: [g.name + ', success rate (' + g.episodes + ' episodes)'].concat(M.map(function (m) { return f1(g.rate[m]) + '%'; })) });
    });
    rows.push({ cls: 'sum all', cells: ['All 150 episodes'].concat(M.map(function (m) { return f1(D.overall[m].rate) + '%'; })) });
    rows.push({ cells: ['Improvement loop before evaluation: episodes per task (hours)'].concat(M.map(function (m) {
      var l = D.improvement_loop[m];
      return l ? l.episodes_per_task + ' (' + l.hours + ' h)' : 'none';
    })) });
    tableFrom(ui.table, ['Task'].concat(M), rows);

    function draw() {
      ui.body.textContent = '';
      ui.seg.runs.hidden = st.view === 'all';
      if (st.view === 'all') drawAll(); else drawGroup(st.view);
    }
    redraw = redrawer(card, draw);
    watch(card);
    redraw(false);

    function drawAll() {
      var W = Math.max(300, ui.body.clientWidth), narrow = W < 620;
      ui.sub.textContent = '15 tasks × 10 seeds, judged by the environment. Bars: share of episodes completed. Whiskers: 95% intervals.';
      legendItems(ui.legend, []);
      ui.cap.textContent = 'Cold: a first attempt. ADLIB always runs cold. Warm (+): after the baseline’s own improvement ' +
        'loop on separate development seeds, then frozen. That practice is not counted. All methods share the language ' +
        'model, sensors, controllers, seeds and time limits.';
      var labW = narrow ? 58 : 238, valW = narrow ? 58 : 150, x0 = labW + 10, x1 = W - valW;
      var x = lin(0, 100, x0, x1);
      var layout = [
        { head: 'First attempt (cold)' }, { m: 'ADLIB', sub: 'ours · on the fly' }, { m: 'AgP' }, { m: 'HuGo' },
        { head: 'After an improvement loop (warm)' },
        { m: 'AgP+', sub: loopText('AgP+') }, { m: 'HuGo+', sub: loopText('HuGo+') }
      ];
      var y = 6, H0 = 0;
      layout.forEach(function (r) { r.y = y; y += r.head ? 30 : 40; });
      H0 = y + 26;
      var svg = newSvg(ui.body, W, H0, 'Success rate over all 150 episodes, by method');
      var gAx = S('g', null, svg);
      (narrow ? [0, 50, 100] : [0, 25, 50, 75, 100]).forEach(function (v) {
        S('line', { x1: x(v), x2: x(v), y1: 4, y2: y + 4, 'class': v ? 'grid' : 'base' }, gAx);
        T(gAx, x(v), y + 20, v + '%', 'ax', { 'text-anchor': 'middle' });
      });
      var k = 0;
      layout.forEach(function (r) {
        if (r.head) { T(svg, 0, r.y + 18, r.head.toUpperCase(), 'hd'); return; }
        var o = D.overall[r.m], c = METHOD[r.m].c, by = r.y + 9, bh = 22, delay = 120 + k * 110;
        k++;
        T(svg, 0, by + (r.sub && !narrow ? 8 : 15.5), r.m, 'lb' + (r.m === 'ADLIB' ? ' strong' : ''));
        if (r.sub && !narrow) T(svg, 0, by + 23, r.sub, 'lb-sub');
        var g = S('g', null, svg);
        S('rect', { x: x0, y: r.y + 2, width: x1 - x0, height: 36, fill: 'transparent' }, g);
        anim(S('path', { d: rowPath(x0, x(o.rate), by, bh), fill: c, 'class': 'bar' }, g), 'gx', delay);
        var wk = anim(S('g', { 'class': 'whisker' }, g), 'fade', delay + 650);
        S('line', { x1: x(o.ci95[0]), x2: x(o.ci95[1]), y1: by + bh / 2, y2: by + bh / 2 }, wk);
        S('line', { x1: x(o.ci95[0]), x2: x(o.ci95[0]), y1: by + bh / 2 - 4, y2: by + bh / 2 + 4 }, wk);
        S('line', { x1: x(o.ci95[1]), x2: x(o.ci95[1]), y1: by + bh / 2 - 4, y2: by + bh / 2 + 4 }, wk);
        var vx = Math.max(x(o.rate), x(o.ci95[1])) + 8;
        var vl = T(svg, vx, by + 16, f1(o.rate) + '%', 'vl' + (r.m === 'ADLIB' ? ' strong' : ''));
        var tw = vl.getComputedTextLength();       // measured at its final value, before it counts up
        countUp(card, vl, o.rate, function (v) { return f1(v) + '%'; }, delay);
        if (!narrow) anim(T(svg, vx + tw + 7, by + 16, o.success + ' of 150', 'vl-sub'), 'fade', delay + 500);
        hover(g, tp, function () {
          return [{ head: true, t: r.m + (METHOD[r.m].run === 'cold' ? ' · first attempt' : ' · after practice') },
            { c: c, v: f1(o.rate) + '%', t: o.success + ' of 150 episodes' },
            { t: '95% interval ' + f1(o.ci95[0]) + '–' + f1(o.ci95[1]) + '%' }];
        }, r.m + ': ' + f1(o.rate) + '% of 150 episodes');
      });
    }

    function loopText(m) {
      var l = D.improvement_loop[m];
      return 'after ' + l.episodes_per_task + ' practice episodes, ' + l.hours + ' h per task';
    }

    function drawGroup(name) {
      var g = D.groups.filter(function (x) { return x.name === name; })[0];
      var show = st.runs === 'warm' ? ['ADLIB', 'AgP+', 'HuGo+'] : ['ADLIB', 'AgP', 'HuGo'];
      ui.sub.textContent = name + ', ' + g.episodes + ' episodes (' + g.what + '): ' +
        show.map(function (m) { return m + ' ' + f1(g.rate[m]) + '%'; }).join(' · ');
      legendItems(ui.legend, show.map(function (m) { return { c: METHOD[m].c, t: m }; }));
      ui.cap.textContent = GROUP_NOTE[name] + (st.runs === 'cold' ? ' Cold, AgP and HuGo complete ' + f1(g.rate.AgP) +
        '% and ' + f1(g.rate.HuGo) + '% of this group.' : '');
      var W = Math.max(300, ui.body.clientWidth), n = g.tasks.length;
      var padL = 30, padR = 6, top = 22, plotH = 210, base = top + plotH;
      var gw = (W - padL - padR) / n;
      var bw = Math.max(8, Math.min(24, (gw - 26) / 3 - 2)), gap = 2, cw = 3 * bw + 2 * gap;
      var y = lin(0, 10, base, top);
      var nameLines = gw < 120 ? 2 : 1;
      var svg = newSvg(ui.body, W, base + 26 + nameLines * 14 + 6, name + ': successful episodes out of ten, per task');
      [0, 2, 4, 6, 8, 10].forEach(function (v) {
        S('line', { x1: padL, x2: W - padR, y1: y(v), y2: y(v), 'class': v ? 'grid' : 'base' }, svg);
        T(svg, padL - 8, y(v) + 4, String(v), 'ax', { 'text-anchor': 'end' });
      });
      T(svg, 0, 9, 'successful episodes, out of 10', 'ax');
      g.tasks.forEach(function (code, i) {
        var t = D.task[code], cx = padL + gw * (i + 0.5), bx = cx - cw / 2;
        T(svg, cx, base + 18, code, 'lb strong', { 'text-anchor': 'middle' });
        wrapName(t.name, nameLines).forEach(function (ln, j) { T(svg, cx, base + 33 + j * 14, ln, 'lb-sub', { 'text-anchor': 'middle' }); });
        show.forEach(function (m, j) {
          var v = t.success[m], x = bx + j * (bw + gap), c = METHOD[m].c, delay = 120 + i * 90 + j * 40;
          var hg = S('g', null, svg);
          S('rect', { x: x - gap / 2, y: top, width: bw + gap, height: plotH, fill: 'transparent' }, hg);
          if (v > 0) anim(S('path', { d: colPath(x, bw, base, y(v)), fill: c, 'class': 'bar' }, hg), 'gy', delay);
          else anim(S('rect', { x: x, y: base - 1.5, width: bw, height: 1.5, fill: c, 'class': 'bar' }, hg), 'fade', delay);
          if (m === 'ADLIB') anim(T(svg, x + bw / 2, y(v) - 6, String(v), 'vl-col', { 'text-anchor': 'middle' }), 'fade', delay + 450);
          hover(hg, tp, function () {
            return [{ head: true, t: code + ' ' + t.name }, { c: c, v: v + ' of 10', t: m },
              { t: t.time_s[m] != null ? 'mean time of the successes ' + t.time_s[m] + ' s' : 'no successful episode' }];
          }, m + ' on ' + code + ': ' + v + ' of 10');
        });
      });
    }
  }
  function wrapName(s, lines) {
    if (lines < 2) return [s];
    var w = s.split(' ');
    if (w.length < 2) return [s];
    var best = 1, bd = 1e9;
    for (var i = 1; i < w.length; i++) {
      var a = w.slice(0, i).join(' ').length, b = w.slice(i).join(' ').length;
      if (Math.abs(a - b) < bd) { bd = Math.abs(a - b); best = i; }
    }
    return [w.slice(0, best).join(' '), w.slice(best).join(' ')];
  }

  // ==== 2. silent re-editing: who handles a change, and what each part is worth =======================================
  function routingCard() {
    var card = document.getElementById('r-routing');
    if (!card) return;
    var ui = scaffold(card, 'What the decision model does with a running motion');
    var tp = tipFor(card);
    var G = ['TRACK', 'PLAN', 'FAST'];
    var A = [['ADLIB', 'ADLIB', C.adlib], ['no_reedit', 'without silent re-editing', C.noReedit],
      ['no_rethink', 'without rethinking', C.noRethink]];
    ui.sub.textContent = 'Per episode, on the same ten seeds as above.';
    ui.cap.textContent = 'Without silent re-editing: the DM still watches, but every change goes to the LLM. ' +
      'Without rethinking: the DM keeps editing, and a motion that no longer fits simply fails.';
    var rows = G.map(function (g) {
      var r = D.routing[g];
      return { cells: [g, String(r.reedits), String(r.rethinks), r.handled_pct + '%'] };
    });
    var t2 = H('div', null, null, ui.table);
    tableFrom(t2, ['Group', 'Silent re-edits per episode', 'Rethinks per episode', 'Changes handled without the LLM'], rows);
    var t3 = H('div', null, null, ui.table);
    tableFrom(t3, ['', 'TRACK', 'PLAN', 'FAST', 'All', 'LLM decisions per episode'], A.map(function (a) {
      var v = D.ablation[a[0]];
      return { cells: [a[1], f1(v.TRACK) + '%', f1(v.PLAN) + '%', f1(v.FAST) + '%', f1(v.All) + '%', String(v.decisions)] };
    }));

    var grid = H('div', 'r-panels', null, ui.body);
    var pa = H('div', 'r-panel wide', null, grid), pb = H('div', 'r-panel', null, grid), pc = H('div', 'r-panel', null, grid);
    H('div', 'rp-t', '(a) Who handles a change while a motion runs', pa);
    H('div', 'rp-t', '(b) Success rate with one part switched off', pb);
    H('div', 'rp-t', '(c) LLM decisions per episode', pc);
    var la = H('div', 'legend-row', null, pa), lb = H('div', 'legend-row', null, pb);
    H('div', 'legend-row spacer', ' ', pc);            // keeps (c) level with (b), whose legend sits above it
    legendItems(la, [{ c: C.reedit, t: 're-edited by the DM, without the LLM' }, { c: C.rethink, t: 'halted: the LLM is asked to rethink' }]);
    legendItems(lb, A.map(function (a) { return { c: a[2], t: a[1] }; }));
    var sa = H('div', 'rp-svg', null, pa), sb = H('div', 'rp-svg', null, pb), sc = H('div', 'rp-svg', null, pc);

    var redraw = redrawer(card, function () { drawA(); drawB(); drawC(); });
    watch(card);
    redraw(false);

    function drawA() {
      sa.textContent = '';
      var W = Math.max(280, sa.clientWidth), narrow = W < 600;
      var labW = 62, sideW = narrow ? 0 : 250, x0 = labW, x1 = W - sideW - (narrow ? 4 : 16);
      var x = lin(0, 100, x0, x1), rowH = narrow ? 52 : 34, bh = 20;
      var svg = newSvg(sa, W, G.length * rowH + 4, 'Share of the changes to a running motion handled by the DM alone, per group');
      G.forEach(function (g, i) {
        var r = D.routing[g], y0 = 4 + i * rowH, p = r.handled_pct, delay = 120 + i * 120;
        T(svg, 0, y0 + 15, g, 'lb strong');
        var hg = S('g', null, svg);
        S('rect', { x: x0, y: y0 - 4, width: x1 - x0, height: bh + 8, fill: 'transparent' }, hg);
        // a stacked bar: the first part square at both ends, a 2px gap, the rest with the bar's rounded data-end
        anim(S('rect', { x: x0, y: y0, width: x(p) - 1 - x0, height: bh, fill: C.reedit, 'class': 'bar' }, hg), 'gx', delay);
        anim(S('path', { d: rowPath(x(p) + 1, x1, y0, bh), fill: C.rethink, 'class': 'bar' }, hg), 'gx', delay + 380);
        if (x(p) - x0 > 44) anim(T(svg, x0 + 8, y0 + 14.5, p + '%', 'in-bar'), 'fade', delay + 500);
        if (x1 - x(p) > 44) anim(T(svg, x1 - 8, y0 + 14.5, (100 - p) + '%', 'in-bar', { 'text-anchor': 'end' }), 'fade', delay + 700);
        var note = r.reedits + ' re-edits · ' + r.rethinks + ' rethinks per episode';
        if (narrow) anim(T(svg, x0, y0 + bh + 16, note, 'lb-sub'), 'fade', delay + 500);
        else anim(T(svg, x1 + 16, y0 + 14.5, note, 'lb-sub'), 'fade', delay + 500);
        hover(hg, tp, function () {
          return [{ head: true, t: g + ', per episode' }, { c: C.reedit, v: String(r.reedits), t: 'silent re-edits by the DM' },
            { c: C.rethink, v: String(r.rethinks), t: 'rethinks by the LLM' }, { t: p + '% of the changes handled without the LLM' }];
        }, g + ': ' + p + ' percent of changes handled without the LLM');
      });
    }
    function drawB() {
      sb.textContent = '';
      var W = Math.max(260, sb.clientWidth), labW = 54, valW = 46, x0 = labW, x1 = W - valW;
      var x = lin(0, 100, x0, x1), bh = 12, gap = 2, gh = 3 * bh + 2 * gap, pitch = gh + 18;
      var groups = G.concat(['All']);
      var Hh = groups.length * pitch + 22;
      var svg = newSvg(sb, W, Hh, 'Success rate of ADLIB and of the two ablations, per group');
      [0, 50, 100].forEach(function (v) {
        S('line', { x1: x(v), x2: x(v), y1: 0, y2: Hh - 22, 'class': v ? 'grid' : 'base' }, svg);
        T(svg, x(v), Hh - 6, v + '%', 'ax', { 'text-anchor': 'middle' });
      });
      groups.forEach(function (g, i) {
        var y0 = 4 + i * pitch;
        T(svg, 0, y0 + gh / 2 + 4, g, 'lb strong');
        A.forEach(function (a, j) {
          var v = D.ablation[a[0]][g], y = y0 + j * (bh + gap), delay = 140 + i * 110 + j * 50;
          var hg = S('g', null, svg);
          S('rect', { x: x0, y: y - 1, width: x1 - x0, height: bh + 2, fill: 'transparent' }, hg);
          anim(S('path', { d: rowPath(x0, x(v), y, bh), fill: a[2], 'class': 'bar' }, hg), 'gx', delay);
          anim(T(svg, x(v) + 6, y + 10, f1(v), 'vl-s' + (j ? '' : ' strong')), 'fade', delay + 500);
          hover(hg, tp, function () {
            return [{ head: true, t: g }, { c: a[2], v: f1(v) + '%', t: a[1] }];
          }, a[1] + ', ' + g + ': ' + f1(v) + ' percent');
        });
      });
    }

    function drawC() {
      sc.textContent = '';
      var W = Math.max(220, sc.clientWidth), labW = 8, valW = 34, x0 = labW, x1 = W - valW;
      var x = lin(0, 35, x0, x1), bh = 20, pitch = 46;
      var Hh = A.length * pitch + 22;
      var svg = newSvg(sc, W, Hh, 'LLM decisions per episode for ADLIB and the two ablations');
      [0, 10, 20, 30].forEach(function (v) {      // no zero line: the bars' square bases make it, and it would cross the labels
        if (v) S('line', { x1: x(v), x2: x(v), y1: 0, y2: Hh - 22, 'class': 'grid' }, svg);
        T(svg, x(v), Hh - 6, String(v), 'ax', { 'text-anchor': 'middle' });
      });
      A.forEach(function (a, i) {
        var v = D.ablation[a[0]].decisions, y = 18 + i * pitch, delay = 160 + i * 120;
        T(svg, x0, y - 5, a[1], 'lb-sub');
        var hg = S('g', null, svg);
        S('rect', { x: x0, y: y - 2, width: x1 - x0, height: bh + 4, fill: 'transparent' }, hg);
        anim(S('path', { d: rowPath(x0, x(v), y, bh), fill: a[2], 'class': 'bar' }, hg), 'gx', delay);
        var vl = T(svg, x(v) + 7, y + 15, '', 'vl' + (i ? '' : ' strong'));
        countUp(card, vl, v, function (z) { return String(Math.round(z)); }, delay);
        hover(hg, tp, function () { return [{ c: a[2], v: String(v), t: 'LLM decisions per episode, ' + a[1] }]; },
          a[1] + ': ' + v + ' LLM decisions per episode');
      });
    }
  }

  // ==== 3. how fast a target may move: anticipating or not =============================================================
  function speedCard() {
    var card = document.getElementById('r-speed');
    if (!card) return;
    var ui = scaffold(card, 'How fast a target may move');
    var tp = tipFor(card);
    var V = D.speed.speed_cmps;
    var SER = [['anticipating', 'anticipating', C.antic], ['non_anticipating', 'not anticipating', C.naive]];
    ui.sub.textContent = 'TR3 with the target driven at a constant speed, ' + D.speed.seeds_per_point + ' seeds per point.';
    legendItems(ui.legend, SER.map(function (s) { return { c: s[2], t: 'DM ' + s[1], line: true }; }));
    ui.cap.textContent = 'Lag: the distance from the grasp point to the target when the fingers close, the mean over ' +
      'the seeds with a bar of one standard deviation to either side. Shaded, 4–8 cm/s: the target moves farther between ' +
      'two looks of the DM (about 0.25 s) than the fingers’ slack (about 1 cm).';
    // the lag at one speed as the paper gives it: mean ± standard deviation (cm)
    var SD = D.speed.lag_sd_cm || null;
    function lagText(k, i) {
      var m = D.speed.lag_cm[k][i];
      return m.toFixed(2) + (SD ? ' ± ' + SD[k][i].toFixed(2) : '');
    }
    tableFrom(ui.table, ['Target speed (cm/s)', 'Captured, anticipating', 'Captured, not anticipating',
      'Lag at closure, anticipating (cm, mean ± SD)', 'Lag at closure, not anticipating (cm, mean ± SD)'], V.map(function (v, i) {
      return { cells: [String(v), D.speed.captured_pct.anticipating[i] + '%', D.speed.captured_pct.non_anticipating[i] + '%',
        lagText('anticipating', i), lagText('non_anticipating', i)] };
    }));
    var grid = H('div', 'r-panels two', null, ui.body);
    var pa = H('div', 'r-panel', null, grid), pb = H('div', 'r-panel', null, grid);
    H('div', 'rp-t', '(a) Captured (%)', pa);
    H('div', 'rp-t', '(b) Lag at closure (cm)', pb);
    var sa = H('div', 'rp-svg', null, pa), sb = H('div', 'rp-svg', null, pb);
    var redraw = redrawer(card, function () {
      line(sa, 'captured_pct', [0, 100], [0, 50, 100], function (v) { return v + '%'; }, true);
      line(sb, 'lag_cm', [0, 7], [0, 2, 4, 6], function (v, k, i) { return lagText(k, i) + ' cm'; }, false);
    });
    watch(card);
    redraw(false);

    function line(host, key, dom, ticks, fmt, bandLabel) {
      host.textContent = '';
      var W = Math.max(260, host.clientWidth), padL = 36, padR = 92, top = 12, plotH = 190, base = top + plotH;
      var x = lin(0, 20, padL, W - padR), y = lin(dom[0], dom[1], base, top);
      var svg = newSvg(host, W, base + 40, key === 'lag_cm' ? 'Lag at closure against target speed' : 'Capture rate against target speed');
      S('rect', { x: x(4), y: top, width: x(8) - x(4), height: plotH, 'class': 'band' }, svg);
      if (bandLabel) T(svg, (x(4) + x(8)) / 2, base - 8, '4–8 cm/s', 'band-l', { 'text-anchor': 'middle' });
      ticks.forEach(function (v) {
        S('line', { x1: padL, x2: W - padR, y1: y(v), y2: y(v), 'class': v ? 'grid' : 'base' }, svg);
        T(svg, padL - 7, y(v) + 4, key === 'lag_cm' ? String(v) : v + '%', 'ax', { 'text-anchor': 'end' });
      });
      [0, 5, 10, 15, 20].forEach(function (v) { T(svg, x(v), base + 17, String(v), 'ax', { 'text-anchor': 'middle' }); });
      T(svg, (padL + W - padR) / 2, base + 34, 'target speed (cm/s)', 'ax-t', { 'text-anchor': 'middle' });
      var dots = [];
      SER.slice().reverse().forEach(function (s, ri) {    // anticipating drawn last: on top where the two coincide
        var si = SER.length - 1 - ri;
        var vals = D.speed[key][s[0]];
        if (key === 'lag_cm' && SD) {             // one standard deviation to either side of each mean, under the line
          var bars = S('g', { stroke: s[2], 'stroke-width': 1.4, 'stroke-linecap': 'round', opacity: 0.6 }, svg);
          vals.forEach(function (v, i) {
            var e = SD[s[0]][i], xi = x(V[i]).toFixed(1), y0 = y(v - e).toFixed(1), y1 = y(v + e).toFixed(1);
            S('path', { d: 'M' + xi + ' ' + y0 + 'V' + y1 + 'M' + (xi - 4) + ' ' + y0 + 'h8M' + (xi - 4) + ' ' + y1 + 'h8' }, bars);
          });
          anim(bars, 'fade', 900 + si * 250);
        }
        var d = vals.map(function (v, i) { return (i ? 'L' : 'M') + x(V[i]).toFixed(1) + ' ' + y(v).toFixed(1); }).join('');
        var p = S('path', { d: d, fill: 'none', stroke: s[2], 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
        var len = p.getTotalLength();
        p.style.strokeDasharray = len + ' ' + len;
        p.style.setProperty('--len', len);
        anim(p, 'draw', 150 + si * 250);
        dots[si] = vals.map(function (v, i) {
          var c = S('circle', { cx: x(V[i]), cy: y(v), r: 4, fill: s[2], stroke: '#fff', 'stroke-width': 2 }, svg);
          return anim(c, 'pop', 150 + si * 250 + 1100 * (V[i] / 20));
        });
        var last = vals[vals.length - 1];        // the end labels: at 20 cm/s the two lines are far apart
        anim(T(svg, x(20) + 9, y(last) + 4, s[1], 'lb-end'), 'fade', 1300 + si * 250);
      });
      // the crosshair: the nearest speed, both series in one tooltip
      var cross = S('line', { x1: 0, x2: 0, y1: top, y2: base, 'class': 'cross' }, svg);
      var ov = S('rect', { x: padL, y: top, width: W - padR - padL, height: plotH, fill: 'transparent', tabindex: 0,
        role: 'img', 'aria-label': 'Use the arrow keys to step through the speeds' }, svg);
      var idx = -1;
      function at(i, evt) {
        idx = Math.max(0, Math.min(V.length - 1, i));
        cross.setAttribute('x1', x(V[idx]));
        cross.setAttribute('x2', x(V[idx]));
        cross.classList.add('on');
        dots.forEach(function (ds) { ds.forEach(function (c, k) { c.setAttribute('r', k === idx ? 5.5 : 4); }); });
        tp.show(evt, [{ head: true, t: V[idx] + ' cm/s' }].concat(SER.map(function (s) {
          return { c: s[2], v: fmt(D.speed[key][s[0]][idx], s[0], idx), t: s[1] };
        })), dots[0][idx]);
      }
      function nearest(evt) {
        var r = svg.getBoundingClientRect(), px = (evt.clientX - r.left) * (W / r.width), best = 0;
        V.forEach(function (v, i) { if (Math.abs(x(v) - px) < Math.abs(x(V[best]) - px)) best = i; });
        return best;
      }
      ov.addEventListener('pointermove', function (e) { at(nearest(e), e); });
      ov.addEventListener('pointerenter', function (e) { at(nearest(e), e); });
      ov.addEventListener('pointerleave', off);
      ov.addEventListener('focus', function () { at(idx < 0 ? 3 : idx, null); });
      ov.addEventListener('blur', off);
      ov.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight') { at(idx + 1, null); e.preventDefault(); }
        if (e.key === 'ArrowLeft') { at(idx - 1, null); e.preventDefault(); }
      });
      function off() {
        cross.classList.remove('on');
        dots.forEach(function (ds) { ds.forEach(function (c) { c.setAttribute('r', 4); }); });
        tp.hide();
      }
    }
  }
})();
