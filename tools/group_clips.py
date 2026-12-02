"""Render the looping clips of the three task-group cards (TRACK, PLAN, FAST) from the pipeline HUD's recorded episodes.

Each clip shows what a task's scene does, not how the robot solves it: the target jumps, slides or wanders (TRACK), the
rooms and passages the robot has to work out (PLAN), the things that move too fast to follow by looking (FAST). Every
sub-clip is replayed from an episode's own MuJoCo model (model.mjb) and its recorded poses (frames.bin, 25 per second of
the playback clock), the way the HUD replays it; doors that open and goals that jump are set from the episode's timeline.

    MUJOCO_GL=egl ~/sprout-sim/.venv/bin/python tools/group_clips.py ~/sprout-sim-hud/episodes [track|plan|fast ...]
    ... tools/group_clips.py EPISODES --probe TR1 [t ...]     stills of one sub-clip (its first, middle and last frames, or
                                                             the times given) in the scratch folder, for framing a camera

Writes static/videos/groups/<group>.mp4 (960x640, H.264, no sound, loops: the end dissolves into the start) with a
poster <group>.jpg (the first frame), and static/data/group_clips.json: for each group, the sub-clips in order with
their task code and name, the span they fill in the montage (seconds; a boundary sits in the middle of its dissolve),
their playback speed and a few words on what changes.
"""
import json
import math
import os
import subprocess
import sys
import tempfile

import mujoco
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(HERE)
OUT_W, OUT_H = 960, 640          # the cards' art is 3:2 (object-fit: cover)
SS = 2                           # rendered at twice the size, then downscaled: clean edges
FPS = 25                         # the episodes' own frame rate: 1x plays every recorded frame
DISSOLVE_S = 0.32                # cross-dissolve between sub-clips (and from the end back to the start)
FOVY = 40                        # the HUD's field of view

