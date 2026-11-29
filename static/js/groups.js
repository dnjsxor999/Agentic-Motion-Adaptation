/* The task-group cards (TRACK, PLAN, FAST): each card's picture is a short looping clip of its scenes (built by
   tools/group_clips.py). While a clip plays, the task on screen is named in the corner and its chip below lights up.
   The clip's cuts come from static/data/group_clips.json: {group: [{code, name, start, end, speed}, ...]}. */
(function () {
  'use strict';

  var clips = Array.prototype.slice.call(document.querySelectorAll('.gc-clip'));
  if (!clips.length) return;
  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var cuts = {};

  clips.forEach(function (v) {
    var card = v.closest('.gcard');
    v._label = card.querySelector('.gc-now');
    v._chips = {};
    card.querySelectorAll('[data-hud-task]').forEach(function (b) { v._chips[b.getAttribute('data-hud-task')] = b; });
    v._cur = null;
    v._cut = null;
    v._inView = false;
    v._held = REDUCED;          // with reduced motion a clip waits for a click
    v.addEventListener('click', function () {
      v._held = !v.paused;
      if (v._held) v.pause(); else play(v);
    });
    v.addEventListener('play', function () { loop(v); });
  });

  function play(v) {
    if (v.preload === 'none') v.preload = 'auto';
    var p = v.play();
    if (p && p.catch) p.catch(function () { /* autoplay refused: the poster stays */ });
  }
  function want(v) {
    if (v._inView && !v._held) { if (v.paused) play(v); }
    else if (!v.paused) v.pause();
  }

  // the cut on screen: its name in the corner (with its speed when not real time), its chip lit. A task can have
  // two cuts in a row (an overview, then the robot at 3x), so the label follows the cut and the chip the task.
  function mark(v, cut) {
    if (cut === v._cut) return;
    v._cut = cut;
    var code = cut ? cut.code : null;
    if (code !== v._cur) {
      if (v._cur && v._chips[v._cur]) v._chips[v._cur].classList.remove('is-on');
      v._cur = code;
      if (code && v._chips[code]) v._chips[code].classList.add('is-on');
    }
    if (v._label) {
      v._label.innerHTML = cut ? '<span class="code">' + cut.code + '</span>' + cut.name +
        (cut.speed && cut.speed !== 1 ? '<span class="x">&times;' + cut.speed + '</span>' : '') : '';
      v._label.classList.toggle('on', !!cut);
    }
  }
  function loop(v) {
    (function f() {
      if (v.paused) return;
      var list = cuts[v.getAttribute('data-group')] || [], t = v.currentTime, cut = null;
      for (var i = 0; i < list.length; i++) if (t >= list[i].start && t < list[i].end) { cut = list[i]; break; }
      mark(v, cut);
      requestAnimationFrame(f);
    })();
  }

  fetch('static/data/group_clips.json').then(function (r) {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }).then(function (d) { cuts = d; }).catch(function () { /* the clips still play, unlabelled */ });

  // play while on screen
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { e.target._inView = e.isIntersecting; want(e.target); });
    }, { threshold: 0.35 });
    clips.forEach(function (v) { io.observe(v); });
  } else {
    clips.forEach(function (v) { v._inView = true; want(v); });
  }
  document.addEventListener('visibilitychange', function () {
    clips.forEach(function (v) { if (document.hidden) v.pause(); else want(v); });
  });
})();
