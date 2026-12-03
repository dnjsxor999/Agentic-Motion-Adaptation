# ADLIB project page

The project page of *ADLIB: Agentic Motion Adaptation on Demand for Humanoid Loco-Manipulation with Improvised Behaviors*
(Georgia Institute of Technology and Neuromeka). A static site: no build step, any static host serves it as it is.

Sections, top to bottom:

1. **Title, authors, links**: the title with the letters of ADLIB in bold, the paper's author list and affiliations,
   and the links: **Paper (PDF)** (`static/pdfs/adlib-arxiv.pdf`), **arXiv** (the same PDF until the arXiv page is
   up) and GitHub (*coming soon*).
2. **Highlights**: a one-minute reel cut from the real-robot clips (the ball maze, its third take shown whole; the
   banana snatch; the crawl; the handheld plate), muted and playing while in view, with a speed badge burned in (×2 on
   yellow where sped up, ×1 where real time) and a chapter bar below it (one tab per task: a click jumps there).
3. **Videos of ADLIB on real hardware (Sprout Humanoid)**: five tasks in a list, the selected one's video beside it (two
   takes for the banana and the ball maze, each starting where the run does), with a playback-speed switch (the three
   loco-manipulation clips start at 4×, the others at 1×) and the speed in large type in the video's corner. The clips
   are muted, so they start on their own when in view.
4. **Overview**: three sentences, then the figure's three blocks in a line each, in their colours (LA: decides what;
   DM: decides how, Edit and Watch; Execute: the robot's controllers), each with a short key to the figure's own terms
   and marks for that block (a_k = (m, b, h), I_t and G_t, Ground and confidence, as stored / edited, carry on /
   re-edit / rethink, x_t, kept on success), taken from the paper's caption of the figure.
5. **System**: the paper's Figure 2 (ADLIB-figures paper_figure.configure: the Language Agent (LA), the DM that decides
   how and when, Edit and Watch tagged how and when, the edited motion from Edit to Execute), animated in eight steps
   (~53 s, looping; `PACE` in `method.js` sets the speed) in the style of the pipeline HUD: the acting block lights up,
   messages travel the arrows as dots, the Edit panel's confidence and curve draw themselves, the Watch panel re-edits,
   the last step shows the on-demand calls (a hint from Ground, a rethink from Watch), and a playhead runs the timeline
   of the recorded TR3 episode in sync. The **Animation** switch turns it off: the figure as in the paper.
6. **Edit**: a small copy of the figure with the DM's Edit and Watch panels lit and a zoom from them to a canvas that
   replays the recorded TR3 reach at its real speed: the motion as stored, the DM's edit, the five re-edits that follow
   the moving object, and the catch.
7. **Sim tasks in changing scenes**: the sim highlights first (43 s, replayed from the HUD's episodes: TR3 and TR2,
   then FA1-FA6 in one flow, with the task and its speed named on the video), then three cards introduce the task
   groups (TRACK, PLAN, FAST: a looping clip of what changes in their scenes, with the task on screen named in the
   corner and its chip lit; what changes; the tasks, whose chips open their replays), a note that no privileged
   information is used, then the pipeline HUD
   (`dnjsxor999.github.io/sprout-sim-hud`) embedded with `?embed=1` (no episode picker, Record or Connect), scaled to the
   page, with the paper's tasks in a list beside it (TRACK TR1-TR4, PLAN PL1-PL5, FAST FA1-FA6, the paper's codes).
8. **Results**: the problem, then three findings, each a one-line takeaway, its chart, then a short explanation: task
   success (Table I: all 150 episodes, or per task by group, warm or cold baselines), silent re-editing and the two
   ablations (Table IV), and anticipation against target speed (the target-speed figure: capture, and the lag at closure as mean ± SD). Charts grow in when scrolled into view, have
   tooltips, and a table view.
9. **Citation**: coming soon.

## Files

```
index.html                  the page
static/css/style.css        all styles (tokens on :root: the HUD's actor colours, Sprout's yellow)
static/js/main.js           top bar, section links, PDF viewer and BibTeX copy (from the template), fade-in
static/js/highlights.js     both highlight reels: play while in view, the chapter bar, the speed (and task) on screen
static/js/showcase.js       the real-robot videos: TASKS at the top of the file (names, texts, files)
static/js/method.js         the figure's animation: STEPS at the top (what lights, what travels, the captions)
static/js/edit.js           the Edit demo (canvas), and the small copy of the figure above it
static/js/hud.js            the HUD embed: GROUPS at the top (task names and the episode shown for each)
static/js/groups.js         the task-group cards' clips: play while in view, name the task on screen, light its chip
static/js/results.js        the Results charts (SVG, no library), drawn from static/data/results.json
static/figure/method.svg    the figure (built by ADLIB-figures/src/site_figure.py) and its pictures (img/)
static/data/edit_demo.json  the recorded reach for the Edit demo (built by tools/edit_demo_data.py)
static/data/results.json    the numbers of Table I, Table IV and the target-speed figure (built by tools/results_data.py)
static/data/highlights.json the reel's chapters and cuts, in reel seconds (built by tools/make_highlights.py)
static/data/sim_highlights.json  the sim reel's cuts: task, span, speed (built by tools/sim_highlights.py)
static/data/group_clips.json  the cards' clips: which task is on screen when (built by tools/group_clips.py)
static/videos/              the real-robot clips (H.264, no sound) and their posters (built by tools/encode_videos.sh),
                            highlights.mp4 (tools/make_highlights.py), groups/ (the cards' clips, tools/group_clips.py),
                            sim_highlights.mp4 (the sim reel, tools/sim_highlights.py)
static/images/              favicon, og.png (the link preview, built from tools/og.html)
tools/                      the scripts that build the above (tools/reel/: the reel's speed badges)
```