# ── the sub-clips ─────────────────────────────────────────────────────────────────────────────────────────────────
# ep: episode id under the HUD's episodes/ folder; t: (from, to) on its playback clock (s); speed: playback speed.
# cam: look (x, y, z: the point looked at, m), dist (m), az (deg: where the camera stands around that point, measured
#   from the robot's forward axis +x toward its left +y, so 0 is in front of the robot and 180 behind it), el (deg above
#   the point). az / el / dist given as (start, end) move linearly over the sub-clip (with eased ends).
#   ease=False moves at a constant rate (the orbit).
# fx: overlays that explain the motion: ('ghost', object) leaves a fading copy where an object (a goal region, a door)
#   was when it jumps or opens; ('trail', object, seconds) draws the path the object took over the last seconds on the
#   table; ('trail3d', object, seconds) a short streak behind a flying object.
# hide: geom names (prefixes) not drawn, e.g. a ceiling the camera would look through.
# floor='light_gray': the floor drawn in the plain light grey of PL1 and PL5 (PL4's rooms have a wood floor; the HUD draws
#   its own light floor for every scene).
CLIPS = {
    'track': [
        dict(code='TR1', name='Teleporting target', what='the target jumps as the hand closes in',
             ep='paper_sweep_4/000_papers-a11_teleport_grasp_s9001_claude', t=(94.4, 97.4), speed=1,
             cam=dict(look=(0.27, 0.03, 0.76), dist=1.42, az=30, el=30), fx=[('ghost', 'target')]),
        dict(code='TR2', name='Moving goal', what='the goal jumps as the object nears it',
             ep='paper_sweep_4/004_papers-a12_moving_goal_s9002_claude', t=(93.7, 96.9), speed=1,
             cam=dict(look=(0.27, 0.0, 0.74), dist=1.42, az=30, el=40), fx=[('ghost', 'goal_0')]),
        dict(code='TR3', name='Wandering target', what='the target drifts along a random path',
             ep='paper_sweep_4/000_papers-a21_moving_capture_s9004_claude', t=(58.6, 64.6), speed=2,
             cam=dict(look=(0.3, 0.0, 0.78), dist=1.25, az=30, el=40), fx=[('trail', 'target', 10.0)]),
        dict(code='TR4', name='Slot wall', what='the target slides through the wall slot',
             ep='paper_sweep_4/009_papers-a22_slot_wall_s9001_claude', t=(73.5, 77.3), speed=1,
             cam=dict(look=(0.27, 0.05, 0.74), dist=1.42, az=34, el=32), fx=[('trail', 'target', 4.0)]),
    ],
    'plan': [
        dict(code='PL1', name='Window and crawl', what='two rooms joined by a window and a crawl hole',
             ep='paper_sweep_4/013_papers-b1_window_crawl_s9006_claude', t=(0.0, 4.6), speed=1,
             cam=dict(look=(-0.4, -0.15, 0.3), dist=5.5, az=(200, 520), el=62, ease=False)),
        dict(code='PL1', name='Window and crawl', what='the robot crawls through the hole',
             ep='paper_sweep_4/013_papers-b1_window_crawl_s9006_claude', t=(566.2, 574.3), speed=3,
             cam=dict(look=(0.45, 1.4, 0.35), dist=3.4, az=-30, el=24)),
        dict(code='PL4', name='Pressure plate', what='two rooms, and the target on a plate holds the door between them open',
             ep='paper_sweep_4/022_papers-b3_pressure_plate_s9002_claude', t=(0.0, 4.0), speed=1,
             cam=dict(look=(-0.3, 0.55, 0.3), dist=5.8, az=(250, 530), el=62, ease=False), floor='light_gray'),
        dict(code='PL5', name='Gesture gates', what='the pose on the sign opens the door',
             ep='paper_sweep_4/025_papers-b4_gesture_gates_s9002_claude', t=(49.0, 52.6), speed=1,
             cam=dict(look=(-2.25, -0.05, 1.05), dist=3.3, az=172, el=14), fx=[('ghost', 'door_1')]),
        dict(code='PL5', name='Gesture gates', what='through the open door, hand still raised',
             ep='paper_sweep_4/025_papers-b4_gesture_gates_s9002_claude', t=(73.5, 83.1), speed=3,
             cam=dict(look=((-2.5, -0.15, 1.0), (-1.2, -0.3, 1.0)), dist=3.4, az=185, el=14)),
    ],
    'fast': [
        dict(code='FA1', name='Conveyor pick', what='items stream past at 20 cm/s',
             ep='group_c_v8/c1_conveyor_pick_v020_s9009', t=(20.0, 22.6), speed=1,
             cam=dict(look=(0.3, 0.0, 0.66), dist=2.1, az=18, el=26)),
        dict(code='FA2', name='Ball maze', what='the ball rolls as the board tilts',
             ep='group_c_v8/c2_ball_maze_s9001_plane', t=(120.4, 123.2), speed=1,
             cam=dict(look=(0.31, 0.0, 0.86), dist=0.85, az=0, el=62)),
        dict(code='FA3', name='Balloon keep-up', what='the balloon keeps coming down',
             ep='group_c_v8/c3_balloon_keepup_s9001_sphere', t=(25.0, 27.6), speed=1,
             cam=dict(look=(0.2, -0.05, 1.1), dist=3.0, az=-40, el=12)),
        dict(code='FA4', name='Paddle return', what='a served ball flies in',
             ep='group_c_v8/c4_paddle_return_L0_s9001', t=(32.9, 35.1), speed=1,
             cam=dict(look=(0.8, 0.0, 0.6), dist=2.7, az=-145, el=28), fx=[('trail3d', 'ball_0', 0.3)]),
        dict(code='FA6', name='Swinging banana', what='the banana swings on its string',
             ep='group_c_v8/c6_banana_swing_wide_s9001', t=(1.4, 4.4), speed=1,
             cam=dict(look=(0.3, 0.03, 0.86), dist=1.75, az=25, el=12)),
    ],
}


