"""Build the simulation highlight reel: the key moment of each of the fifteen tasks, replayed from the pipeline HUD's
recorded episodes and cut together into about a minute and a half (TRACK, then PLAN, then FAST). Where the task cards
show what a scene does, this shows the robot doing the task: the hand that follows a jumping target, the object passed
through the window before the crawl, the slab lifted off the target, the ball steered into the cup.

    MUJOCO_GL=egl ~/sprout-sim/.venv/bin/python tools/sim_highlights.py ~/sprout-sim-hud/episodes
    ... tools/sim_highlights.py EPISODES --probe CODE[.n] [t ...]   stills of one cut (its first, middle and last
                                                                    frames, or the times given), for framing a camera
    ... tools/sim_highlights.py EPISODES --sheet                     stills of every cut, one row each

Writes static/videos/sim_highlights.mp4 (1280x720, 25 fps, H.264, no sound) and its poster sim_highlights.jpg, and
static/data/sim_highlights.json: the reel's chapters (the three groups) and cuts (task code and name, the span each
fills in reel seconds, its playback speed), which static/js/highlights.js reads to name the task and its speed on the
video. Replay, cameras and overlays are those of tools/group_clips.py (see its CLIPS for the camera keys); here a camera
may also follow the robot: look=('robot', dz) looks at the robot's base, smoothed over two seconds, dz above the floor.
"""
import io
import json
import math
import os
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image

import group_clips as gc

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(HERE)
W, H = 1280, 720
FPS = gc.FPS                    # 25, the episodes' own rate: 1x plays every recorded frame
DISSOLVE_S = 0.4                # between two cuts of one group
DIP_S = 0.6                     # between groups, through black
FADE_IN_S, FADE_OUT_S = 0.3, 0.45
POSTER = ('A1', 0, 0.6)         # the poster: this cut (code, nth), this far into it

