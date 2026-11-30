/* The real-robot experiments: a list of tasks beside a large video (after Agent-as-Policy's task examples). Clips are
   muted, so they may start on their own once the section is in view; a click on a task plays its clip. */
(function () {
  'use strict';

  var TASKS = [
    {
      id: 'banana', tag: 'Dynamic', name: 'Snatch swinging banana', sub: 'A banana on a swinging string',
      title: 'Snatch a swinging banana',
      desc: 'A banana hangs on a string and swings in front of the robot in an irregular, pendulum-like motion. The robot has to snatch it off the string.',
      takes: [{ src: 'static/videos/banana_1.mp4', poster: 'static/videos/banana_1.jpg' },
              { src: 'static/videos/banana_2.mp4', poster: 'static/videos/banana_2.jpg' }]
    },
    {
      id: 'maze', tag: 'Reasoning + control', name: 'Balance ball maze puzzle', sub: 'Tilt a maze to roll a ball home',
      title: 'Solve a ball maze',
      desc: 'The robot holds a ball-maze board. It reads the maze through its camera, then balances and tilts the board to roll the ball to the goal.',
      takes: [{ src: 'static/videos/maze_1.mp4', poster: 'static/videos/maze_1.jpg' },
              { src: 'static/videos/maze_2.mp4', poster: 'static/videos/maze_2.jpg' }]
    },
    {
      id: 'crawl', tag: 'Loco-manipulation', name: 'Crawl and grasp', sub: 'A toy closed off on every side', speed: 4,
      title: 'Crawl under a table to fetch a toy',
      desc: 'The robot has to pick up a plush toy, but every way to it is blocked. It crawls under a table to reach it, picks it up, and places it.',
      takes: [{ src: 'static/videos/crawl.mp4', poster: 'static/videos/crawl.jpg' }]
    },
    {
      id: 'plate', tag: 'Loco-manipulation', name: 'Handheld plate', sub: 'A plate held out by a person', speed: 4,
      title: 'Place onto a handheld plate',
      desc: 'The robot picks up a pill bottle from a bench and sets it down on a plate that a person holds out.',
      takes: [{ src: 'static/videos/moving_plate.mp4', poster: 'static/videos/moving_plate.jpg' }]
    },
    {
      id: 'handover', tag: 'Loco-manipulation', name: 'Fetch and hand over', sub: 'Bring a pill bottle to a person', speed: 4,
      title: 'Find the person, hand it over',
      desc: 'The robot picks up a pill bottle from a bench, finds the person, and brings it to them.',
      takes: [{ src: 'static/videos/handover.mp4', poster: 'static/videos/handover.jpg' }]
    }
  ];

  var $ = function (id) { return document.getElementById(id); };
  var rail = $('sc-rail'), video = $('sc-video'), takesEl = $('sc-takes'), speedEl = $('sc-speed'), badge = $('sc-badge');
  if (!rail || !video) return;
  // speed: each task starts at its own (the three loco-manipulation clips at 4x, the rest at 1x); a take keeps the one chosen
  var state = { task: 0, take: 0, speed: 1, shown: -1, inView: false, userPaused: false };

  function fmt(s) {
    if (!isFinite(s)) return '';
    var m = Math.floor(s / 60), r = Math.round(s % 60);
    if (r === 60) { m += 1; r = 0; }
    return m + ':' + (r < 10 ? '0' : '') + r;
  }

  // the speed in the video's corner, large: a play mark on dark glass at 1x, a fast-forward mark on yellow when faster
  // (as in the highlight reel), then the clip's length
  var ICON_PLAY = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.6v8.8L10.2 6z"/></svg>';
  var ICON_FAST = '<svg viewBox="0 0 18 12" aria-hidden="true"><path d="M1.5 1.6v8.8L8.4 6zM9.3 1.6v8.8L16.2 6z"/></svg>';
  function updateBadge() {
    var d = video.duration, fast = state.speed > 1;
    badge.classList.toggle('is-fast', fast);
    badge.innerHTML = (fast ? ICON_FAST : ICON_PLAY) + '<b class="vb-speed">' + state.speed + '×</b>' +
      (isFinite(d) ? '<span class="vb-len">' + fmt(d) + '</span>' : '');
  }

  TASKS.forEach(function (t, i) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'sc-item';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', i === 0 ? 'true' : 'false');
    b.innerHTML = '<span class="sc-num">' + String(i + 1).padStart(2, '0') + ' / ' + t.tag + '</span>' +
      '<span class="sc-name">' + t.name + '</span><span class="sc-sub">' + t.sub + '</span>';
    b.addEventListener('click', function () { select(i, 0, true); });
    rail.appendChild(b);
  });

  function load(src, poster, play) {
    video.pause();
    video.poster = poster;
    video.src = src;
    video.load();
    video.playbackRate = state.speed;
    if (play) {
      var p = video.play();
      if (p && p.catch) p.catch(function () { /* autoplay refused: the poster and the controls stay */ });
    }
  }

  function setSpeed(v) {
    state.speed = v;
    video.defaultPlaybackRate = v;
    video.playbackRate = v;
    Array.prototype.forEach.call(speedEl.querySelectorAll('button'), function (x) {
      x.setAttribute('aria-pressed', Number(x.dataset.speed) === v ? 'true' : 'false');
    });
    updateBadge();
  }

  function select(i, take, byUser) {
    state.task = i;
    state.take = take;
    var t = TASKS[i];
    if (i !== state.shown) { state.shown = i; setSpeed(t.speed || 1); }
    Array.prototype.forEach.call(rail.children, function (b, k) { b.setAttribute('aria-selected', k === i ? 'true' : 'false'); });
    $('sc-kicker').textContent = String(i + 1).padStart(2, '0') + ' / ' + t.tag;
    $('sc-title').textContent = t.title;
    $('sc-desc').textContent = t.desc;
    takesEl.innerHTML = '';
    if (t.takes.length > 1) {
      t.takes.forEach(function (_, k) {
        var b = document.createElement('button');
        b.type = 'button';
        b.textContent = 'Take ' + (k + 1);
        b.setAttribute('aria-pressed', k === take ? 'true' : 'false');
        b.addEventListener('click', function () { select(i, k, true); });
        takesEl.appendChild(b);
      });
    }
    if (byUser) state.userPaused = false;
    load(t.takes[take].src, t.takes[take].poster, byUser || state.inView);
  }

  speedEl.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-speed]');
    if (b) setSpeed(Number(b.dataset.speed));
  });

  video.addEventListener('loadedmetadata', function () { video.playbackRate = state.speed; updateBadge(); });
  video.addEventListener('ratechange', updateBadge);
  video.addEventListener('pause', function () { if (state.inView && !video.ended) state.userPaused = true; });
  video.addEventListener('play', function () { state.userPaused = false; });

  // play while the section is in view (muted clips may), pause when it leaves
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      state.inView = e.isIntersecting;
      if (e.isIntersecting && !state.userPaused && video.paused) {
        var p = video.play();
        if (p && p.catch) p.catch(function () {});
      } else if (!e.isIntersecting && !video.paused) {
        video.pause();
        state.userPaused = false;
      }
    });
  }, { threshold: 0.35 });
  io.observe(video);

  select(0, 0, false);
})();