# ── replaying an episode ──────────────────────────────────────────────────────────────────────────────────────────
class Episode:
    """One recorded episode: its model, its poses, and the changes its timeline makes to the model (doors that open,
    goal regions that jump), applied for any time on the playback clock."""

    def __init__(self, root, ep_id):
        d = os.path.join(root, ep_id)
        self.ep = json.load(open(os.path.join(d, 'episode.json')))
        fr = self.ep['frames']
        self.hz, nq = fr['hz'], fr['nq']
        self.F = np.fromfile(os.path.join(d, 'frames.bin'), dtype=np.float32).reshape(-1, 1 + nq)
        m = mujoco.MjModel.from_binary_path(os.path.join(d, 'model.mjb'))
        self.m, self.d = m, mujoco.MjData(m)
        m.vis.global_.offwidth = max(m.vis.global_.offwidth, OUT_W * SS)
        m.vis.global_.offheight = max(m.vis.global_.offheight, OUT_H * SS)
        m.vis.global_.fovy = FOVY
        m.vis.quality.offsamples = 8
        # a light, even sky (the model's skybox is a dark gradient) and a brighter headlight, as in the HUD's light theme
        for t_id in range(m.ntex):
            if mujoco.mj_id2name(m, mujoco.mjtObj.mjOBJ_TEXTURE, t_id) == 'skybox':
                a, n = m.tex_adr[t_id], m.tex_width[t_id] * m.tex_height[t_id] * m.tex_nchannel[t_id]
                m.tex_data[a:a + n] = 238
        m.vis.headlight.ambient[:] = [0.42, 0.42, 0.42]
        m.vis.headlight.diffuse[:] = [0.62, 0.62, 0.62]
        self.geom_pos0 = m.geom_pos.copy()
        self.geom_quat0 = m.geom_quat.copy()
        sc = self.ep['scene']
        self.objects = {o['name']: o for o in sc.get('objects', [])}
        self.regions = {r['name']: r for r in sc.get('regions', [])}
        self.gates = {g['name']: g for g in sc.get('gates', [])}
        # timeline changes to static geoms: [(t, geom_id, pos, quat)]
        t0 = self.ep['t0_wall']
        self.changes = []
        for r in self.ep['rows']:
            k = r['kind']
            if k == 'scene/gate' and r.get('geom_id') is not None and r.get('pos') is not None:
                self.changes.append((r['t_wall'] - t0, r['geom_id'], r['pos'], r.get('quat')))
            elif k == 'scene/object_motion' and r.get('object') in self.regions and r.get('state') == 'finished' \
                    and r.get('to') is not None and r.get('trace_kind') in ('finished', 'teleport'):
                g = self.regions[r['object']]['geom_id']
                self.changes.append((r['t_wall'] - t0, g, r['to'], None))
        self.changes.sort(key=lambda c: c[0])

    def light_floor(self):
        """Draw the floor as PL1 and PL5 have it: their 'floor_light_gray' texture (140 grey), not reflective."""
        m = self.m
        g = mujoco.mj_name2id(m, mujoco.mjtObj.mjOBJ_GEOM, 'floor')
        mat = m.geom_matid[g] if g >= 0 else -1
        if mat < 0:
            return
        m.mat_reflectance[mat] = 0.0
        for t_id in m.mat_texid[mat]:
            if t_id >= 0:
                a, n = m.tex_adr[t_id], m.tex_width[t_id] * m.tex_height[t_id] * m.tex_nchannel[t_id]
                m.tex_data[a:a + n] = 140

    def frame_index(self, t):
        return int(min(len(self.F) - 1, max(0, round(t * self.hz))))

    def set_time(self, t):
        m, d = self.m, self.d
        m.geom_pos[:] = self.geom_pos0
        m.geom_quat[:] = self.geom_quat0
        for tc, g, pos, quat in self.changes:
            if tc <= t:
                m.geom_pos[g] = pos
                if quat is not None:
                    m.geom_quat[g] = quat
        d.qpos[:] = self.F[self.frame_index(t), 1:]
        mujoco.mj_forward(m, d)

    def object_geoms(self, name):
        """The geoms that draw an object or a region (for ghosts and trails)."""
        if name in self.objects:
            return list(self.objects[name].get('geom_ids') or [])
        if name in self.regions:
            return [self.regions[name]['geom_id']]
        if name in self.gates:
            return [self.gates[name]['geom_id']]
        return []

    def object_pos(self, name, t):
        """An object's position at time t (its free joint's, or a region's geom position)."""
        if name in self.objects:
            a = self.objects[name]['qpos_adr']
            return self.F[self.frame_index(t), 1 + a: 1 + a + 3].astype(float)
        g = self.regions[name]['geom_id']
        pos = self.geom_pos0[g].copy()
        for tc, gg, p, _ in self.changes:
            if gg == g and tc <= t:
                pos = np.array(p, float)
        return pos

    def jumps(self, name, t_from, t_to, min_m=0.05):
        """Times within [t_from, t_to] at which an object or a region jumped, with where it was just before."""
        out = []
        if name in self.objects:
            a = self.objects[name]['qpos_adr']
            k0, k1 = self.frame_index(t_from), self.frame_index(t_to)
            P = self.F[k0:k1 + 1, 1 + a: 1 + a + 3]
            step = np.linalg.norm(np.diff(P, axis=0), axis=1)
            for i in np.where(step > min_m)[0]:
                out.append(((k0 + i + 1) / self.hz, (k0 + i) / self.hz))
        else:
            g = self.object_geoms(name)[0]
            for tc, gg, _, _ in self.changes:
                if gg == g and t_from <= tc <= t_to:
                    out.append((tc, tc - 1e-3))
        return out


