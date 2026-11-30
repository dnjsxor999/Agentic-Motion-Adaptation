/* The highlight reels: a minute of the real-robot clips under the title (tools/make_highlights.py), and the key moment
   of each simulated task above the HUD (tools/sim_highlights.py). Each is a .reel with data-reel, the JSON its script
   wrote: muted, it plays on its own while in view, and below it one tab per chapter (a task, or a group of tasks) jumps
   there while a thin bar fills as it plays. The speed of the cut on screen shows in the corner (always on the sim reel;
   on phones only for the real one, whose badges are burned in), and where the JSON names a task per cut, so does the
   label in the other corner. data-num="letter" numbers the chapters A, B, C instead of 01, 02. */
(function () {
  'use strict';

  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ICON_PLAY = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.6v8.8L10.2 6z"/></svg>';
  var ICON_FAST = '<svg viewBox="0 0 18 12" aria-hidden="true"><path d="M1.5 1.6v8.8L8.4 6zM9.3 1.6v8.8L16.2 6z"/></svg>';

  Array.prototype.forEach.call(document.querySelectorAll('.reel[data-reel]'), function (reel) {
    var video = reel.querySelector('video'), bar = reel.querySelector('.reel-bar');
    var toggle = reel.querySelector('.reel-toggle'), speedEl = reel.querySelector('.reel-speed');
    var taskEl = reel.querySelector('.reel-task');
    if (!video) return;
    var letters = reel.getAttribute('data-num') === 'letter';
    var what = reel.getAttribute('data-name') || 'the highlights';
    var state = { chapters: [], cuts: [], tabs: [], inView: false, userPaused: REDUCED, raf: 0, current: -1,
                  speed: 0, cut: -1 };

    function play() {
      var p = video.play();
      if (p && p.catch) p.catch(function () { show(); });   // autoplay refused: the play button stays
    }
    function show() {
      var paused = video.paused;
      reel.classList.toggle('is-paused', paused);
      if (toggle) toggle.setAttribute('aria-label', (paused ? 'Play ' : 'Pause ') + what);
    }
    function want() {
      if (state.inView && !state.userPaused) { if (video.paused) play(); }
      else if (!video.paused) video.pause();
    }

    if (toggle) toggle.addEventListener('click', function () {
      state.userPaused = !video.paused;
      if (state.userPaused) video.pause(); else play();
    });
    video.addEventListener('click', function () { if (toggle) toggle.click(); });
    video.addEventListener('play', function () { show(); tick(); });
    video.addEventListener('pause', show);
    video.addEventListener('seeked', paint);

    // the chapter tabs
    function build(data) {
      state.chapters = data.chapters || [];
      state.cuts = data.cuts || [];
      if (bar) {
        bar.style.setProperty('--n', state.chapters.length);
        state.chapters.forEach(function (c, i) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'reel-ch';
          b.innerHTML = '<span class="reel-track"><i></i></span><span class="reel-ch-label"><span class="reel-ch-num">' +
            (letters ? String.fromCharCode(65 + i) : String(i + 1).padStart(2, '0')) + '</span><span class="reel-ch-name">' +
            c.name + '</span></span>';
          b.addEventListener('click', function () {
            video.currentTime = c.start + 0.05;
            state.userPaused = false;
            play();
          });
          bar.appendChild(b);
          state.tabs.push(b);
        });
      }
      paint();
    }
    function paint() {
      var t = video.currentTime, cur = -1;
      state.chapters.forEach(function (c, i) {
        var p = t >= c.end ? 1 : t <= c.start ? 0 : (t - c.start) / (c.end - c.start);
        if (t >= c.start && t < c.end) cur = i;
        if (state.tabs[i]) state.tabs[i].style.setProperty('--p', p.toFixed(4));
      });
      // the cut on screen: its speed, and its task where the data names one
      var k = -1;
      state.cuts.forEach(function (c, i) { if (t >= c.start && t < c.end) k = i; });
      if (k < 0 && state.cuts.length) k = 0;
      if (k !== state.cut && k >= 0) {
        state.cut = k;
        var c = state.cuts[k];
        if (speedEl && c.speed !== state.speed) {
          state.speed = c.speed;
          speedEl.innerHTML = (c.speed > 1 ? ICON_FAST : ICON_PLAY) + '<span>×' + c.speed + '</span>';
          speedEl.classList.toggle('is-fast', c.speed > 1);
        }
        if (taskEl && c.name) {
          taskEl.innerHTML = '<span class="code">' + c.task + '</span>' + c.name;
          taskEl.classList.add('on');
        }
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

    fetch(reel.getAttribute('data-reel')).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }).then(build).catch(function () { if (bar) bar.hidden = true; });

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
  });
})();