## Preview locally

```bash
python3 -m http.server 8793          # then open http://127.0.0.1:8793/
```

The page fetches its figure and data, so open it through a server, not as a file. The embedded HUD comes from
`https://dnjsxor999.github.io/sprout-sim-hud/`; to try a local copy of the HUD instead, serve it
(`python3 scripts/serve.py 8792` in sprout-sim-hud) and open `http://127.0.0.1:8793/?hud=http://127.0.0.1:8792/`.
`?method_t=6.3` (figure seconds, before `PACE`) and `?edit_t=62` freeze the two animations at a time, for checking a
frame; `?method=paper` opens the figure with its animation off.

## Deploy (GitHub Pages)

The repository is `github.com/dnjsxor999/Agentic-Motion-Adaptation`, branch `main`.

1. Repository **Settings → Pages → Build and deployment → Source: Deploy from a branch, Branch: `main`, folder `/ (root)`**.
   The page is then at `https://dnjsxor999.github.io/Agentic-Motion-Adaptation/`, about a minute after each push.
2. The link preview (`og:url`, `og:image`, `twitter:image` in `index.html`) uses that full address, since social sites
   ignore relative ones. GitHub Pages does not redirect a renamed repository's old address: if the repository is
   renamed (or the page gets its own domain), change those three tags, and rename before the link is shared.

The HUD's embed mode (`?embed=1`) lives in the sprout-sim-hud repository (index.html and styles.css); the live HUD must
have it for the embedded replays to hide the picker, Record and Connect.

## Change things

* **A task's replay**: `static/js/hud.js`, `GROUPS` → `ep` is the episode id as in the HUD's `episodes/index.json`.
* **The highlight reel**: `python3 tools/make_highlights.py [/path/to/Agentic_Motion_Control_Real_Exps]`. Its cuts
  (task, file, in, out, speed) are in `CUTS` at the top; the reel, its poster and the chapters are rebuilt together.
* **The cards' clips**: `MUJOCO_GL=egl ~/sprout-sim/.venv/bin/python tools/group_clips.py ~/sprout-sim-hud/episodes`
  renders them from the HUD's recorded episodes (the list of sub-clips is at the top of the script).
* **The sim reel**: `MUJOCO_GL=egl ~/sprout-sim/.venv/bin/python tools/sim_highlights.py ~/sprout-sim-hud/episodes`
  renders it from the same episodes. Its cuts (task, episode, times, speed, camera) are in `CUTS` at the top; `--sheet`
  renders stills of every cut, and `--probe TR3` of one, for framing a camera.
* **Videos**: `tools/encode_videos.sh <folder> [name ...]` (the list of clips with their start, poster and end times
  is in the script: the banana's takes start at 0:28 and 1:25 of the recordings, the maze's at 1:50 and 1:58; the
  handheld plate ends at 2:08 and the hand-over at 1:57); the texts and starting speeds are in `static/js/showcase.js`.
* **The results**: when the paper's tables change, `python3 tools/results_data.py /path/to/the/paper` rewrites
  `static/data/results.json` (it checks Table I's printed rates against its counts); the takeaways are in `index.html`
  and the per-group notes in `GROUP_NOTE` at the top of `static/js/results.js`.
* **The figure**: rebuild it in ADLIB-figures (`.venv/bin/python src/site_figure.py /path/to/ADLIB-website`); its ids
  stay the same, so the animation keeps working.
* **Paper and code links**: in `index.html`, the hero's `links`. The arXiv button points at the PDF for now: set its
  `href` to `https://arxiv.org/abs/...` when the page is up. For the code, replace the GitHub `pill pill-soon` span by a
  link (`<a class="pill pill-dark" href="..."> ... GitHub</a>`). A newer PDF replaces `static/pdfs/adlib-arxiv.pdf`. The
  template's PDF viewer is kept (`openPDF('static/pdfs/adlib-arxiv.pdf', 'ADLIB')`) but not used.

## Credits

Built on the [paper-template](https://github.com/seemandhar/paper-template) by Seemandhar Jain, licensed under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) (see LICENSE); this page is shared under the same
license. Layout ideas from the Agent-as-Policy and MeMoREval project pages.