# group, task code and name, episode, t (from, to) on its playback clock (s), speed, camera, overlays
TRACK, PLAN, FAST = 'TRACK', 'PLAN', 'FAST'
CUTS = [
    # A1: the target jumps aside as the left hand closes in; the hand follows it, grasps and lifts
    dict(group=TRACK, code='A1', name='Teleporting target', ep='paper_sweep_4/000_papers-a11_teleport_grasp_s9001_claude',
         t=(131.0, 141.0), speed=2, cam=dict(look=(0.3, 0.12, 0.68), dist=1.3, az=40, el=24), fx=[('ghost', 'target')]),
    # A2: the goal jumps three times while the held object is carried to it
    dict(group=TRACK, code='A2', name='Moving goal', ep='paper_sweep_4/004_papers-a12_moving_goal_s9002_claude',
         t=(93.6, 103.6), speed=2, cam=dict(look=(0.3, 0.0, 0.64), dist=1.45, az=30, el=34), fx=[('ghost', 'goal_0')]),
    # A3: the target wanders; the reach follows it to the grasp
    dict(group=TRACK, code='A3', name='Wandering target', ep='paper_sweep_4/006_papers-a21_moving_capture_s9001_claude',
         t=(64.0, 74.0), speed=2, cam=dict(look=(0.3, 0.0, 0.68), dist=1.3, az=30, el=28), fx=[('trail', 'target', 8.0)]),
    # A4: the target slides through the slot, out of the right hand's reach; the left hand takes it
    dict(group=TRACK, code='A4', name='Slot wall', ep='paper_sweep_4/009_papers-a22_slot_wall_s9001_claude',
         t=(73.2, 81.2), speed=2, cam=dict(look=(0.3, 0.05, 0.7), dist=1.45, az=34, el=28), fx=[('trail', 'target', 6.0)]),
    dict(group=TRACK, code='A4', name='Slot wall', ep='paper_sweep_4/009_papers-a22_slot_wall_s9001_claude',
         t=(106.0, 122.0), speed=4, cam=dict(look=(0.3, 0.05, 0.7), dist=1.45, az=34, el=28)),
    # B1: the object goes out through the window, the robot crawls through the hole, and takes it up on the far side
    dict(group=PLAN, code='B1', name='Window and crawl', ep='paper_sweep_4/013_papers-b1_window_crawl_s9006_claude',
         t=(156.0, 176.0), speed=4, cam=dict(look=('robot', 1.0), dist=2.2, az=125, el=18)),
    dict(group=PLAN, code='B1', name='Window and crawl', ep='paper_sweep_4/013_papers-b1_window_crawl_s9006_claude',
         t=(564.0, 588.0), speed=6, cam=dict(look=('robot', 0.35), dist=2.8, az=-30, el=24)),
    dict(group=PLAN, code='B1', name='Window and crawl', ep='paper_sweep_4/013_papers-b1_window_crawl_s9006_claude',
         t=(902.0, 920.0), speed=4, cam=dict(look=('robot', 0.8), dist=2.4, az=-40, el=24)),
    # B2: the blocker is carried off the goal; then, kneeling, the target is set down on the low goal
    dict(group=PLAN, code='B2', name='Blocked goal', ep='paper_sweep_4/015_papers-b2a_clear_goal_s9002_claude',
         t=(356.0, 376.0), speed=4, cam=dict(look=('robot', 0.7), dist=2.4, az=-40, el=28)),
    dict(group=PLAN, code='B2', name='Blocked goal', ep='paper_sweep_4/015_papers-b2a_clear_goal_s9002_claude',
         t=(1215.0, 1255.0), speed=8, cam=dict(look=('robot', 0.5), dist=2.3, az=-40, el=28)),
    # B3: the slab comes off the target, then the target is taken
    dict(group=PLAN, code='B3', name='Blocked target', ep='paper_sweep_4/018_papers-b2b_clear_access_s9001_claude',
         t=(231.0, 255.0), speed=4, cam=dict(look=('robot', 0.7), dist=2.2, az=-40, el=28)),
    dict(group=PLAN, code='B3', name='Blocked target', ep='paper_sweep_4/018_papers-b2b_clear_access_s9001_claude',
         t=(286.0, 297.6), speed=2, cam=dict(look=('robot', 0.7), dist=2.2, az=-40, el=28)),
    # B4: a block goes onto the plate beside the target, so the target can come off without the door closing
    dict(group=PLAN, code='B4', name='Pressure plate', ep='paper_sweep_4/022_papers-b3_pressure_plate_s9002_claude',
         t=(540.0, 560.0), speed=4, cam=dict(look=('robot', 0.75), dist=1.8, az=140, el=28), floor='light_gray'),
    dict(group=PLAN, code='B4', name='Pressure plate', ep='paper_sweep_4/022_papers-b3_pressure_plate_s9002_claude',
         t=(595.0, 611.0), speed=4, cam=dict(look=('robot', 0.75), dist=1.8, az=140, el=28), floor='light_gray'),
    # B5: the pose on the sign opens the door; the robot walks through with its hand still raised
    dict(group=PLAN, code='B5', name='Gesture gates', ep='paper_sweep_4/025_papers-b4_gesture_gates_s9002_claude',
         t=(47.0, 55.0), speed=2, cam=dict(look=(-2.25, -0.05, 1.05), dist=3.6, az=172, el=14), fx=[('ghost', 'door_1')]),
    dict(group=PLAN, code='B5', name='Gesture gates', ep='paper_sweep_4/025_papers-b4_gesture_gates_s9002_claude',
         t=(72.0, 90.0), speed=4, cam=dict(look=((-2.5, -0.15, 1.0), (-1.0, -0.3, 1.0)), dist=3.6, az=185, el=14)),
    # C1: the named item rides the belt; the hand snatches it as it passes
    dict(group=FAST, code='C1', name='Conveyor pick', ep='group_c_v8/c1_conveyor_pick_v012_s9002',
         t=(106.0, 111.3), speed=1, cam=dict(look=(0.3, 0.0, 0.7), dist=1.7, az=18, el=24)),
    # C2: the board tilts; the ball rolls through the maze, down the last lane and into the cup
    dict(group=FAST, code='C2', name='Ball maze', ep='group_c_v8/c2_ball_maze_s9001_plane',
         t=(120.0, 133.0), speed=3, cam=dict(look=(0.31, 0.0, 0.84), dist=0.62, az=0, el=64)),
    dict(group=FAST, code='C2', name='Ball maze', ep='group_c_v8/c2_ball_maze_s9001_plane',
         t=(142.0, 148.0), speed=2, cam=dict(look=(0.31, 0.0, 0.84), dist=0.62, az=0, el=64)),
    dict(group=FAST, code='C2', name='Ball maze', ep='group_c_v8/c2_ball_maze_s9001_plane',
         t=(161.8, 165.4), speed=1, cam=dict(look=(0.31, 0.0, 0.84), dist=0.62, az=0, el=64)),
    # C3: the paddle keeps the balloon up
    dict(group=FAST, code='C3', name='Balloon keep-up', ep='group_c_v8/c3_balloon_keepup_s9001_sphere',
         t=(31.0, 36.0), speed=1, cam=dict(look=(0.2, -0.05, 1.15), dist=2.4, az=-40, el=12)),
    # C4: a served ball is returned over the net
    dict(group=FAST, code='C4', name='Paddle return', ep='group_c_v8/c4_paddle_return_L0_s9001',
         t=(32.8, 36.8), speed=1, cam=dict(look=(0.6, -0.1, 0.8), dist=2.2, az=-150, el=22), fx=[('trail3d', 'ball_0', 0.3)]),
    # C5: the pieces are tossed and caught in the pan
    dict(group=FAST, code='C5', name='Pan toss', ep='group_c_v8/c5_pan_toss_s9003',
         t=(27.4, 33.0), speed=1, cam=dict(look=(0.3, -0.05, 0.95), dist=1.45, az=-60, el=32)),
    # C6: the banana swings on its string; the hand meets it at the end of a swing
    dict(group=FAST, code='C6', name='Swinging banana', ep='group_c_v8/c6_banana_swing_wide_s9001',
         t=(26.4, 32.4), speed=1, cam=dict(look=(0.3, 0.03, 0.9), dist=1.5, az=25, el=12)),
]