def ease(u):
    return u * u * (3 - 2 * u)


def lerp_spec(v, u):
    if isinstance(v, (tuple, list)) and len(v) == 2 and not isinstance(v[0], (tuple, list)):
        return v[0] + (v[1] - v[0]) * u
    return v


def make_camera(cam, u):
    u = ease(u) if cam.get('ease', True) else u
    c = mujoco.MjvCamera()
    c.type = mujoco.mjtCamera.mjCAMERA_FREE
    look = cam['look']
    if isinstance(look[0], (tuple, list)):
        look = [look[0][i] + (look[1][i] - look[0][i]) * u for i in range(3)]
    c.lookat[:] = look
    c.distance = lerp_spec(cam['dist'], u)
    c.azimuth = lerp_spec(cam['az'], u) + 180.0     # MuJoCo's azimuth is the direction the camera looks toward
    c.elevation = -lerp_spec(cam['el'], u)          # and its elevation is negative when looking down
    return c


class Renderer:
    def __init__(self, ep, hide=()):
        self.ep = ep
        self.r = mujoco.Renderer(ep.m, OUT_H * SS, OUT_W * SS)
        self.opt = mujoco.MjvOption()
        self.opt.geomgroup[1] = 0      # the collision shapes (orange); group 2 holds the robot's visual meshes
        self.opt.geomgroup[3] = 0
        self.hidden = []
        m = ep.m
        if hide:
            for g in range(m.ngeom):
                n = mujoco.mj_id2name(m, mujoco.mjtObj.mjOBJ_GEOM, g) or ''
                if any(n.startswith(h) for h in hide):
                    self.hidden.append(g)

    def _add(self, gtype, size, pos, mat, rgba):
        scn = self.r.scene
        if scn.ngeom >= scn.maxgeom:
            return None
        g = scn.geoms[scn.ngeom]
        mujoco.mjv_initGeom(g, gtype, np.asarray(size, float), np.asarray(pos, float), np.asarray(mat, float).reshape(9),
                            np.asarray(rgba, np.float32))
        scn.ngeom += 1
        return g

    def _connector(self, a, b, width, rgba):
        scn = self.r.scene
        if scn.ngeom >= scn.maxgeom:
            return
        g = scn.geoms[scn.ngeom]
        mujoco.mjv_initGeom(g, mujoco.mjtGeom.mjGEOM_CAPSULE, np.zeros(3), np.zeros(3), np.eye(3).reshape(9),
                            np.asarray(rgba, np.float32))
        mujoco.mjv_connector(g, mujoco.mjtGeom.mjGEOM_CAPSULE, width, np.asarray(a, float), np.asarray(b, float))
        scn.ngeom += 1

    def frame(self, t, cam, fx=(), ghosts=None):
        ep, m = self.ep, self.ep.m
        ep.set_time(t)
        for g in self.hidden:
            m.geom_rgba[g][3] = 0.0
        self.r.update_scene(ep.d, camera=cam, scene_option=self.opt)
        for f in fx:
            if f[0] == 'ghost':
                for (tj, pose_list) in (ghosts or {}).get(f[1], []):
                    age = t - tj
                    if 0 <= age < 1.1:
                        a = 0.55 * (1 - age / 1.1) ** 1.2
                        for gtype, size, pos, mat, rgba in pose_list:
                            self._add(gtype, size, pos, mat, (rgba[0], rgba[1], rgba[2], a))
            elif f[0] == 'trail':
                name, span = f[1], f[2]
                n = int(span * 10)
                z = base_z(ep, name, t)
                pts = [ep.object_pos(name, t - i / 10.0) for i in range(n + 1)]
                for i in range(n):
                    a, b = pts[i].copy(), pts[i + 1].copy()
                    step = np.linalg.norm(a[:2] - b[:2])
                    if step < 1e-4 or step > 0.05:          # standing still, or a jump
                        continue
                    a[2] = b[2] = z
                    self._connector(a, b, 0.0055, (0.86, 0.1, 0.1, 0.85 * (1 - i / n) ** 0.8))
            elif f[0] == 'trail3d':
                name, span = f[1], f[2]
                n = max(2, int(span * ep.hz))
                pts = [ep.object_pos(name, t - i / ep.hz) for i in range(n + 1)]
                for i in range(n):
                    a, b = pts[i], pts[i + 1]
                    step = np.linalg.norm(a - b)
                    if step < 1e-4 or step > 0.6:
                        continue
                    self._connector(a, b, 0.012 * (1 - 0.6 * i / n), (1.0, 0.62, 0.1, 0.7 * (1 - i / n)))
        img = self.r.render()
        return Image.fromarray(img).resize((OUT_W, OUT_H), Image.LANCZOS)


