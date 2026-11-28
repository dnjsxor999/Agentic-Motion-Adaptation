# ADLIB project page

The project page of *ADLIB: Agentic Motion Execution with On-Demand Reasoning for Humanoid Loco-Manipulation*
(Georgia Institute of Technology). A static site: no build step, any static host serves it as it is.

Sections, top to bottom:

1. **Title, authors, links** (Paper and GitHub marked *coming soon*).
2. **ADLIB on a real humanoid**: five tasks in a list, the selected one's video beside it (two takes for the banana and
   the ball maze), with a playback-speed switch (the three loco-manipulation clips start at 2×, the others at 1×). The
   clips are muted, so they start on their own when in view.
3. **Overview**: three sentences.
4. **Method**: Figure 1 (window-and-crawl variant), animated in eight steps (~53 s, looping; `PACE` in `method.js`
   sets the speed) in the style of the pipeline HUD: the acting block lights up, messages travel the arrows as dots,
   the Edit panel's confidence and curve draw themselves, the Watch panel re-edits, and a playhead runs the timeline of
   the recorded A3 episode in sync. The **Animation** switch turns it off: the figure as in the paper.
5. **Edit**: a canvas replays the recorded A3 reach at its real speed: the motion as stored, the DM's edit, the five
   re-edits that follow the moving object, and the catch.
6. **Playable sim tasks in changing scenes**: three cards introduce the task groups (TRACK, PLAN, FAST: what changes,
   the tasks; a task's chip opens its replay), then the pipeline HUD (`dnjsxor999.github.io/sprout-sim-hud`) embedded
   with `?embed=1` (no episode picker, Record or Connect), scaled to the page, with the paper's tasks in a list beside it
   (TRACK A1-A4, PLAN B1 and B3-B5, FAST C1-C6; B2 has no recorded replay yet), and a note that no privileged
   information is used.
7. **Results**: the problem, then three findings, each a takeaway above a chart: task success (Table I: all 150
   episodes, or per task by group, warm or cold baselines), silent re-editing and the two ablations (Table IV), and
   anticipation against target speed (Fig. 4). Charts grow in when scrolled into view, have tooltips, and a table view.
8. **Citation**: coming soon.

## Files

```
index.html                  the page
static/css/style.css        all styles (tokens on :root: the HUD's actor colours, Sprout's yellow)
static/js/main.js           top bar, section links, PDF viewer and BibTeX copy (from the template), fade-in
static/js/showcase.js       the real-robot videos: TASKS at the top of the file (names, texts, files)
static/js/method.js         the figure's animation: STEPS at the top (what lights, what travels, the captions)
static/js/edit.js           the Edit demo (canvas)
static/js/hud.js            the HUD embed: GROUPS at the top (task names and the episode shown for each)
static/js/results.js        the Results charts (SVG, no library), drawn from static/data/results.json
static/figure/method.svg    the figure (built by ADLIB-figures/src/site_figure.py) and its pictures (img/)
static/data/edit_demo.json  the recorded reach for the Edit demo (built by tools/edit_demo_data.py)
static/data/results.json    the numbers of Table I, Table IV and Fig. 4 (built by tools/results_data.py)
static/videos/              the clips (H.264, no sound) and their posters (built by tools/encode_videos.sh)
static/images/              favicon, og.png (the link preview, built from tools/og.html), tasks/ (the group cards:
                            A4 rendered from its replay with MuJoCo, B1 and C6 from the paper's figures/sim)
tools/                      the scripts that build the above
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

The repository is `github.com/dnjsxor999/Agentic-Motion-Execution`, branch `main`.

1. Repository **Settings → Pages → Build and deployment → Source: Deploy from a branch, Branch: `main`, folder `/ (root)`**.
   The page is then at `https://dnjsxor999.github.io/Agentic-Motion-Execution/`, about a minute after each push.
2. The link preview (`og:url`, `og:image`, `twitter:image` in `index.html`) uses that full address, since social sites
   ignore relative ones. GitHub Pages does not redirect a renamed repository's old address: if the repository is
   renamed (or the page gets its own domain), change those three tags, and rename before the link is shared.

The HUD's embed mode (`?embed=1`) lives in the sprout-sim-hud repository (index.html and styles.css); the live HUD must
have it for the embedded replays to hide the picker, Record and Connect.

## Change things

* **A task's replay**: `static/js/hud.js`, `GROUPS` → `ep` is the episode id as in the HUD's `episodes/index.json`.
* **Videos**: `tools/encode_videos.sh <folder> [name ...]` (the list of clips, poster times and end times is in the
  script; the moving plate ends at 2:08 and the hand-over at 1:57); the texts and starting speeds are in
  `static/js/showcase.js`.
* **The results**: when the paper's tables change, `python3 tools/results_data.py /path/to/the/paper` rewrites
  `static/data/results.json` (it checks Table I's printed rates against its counts); the takeaways are in `index.html`
  and the per-group notes in `GROUP_NOTE` at the top of `static/js/results.js`.
* **The figure**: rebuild it in ADLIB-figures (`.venv/bin/python src/site_figure.py /path/to/ADLIB-website`); its ids
  stay the same, so the animation keeps working.
* **Paper and code links**: in `index.html`, replace a `pill pill-soon` span by a link, e.g.
  `<a class="pill" href="https://arxiv.org/abs/..."> ... Paper</a>`; the template's PDF viewer is kept
  (`openPDF('static/pdfs/paper.pdf', 'ADLIB')`).

## Credits

Built on the [paper-template](https://github.com/seemandhar/paper-template) by Seemandhar Jain, licensed under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) (see LICENSE); this page is shared under the same
license. Layout ideas from the Agent-as-Policy and MeMoREval project pages.