def robot_point(ep, t, dz, win=1.0):
    """The robot's base (its floating joint), averaged over t +- win seconds so that the camera does not sway with the
    gait, at height dz above the floor."""
    k0, k1 = ep.frame_index(t - win), ep.frame_index(t + win)
    x, y = ep.F[k0:k1 + 1, 1:3].mean(axis=0)
    return (float(x), float(y), dz)


def camera(ep, cam, u, t):
    look = cam['look']
    if isinstance(look, (tuple, list)) and look and look[0] == 'robot':
        cam = dict(cam, look=robot_point(ep, t, look[1]))
    return gc.make_camera(cam, u)


def n_frames(c):
    return max(1, round((c['t'][1] - c['t'][0]) / c['speed'] * FPS))


def cut_frames(root, c, cache, times=None):
    """The frames of one cut (or of the given times only), as PIL images."""
    if c['ep'] not in cache:
        cache.clear()
        cache[c['ep']] = gc.Episode(root, c['ep'])
    ep = cache[c['ep']]
    if c.get('floor') == 'light_gray':
        ep.light_floor()
    rend = gc.Renderer(ep, c.get('hide', ()))
    t0, t1 = c['t']
    fx = c.get('fx', [])
    ghosts = {f[1]: gc.ghost_poses(ep, f[1], t0, t1) for f in fx if f[0] == 'ghost'}
    if times is None:
        n = n_frames(c)
        times = [t0 + i / FPS * c['speed'] for i in range(n)]
    for t in times:
        u = min(1.0, max(0.0, (t - t0) / max(1e-9, t1 - t0)))
        yield rend.frame(t, camera(ep, c['cam'], u, t), fx, ghosts)
    rend.r.close()


def find(code):
    base, _, nth = code.partition('.')
    return [c for c in CUTS if c['code'] == base][int(nth or 0)]


def black(img, a):
    """img darkened toward black: a = 1 keeps it, 0 is black."""
    return Image.blend(Image.new('RGB', img.size), img, max(0.0, min(1.0, a)))


def build(root, out_mp4):
    Dd, Dp = round(DISSOLVE_S * FPS), round(DIP_S * FPS)
    Fi, Fo = round(FADE_IN_S * FPS), round(FADE_OUT_S * FPS)
    enc = subprocess.Popen(
        ['ffmpeg', '-nostdin', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS),
         '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-pix_fmt', 'yuv420p', '-profile:v', 'high',
         '-movflags', '+faststart', out_mp4], stdin=subprocess.PIPE)
    written, tail, spans, cache = 0, [], [], {}
    poster = None

    def write(img):
        nonlocal written
        enc.stdin.write(np.asarray(img, np.uint8).tobytes())
        written += 1

    last = len(CUTS) - 1
    for ci, c in enumerate(CUTS):
        n = n_frames(c)
        nxt = CUTS[ci + 1] if ci < last else None
        D_in = 0 if ci == 0 else (Dd if CUTS[ci - 1]['group'] == c['group'] else Dp)
        D_out = 0 if nxt is None else (Dd if nxt['group'] == c['group'] else Dp)
        if n < D_in + D_out + 5:
            raise SystemExit(f'{c["code"]} {c["t"]}: too short for its transitions')
        start, new_tail = None, []
        for j, img in enumerate(cut_frames(root, c, cache)):
            if POSTER[0] == c['code'] and sum(1 for x in CUTS[:ci] if x['code'] == c['code']) == POSTER[1] \
                    and j == int(POSTER[2] * n):
                poster = img
            if ci == 0 and j < Fi:
                img = black(img, (j + 0.5) / Fi)
            if j < D_in:
                a = (j + 0.5) / D_in
                if D_in == Dd:                                  # a dissolve from the cut before
                    out = Image.blend(tail[j], img, a)
                else:                                           # a dip: the cut before fades out, this one in
                    out = black(tail[j], 1 - 2 * a) if a < 0.5 else black(img, 2 * a - 1)
                if j == D_in // 2:
                    start = written                             # the boundary: the middle of the transition
                write(out)
                continue
            if start is None:
                start = written
            if D_out and j >= n - D_out:
                new_tail.append(img)                            # blended into the next cut's first frames
                continue
            if ci == last and j >= n - Fo:
                img = black(img, (n - j - 0.5) / Fo)
            write(img)
        tail = new_tail
        if spans:
            spans[-1]['end'] = start / FPS
        spans.append(dict(group=c['group'], code=c['code'], name=c['name'], start=start / FPS, end=None, speed=c['speed']))
        print(f'  {c["code"]} {c["t"][0]:.1f}-{c["t"][1]:.1f} s x{c["speed"]}: {n / FPS:.2f} s', flush=True)
    spans[-1]['end'] = written / FPS
    enc.stdin.close()
    enc.wait()
    return spans, written / FPS, poster


