/* The simulated tasks, each replayed in the pipeline HUD (https://dnjsxor999.github.io/sprout-sim-hud) inside the
   page: the HUD runs in an iframe at its own desktop size (1440 x 1080 CSS px, where all of it shows: the world, the
   LLM, the DM, Execute, the motion memory and the time bar) and is scaled to the width of the page. ?embed=1 hides its
   episode picker, Record and Connect; the task list here picks the episode instead. Full screen shows it at its own
   size. A cover keeps the page scrolling until the visitor clicks into the replay.
   Local testing: ?hud=http://127.0.0.1:8792/ points the page at a local copy of the HUD. */
(function () {
  'use strict';

  var HUD = new URLSearchParams(location.search).get('hud') || 'https://dnjsxor999.github.io/sprout-sim-hud/';
  var DESIGN = { w: 1440, h: 1080 };   // the size at which every part of the HUD shows, for every task

  // the paper's tasks (Table I) and, for each, the recorded episode shown here (one per task for now)
  var GROUPS = [
    { name: 'TRACK', what: 'the target or the goal moves while the robot reaches for it', tasks: [
      { code: 'TR1', name: 'Teleporting target', what: 'the target jumps up to three times as a hand closes in',
        ep: 'paper_sweep_4/000_papers-a11_teleport_grasp_s9001_claude' },
      { code: 'TR2', name: 'Moving goal', what: 'the placement goal jumps as the held object nears it',
        ep: 'paper_sweep_4/004_papers-a12_moving_goal_s9002_claude' },
      { code: 'TR3', name: 'Wandering target', what: 'the target drifts along a random path at 2–5 cm/s',
        ep: 'paper_sweep_4/006_papers-a21_moving_capture_s9001_claude' },
      { code: 'TR4', name: 'Slot wall', what: 'the target slides through a wall slot the arm cannot follow',
        ep: 'paper_sweep_4/009_papers-a22_slot_wall_s9001_claude' }
    ] },
    { name: 'PLAN', what: 'the robot has to work out what must happen first', tasks: [
      { code: 'PL1', name: 'Window and crawl', what: 'a crawl hole joins two rooms, and the object must pass a window',
        ep: 'paper_sweep_4/013_papers-b1_window_crawl_s9006_claude' },
      { code: 'PL2', name: 'Blocked goal', what: 'the goal is occupied, on a table too low to reach standing',
        ep: 'paper_sweep_4/015_papers-b2a_clear_goal_s9002_claude' },
      { code: 'PL3', name: 'Blocked target', what: 'a slab rests on the target and has to come off first',
        ep: 'paper_sweep_4/018_papers-b2b_clear_access_s9001_claude' },
      { code: 'PL4', name: 'Pressure plate', what: 'the target holds a door open, and a substitute must replace it',
        ep: 'paper_sweep_4/022_papers-b3_pressure_plate_s9002_claude' },
      { code: 'PL5', name: 'Gesture gates', what: 'two doors open for the body pose drawn on a sign',
        ep: 'paper_sweep_4/025_papers-b4_gesture_gates_s9002_claude' }
    ] },
    { name: 'FAST', what: 'advanced tasks whose targets move too fast to follow by looking', tasks: [
      { code: 'FA1', name: 'Conveyor pick', what: 'a named item among twelve rides a belt at 5–20 cm/s',
        ep: 'group_c_v8/c1_conveyor_pick_v012_s9002' },
      { code: 'FA2', name: 'Ball maze', what: 'a ball is steered to a cup by tilting a hand-held maze',
        ep: 'group_c_v8/c2_ball_maze_s9001_plane' },
      { code: 'FA3', name: 'Balloon keep-up', what: 'a balloon is kept up with a paddle for 60 s',
        ep: 'group_c_v8/c3_balloon_keepup_s9001_sphere' },
      { code: 'FA4', name: 'Paddle return', what: 'at least seven of ten served balls are returned',
        ep: 'group_c_v8/c4_paddle_return_L0_s9001' },
      { code: 'FA5', name: 'Pan toss', what: 'diced pieces are tossed and caught five times',
        ep: 'group_c_v8/c5_pan_toss_s9003' },
      { code: 'FA6', name: 'Swinging banana', what: 'a banana hangs on a string swinging at up to 0.8 m/s',
        ep: 'group_c_v8/c6_banana_swing_wide_s9001' }
    ] }
  ];
  var DEFAULT = 'TR3';

  var $ = function (id) { return document.getElementById(id); };
  var rail = $('hud-rail'), shell = $('hud-shell'), view = $('hud-view'), scaler = $('hud-scaler'), frame = $('hud-frame');
  var cover = $('hud-cover'), loading = $('hud-loading');
  if (!rail || !frame) return;
  var all = [], current = null, armed = false, near = false, leaveTimer = null;

  function hudUrl(t, embed) {
    var q = new URLSearchParams({ episode: t.ep, theme: 'light', skim: '1' });
    if (embed) q.set('embed', '1');
    return HUD + '?' + q.toString();
  }

  // ---- the list of tasks ----
  GROUPS.forEach(function (g) {
    var box = document.createElement('div');
    box.className = 'hud-group';
    box.innerHTML = '<div class="hud-group-h"><b>' + g.name + '</b><span>' + g.what + '</span></div>';
    g.tasks.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'hud-task';
      b.innerHTML = '<span class="code">' + t.code + '</span><span class="nm">' + t.name + '</span>';
      b.addEventListener('click', function () { select(t, true); });
      t.btn = b;
      all.push(t);
      box.appendChild(b);
    });
    rail.appendChild(box);
  });

  function select(t, byUser) {
    current = t;
    all.forEach(function (x) { x.btn.setAttribute('aria-current', x === t ? 'true' : 'false'); });
    $('hud-code').textContent = t.code;
    $('hud-name').textContent = t.name;
    $('hud-what').textContent = t.what;
    $('hud-open').href = hudUrl(t, false);
    $('hud-small-open').href = hudUrl(t, false);
    if ((near || byUser) && window.innerWidth > 860) load();
  }

  function load() {
    if (!current) return;
    var url = hudUrl(current, true);
    if (frame.getAttribute('src') === url) return;
    loading.classList.remove('gone');
    frame.setAttribute('src', url);
    if (!document.fullscreenElement) cover.classList.remove('gone');
  }

  frame.addEventListener('load', function () {
    if (!frame.getAttribute('src')) return;
    setTimeout(function () { loading.classList.add('gone'); }, 900);
  });

  // ---- the HUD at its own size, scaled to the page ----
  function fit() {
    frame.setAttribute('width', DESIGN.w);
    frame.setAttribute('height', DESIGN.h);
    scaler.style.width = DESIGN.w + 'px';
    scaler.style.height = DESIGN.h + 'px';
    var s = view.clientWidth / DESIGN.w;
    scaler.style.transform = 'scale(' + s + ')';
    view.style.height = Math.round(DESIGN.h * s) + 'px';
  }
  window.addEventListener('resize', fit);
  fit();

  // ---- a cover, so that the wheel scrolls the page until the visitor clicks into the replay ----
  cover.addEventListener('click', function () {
    cover.classList.add('gone');
    try { frame.focus(); } catch (e) { /* cross-origin focus may be refused; the click below still lands */ }
  });
  shell.addEventListener('mouseenter', function () { clearTimeout(leaveTimer); });
  shell.addEventListener('mouseleave', function () {
    clearTimeout(leaveTimer);
    leaveTimer = setTimeout(function () { if (!document.fullscreenElement) cover.classList.remove('gone'); }, 1400);
  });

  // ---- full screen ----
  $('hud-fs').addEventListener('click', function () {
    if (document.fullscreenElement) { document.exitFullscreen(); return; }
    if (shell.requestFullscreen) shell.requestFullscreen().catch(function () {
      window.open(hudUrl(current, false), '_blank', 'noopener');
    });
    else window.open(hudUrl(current, false), '_blank', 'noopener');
  });
  document.addEventListener('fullscreenchange', function () {
    var on = document.fullscreenElement === shell;
    cover.classList.toggle('gone', on);
    $('hud-fs').querySelector('span').textContent = on ? 'Exit full screen' : 'Full screen';
    fit();
  });

  // ---- load the replay only when the section comes near (the HUD fetches its engine and a ~20 MB scene) ----
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (e.isIntersecting && !near) { near = true; if (window.innerWidth > 860) load(); }
    });
  }, { rootMargin: '600px 0px' });
  io.observe(shell);

  // ?task=FA6 (or #simulation-FA6) opens the page with that replay selected: a link to share one task
  var want = (new URLSearchParams(location.search).get('task') || (location.hash.match(/^#simulation-(\w+)$/) || [])[1] || DEFAULT).toUpperCase();
  select(all.filter(function (t) { return t.code === want; })[0] || all[0], false);
  $('hud-home').href = HUD;

  // the task chips on the group cards above (data-hud-task="TR1"): pick that replay and bring the HUD into view
  document.addEventListener('click', function (e) {
    var chip = e.target.closest && e.target.closest('[data-hud-task]');
    if (!chip) return;
    var t = all.filter(function (x) { return x.code === chip.getAttribute('data-hud-task'); })[0];
    if (!t) return;
    select(t, true);
    var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    shell.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
  });
})();