def base_z(ep, name, t):
    """The height of the table under an object (its bottom), for drawing its trail on the table."""
    tbl = ep.ep['scene'].get('table')
    if tbl:
        return tbl['top_z'] + 0.003
    return ep.object_pos(name, t)[2]


def ghost_poses(ep, name, t_from, t_to):
    """For each jump of an object in [t_from, t_to]: the jump's time and how its geoms looked just before it."""
    out = []
    for tj, t_before in ep.jumps(name, t_from, t_to):
        ep.set_time(t_before)
        poses = []
        for g in ep.object_geoms(name):
            poses.append((ep.m.geom_type[g], ep.m.geom_size[g].copy(), ep.d.geom_xpos[g].copy(),
                          ep.d.geom_xmat[g].copy(), ep.m.geom_rgba[g].copy()))
        out.append((tj, poses))
    return out


def clip_frames(root, c, cache):
    """The frames of one sub-clip, as PIL images, in order."""
    if c['ep'] not in cache:
        cache.clear()
        cache[c['ep']] = Episode(root, c['ep'])
    ep = cache[c['ep']]
    if c.get('floor') == 'light_gray':
        ep.light_floor()
    rend = Renderer(ep, c.get('hide', ()))
    t0, t1 = c['t']
    n = max(1, round((t1 - t0) / c['speed'] * FPS))
    fx = c.get('fx', [])
    ghosts = {f[1]: ghost_poses(ep, f[1], t0, t1) for f in fx if f[0] == 'ghost'}
    for i in range(n):
        u = i / max(1, n - 1)
        t = t0 + i / FPS * c['speed']
        yield rend.frame(t, make_camera(c['cam'], u), fx, ghosts)
    rend.r.close()


def n_frames(c):
    return max(1, round((c['t'][1] - c['t'][0]) / c['speed'] * FPS))


def build(root, group, clips, out_dir):
    D = round(DISSOLVE_S * FPS)
    mp4 = os.path.join(out_dir, group + '.mp4')
    enc = subprocess.Popen(
        ['ffmpeg', '-nostdin', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{OUT_W}x{OUT_H}',
         '-r', str(FPS), '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '25', '-pix_fmt', 'yuv420p',
         '-profile:v', 'high', '-movflags', '+faststart', mp4], stdin=subprocess.PIPE)
    written = 0
    head, tail = [], []
    spans = []
    first_frame = None
    cache = {}

    def write(img):
        nonlocal written, first_frame
        if first_frame is None:
            first_frame = img
        enc.stdin.write(np.asarray(img, np.uint8).tobytes())
        written += 1

    last = len(clips) - 1
    for ci, c in enumerate(clips):
        n = n_frames(c)
        if n < 3 * D:
            raise SystemExit(f'{c["code"]}: too short for its dissolves')
        start, new_tail = 0, []
        for j, img in enumerate(clip_frames(root, c, cache)):
            if j < D:
                if ci == 0:
                    head.append(img)            # held back: the end of the montage dissolves into them
                    continue
                if j == D // 2:
                    start = written             # the boundary between two sub-clips: the middle of their dissolve
                write(Image.blend(tail[j], img, (j + 0.5) / D))
                continue
            if j >= n - D:
                if ci < last:
                    new_tail.append(img)        # dissolved into the next sub-clip's first frames
                    continue
                k = j - (n - D)                 # the last sub-clip dissolves into the first one's held frames
                write(Image.blend(img, head[k], (k + 0.5) / D))
                continue
            write(img)
        tail = new_tail
        if ci > 0:
            spans[-1]['end'] = start / FPS
        spans.append(dict(code=c['code'], name=c['name'], start=start / FPS, end=None, speed=c['speed'],
                          what=c['what']))
    spans[-1]['end'] = written / FPS
    enc.stdin.close()
    enc.wait()
    first_frame.save(os.path.join(out_dir, group + '.jpg'), quality=85)
    # a contact sheet for checking: 5 frames per sub-clip span
    sheet_frames = []
    for s in spans:
        for q in np.linspace(0.08, 0.92, 4):
            sheet_frames.append(s['start'] + q * (s['end'] - s['start']))
    for s in spans:
        s['start'], s['end'] = round(s['start'], 2), round(s['end'], 2)
    return spans, written / FPS, mp4, sheet_frames