def sheet(images, cols, w=400):
    h = round(w * H / W)
    rows = math.ceil(len(images) / cols)
    out = Image.new('RGB', (cols * w, rows * h), 'white')
    for i, im in enumerate(images):
        out.paste(im.resize((w, h), Image.LANCZOS), ((i % cols) * w, (i // cols) * h))
    return out


def main():
    args = sys.argv[1:]
    if not args:
        raise SystemExit(__doc__)
    root = os.path.expanduser(args[0])
    scratch = os.environ.get('SIM_REEL_SCRATCH', os.path.join(tempfile.gettempdir(), 'adlib_sim_reel'))
    gc.OUT_W, gc.OUT_H = W, H
    if '--probe' in args or '--sheet' in args:
        gc.OUT_W, gc.OUT_H, gc.SS = 640, 360, 1           # small stills are enough to frame a camera
        os.makedirs(scratch, exist_ok=True)
        if '--probe' in args:
            i = args.index('--probe')
            codes = [args[i + 1]]
            times = [float(x) for x in args[i + 2:]]
        else:
            codes = []
            for c in CUTS:
                k = sum(1 for x in codes if x.split('.')[0] == c['code'])
                codes.append(f'{c["code"]}.{k}')
            times = []
        ims, cache = [], {}
        for code in codes:
            c = find(code)
            t0, t1 = c['t']
            ts = times or [t0 + q * (t1 - t0) for q in (0.04, 0.35, 0.65, 0.96)]
            ims += list(cut_frames(root, c, cache, ts))
        out = os.path.join(scratch, 'probe_%s.jpg' % ('all' if len(codes) > 1 else codes[0].replace('.', '_')))
        sheet(ims, len(ims) // len(codes)).save(out, quality=86)
        print(out)
        return
    out_mp4 = os.path.join(SITE, 'static', 'videos', 'sim_highlights.mp4')
    spans, dur, poster = build(root, out_mp4)
    poster.save(os.path.join(SITE, 'static', 'videos', 'sim_highlights.jpg'), quality=86)
    chapters = []
    for s in spans:
        s['start'], s['end'] = round(s['start'], 2), round(s['end'], 2)
        if not chapters or chapters[-1]['name'] != s['group']:
            chapters.append(dict(name=s['group'], start=s['start'], end=s['end']))
        chapters[-1]['end'] = s['end']
    cuts = [dict(task=s['code'], name=s['name'], start=s['start'], end=s['end'], speed=s['speed']) for s in spans]
    data = dict(duration=round(dur, 2), chapters=chapters, cuts=cuts)
    json.dump(data, open(os.path.join(SITE, 'static', 'data', 'sim_highlights.json'), 'w'), indent=1)
    print(f'sim_highlights.mp4: {dur:.1f} s, {os.path.getsize(out_mp4) / 1e6:.1f} MB; ' +
          ', '.join(f'{c["name"]} {c["start"]:.1f}-{c["end"]:.1f}' for c in chapters))
    # a contact sheet for checking: the middle of every cut
    ims = []
    for s in cuts:
        t = (s['start'] + s['end']) / 2
        p = subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-ss', f'{t:.3f}', '-i', out_mp4, '-frames:v', '1',
                            '-f', 'image2pipe', '-vcodec', 'png', '-'], capture_output=True).stdout
        ims.append(Image.open(io.BytesIO(p)).convert('RGB'))
    os.makedirs(scratch, exist_ok=True)
    sheet(ims, 5).save(os.path.join(scratch, 'sheet_sim_reel.jpg'), quality=86)
    print('sheet', os.path.join(scratch, 'sheet_sim_reel.jpg'))


if __name__ == '__main__':
    main()
