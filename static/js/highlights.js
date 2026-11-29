/* The highlight reel under the title: a minute of the real-robot clips (tools/make_highlights.py), muted, playing on
   its own while in view. Below it, one tab per task: a click jumps to the task, and a thin bar fills as it plays.
   The chapters come from static/data/highlights.json, written by the same script, so a re-cut keeps them in step. */
(function () {
  'use strict';

  var reel = document.getElementById('reel'), video = document.getElementById('reel-video');
  var bar = document.getElementById('reel-chapters'), toggle = document.getElementById('reel-toggle');
  var speedEl = document.getElementById('reel-speed');
  if (!reel || !video) return;
  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var state = { chapters: [], cuts: [], tabs: [], inView: false, userPaused: REDUCED, raf: 0, current: -1, speed: 0 };

  function play() {
    var p = video.play();
    if (p && p.catch) p.catch(function () { show(); });   // autoplay refused: the play button stays
  }
  function show() {
    var paused = video.paused;
    reel.classList.toggle('is-paused', paused);
    toggle.setAttribute('aria-label', paused ? 'Play the highlights' : 'Pause the highlights');
  }
  function want() {
    if (state.inView && !state.userPaused) { if (video.paused) play(); }
    else if (!video.paused) video.pause();
  }

  toggle.addEventListener('click', function () {
    state.userPaused = !video.paused;
    if (state.userPaused) video.pause(); else play();
  });
  video.addEventListener('click', function () { toggle.click(); });
  video.addEventListener('play', function () { show(); tick(); });
  video.addEventListener('pause', show);
  video.addEventListener('seeked', paint);

  // the chapter tabs
  function build(data) {
    state.chapters = data.chapters || [];
    state.cuts = data.cuts || [];
    state.chapters.forEach(function (c, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'reel-ch';
      b.innerHTML = '<span class="reel-track"><i></i></span><span class="reel-ch-label"><span class="reel-ch-num">' +
        String(i + 1).padStart(2, '0') + '</span><span class="reel-ch-name">' + c.name + '</span></span>';
      b.addEventListener('click', function () {
        video.currentTime = c.start + 0.05;
        state.userPaused = false;
        play();
      });
      bar.appendChild(b);
      state.tabs.push(b);
    });
    paint();
  }
  function paint() {
    var t = video.currentTime, cur = -1;
    state.chapters.forEach(function (c, i) {
      var p = t >= c.end ? 1 : t <= c.start ? 0 : (t - c.start) / (c.end - c.start);
      if (t >= c.start && t < c.end) cur = i;
      state.tabs[i].style.setProperty('--p', p.toFixed(4));
    });
    // the speed of the cut on screen (phones show it in the page; elsewhere the badge in the video is enough)
    var sp = 0;
    state.cuts.forEach(function (c) { if (t >= c.start && t < c.end) sp = c.speed; });
    if (sp && sp !== state.speed && speedEl) {
      state.speed = sp;
      speedEl.textContent = '\u00d7' + sp;
      speedEl.classList.toggle('x2', sp > 1);
    }
    if (cur !== state.current) {
      state.current = cur;
      state.tabs.forEach(function (b, i) {
        if (i === cur) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
      });
    }
  }
  function tick() {
    cancelAnimationFrame(state.raf);
    (function f() {
      paint();
      if (!video.paused) state.raf = requestAnimationFrame(f);
    })();
  }

  fetch('static/data/highlights.json').then(function (r) {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }).then(build).catch(function () { bar.hidden = true; });

  // play while at least a quarter of it is on screen; a pause by the visitor holds until they play it again
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      state.inView = entries[0].isIntersecting;
      want();
    }, { threshold: 0.25 }).observe(video);
  } else {
    state.inView = true;
    want();
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) video.pause(); else want();
  });
  show();
})();