def contact_sheet(mp4, times, out, cols=4):
    tiles = []
    for t in times:
        p = subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-ss', f'{t:.3f}', '-i', mp4, '-frames:v', '1', '-f',
                            'image2pipe', '-vcodec', 'png', '-'], capture_output=True).stdout
        import io
        tiles.append(Image.open(io.BytesIO(p)).convert('RGB').resize((320, 213), Image.LANCZOS))
    rows = math.ceil(len(tiles) / cols)
    sheet = Image.new('RGB', (cols * 320, rows * 213), 'white')
    for i, im in enumerate(tiles):
        sheet.paste(im, ((i % cols) * 320, (i // cols) * 213))
    sheet.save(out, quality=88)


def main():
    args = sys.argv[1:]
    if not args:
        raise SystemExit(__doc__)
    root = os.path.expanduser(args[0])
    scratch = os.environ.get('GROUP_CLIPS_SCRATCH', os.path.join(tempfile.gettempdir(), 'adlib_group_clips'))
    if '--probe' in args:
        i = args.index('--probe')
        code = args[i + 1]
        times = [float(x) for x in args[i + 2:]]
        base, _, nth = code.partition('.')
        c = [c for g in CLIPS.values() for c in g if c['code'] == base][int(nth or 0)]
        os.makedirs(scratch, exist_ok=True)
        ep = Episode(root, c['ep'])
        if c.get('floor') == 'light_gray':
            ep.light_floor()
        rend = Renderer(ep, c.get('hide', ()))
        t0, t1 = c['t']
        fx = c.get('fx', [])
        ghosts = {f[1]: ghost_poses(ep, f[1], t0, t1) for f in fx if f[0] == 'ghost'}
        times = times or [t0, (t0 + t1) / 2, t1]
        ims = []
        for t in times:
            u = (t - t0) / max(1e-9, t1 - t0)
            ims.append(rend.frame(t, make_camera(c['cam'], min(1, max(0, u))), fx, ghosts))
        sheet = Image.new('RGB', (480 * len(ims), 320), 'white')
        for k, im in enumerate(ims):
            sheet.paste(im.resize((480, 320), Image.LANCZOS), (480 * k, 0))
        out = os.path.join(scratch, f'probe_{code.replace(".", "_")}.jpg')
        sheet.save(out, quality=88)
        print(out)
        return
    groups = [a for a in args[1:] if a in CLIPS] or [g for g in CLIPS if CLIPS[g]]
    out_dir = os.path.join(SITE, 'static', 'videos', 'groups')
    os.makedirs(out_dir, exist_ok=True)
    data_path = os.path.join(SITE, 'static', 'data', 'group_clips.json')
    data = json.load(open(data_path)) if os.path.exists(data_path) else {}
    os.makedirs(scratch, exist_ok=True)
    for g in groups:
        spans, dur, mp4, sheet_t = build(root, g, CLIPS[g], out_dir)
        data[g] = spans
        sheet = os.path.join(scratch, f'sheet_{g}.jpg')
        contact_sheet(mp4, sheet_t, sheet)
        print(f'{g}: {dur:.2f} s, {os.path.getsize(mp4) / 1e6:.2f} MB, sheet {sheet}')
    json.dump({k: data[k] for k in ('track', 'plan', 'fast') if k in data}, open(data_path, 'w'), indent=1)
    print('wrote', data_path)


if __name__ == '__main__':
    main()
