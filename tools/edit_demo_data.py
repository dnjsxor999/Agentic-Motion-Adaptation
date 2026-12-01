"""Data for the Edit section's demo: one reach of the TR3 wandering-target episode (seed 9001), as the DM edited it and
re-edited it while the object kept moving. Everything is from the recorded episode:

  * per frame (25 Hz, the replay clock) from just before the edit to the end of the reach: the object's centre and the
    right gripper's end-effector site (forward kinematics of the recorded qpos with the episode's own MuJoCo model);
  * per plan (the edit and the five re-edits): its time, the motion's curve as stored ("ghost") and as edited, its
    control points and their roles;
  * the re-edits' "object moved" distances, the gripper's close and the end of the reach.

    MUJOCO_GL=egl ~/sprout-sim/.venv/bin/python tools/edit_demo_data.py [episode dir]

(any Python with mujoco and numpy; the episode dir defaults to the TR3 episode in a sprout-sim-hud checkout in ~).

Writes static/data/edit_demo.json (world frame: x forward of the robot, y to its left, z up; metres, seconds).
"""
import json
import os
import sys

import mujoco
import numpy as np

EP = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/sprout-sim-hud/episodes/paper_sweep_4/'
                                                              '006_papers-a21_moving_capture_s9001_claude')
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'static', 'data', 'edit_demo.json')
MOTION = 'reach_across_right'


def r(v, k=4):
    return [round(float(x), k) for x in v]


def main():
    ep = json.load(open(os.path.join(EP, 'episode.json')))
    t0 = ep['t0_wall']
    nq = ep['frames']['nq']
    hz = ep['frames']['hz']
    F = np.fromfile(os.path.join(EP, 'frames.bin'), dtype=np.float32).reshape(-1, 1 + nq)
    play = lambda row: row['t_wall'] - t0  # noqa: E731
    rows = ep['rows']
    trace = [x for x in rows if x.get('kind') == 'research/jev_trace']
    plans = [x for x in trace if x.get('trace_kind') == 'plan' and x.get('motion') == MOTION]
    reedits = [x for x in trace if x.get('trace_kind') == 'reedit']
    close = [play(x) for x in trace if x.get('trace_kind') == 'close' and x.get('motion') == MOTION][0]
    run_end = [play(x) for x in trace if x.get('trace_kind') == 'run_end' and x.get('motion') == MOTION][0]
    t_a, t_b = play(plans[0]) - 0.6, run_end + 0.4

    m = mujoco.MjModel.from_binary_path(os.path.join(EP, 'model.mjb'))
    d = mujoco.MjData(m)
    site = mujoco.mj_name2id(m, mujoco.mjtObj.mjOBJ_SITE, 'right_ee_site')
    frames = []
    for i in range(int(t_a * hz), int(t_b * hz) + 1):
        d.qpos[:] = F[i, 1:]
        mujoco.mj_kinematics(m, d)
        frames.append({'t': round(i / hz, 3), 'obj': r(F[i, 1 + 36:1 + 39]), 'hand': r(d.site_xpos[site])})

    out = {
        'source': 'sprout-sim-hud episodes/paper_sweep_4/006_papers-a21_moving_capture_s9001_claude (TR3, seed 9001)',
        'motion': MOTION, 'hz': hz, 'table': ep['scene']['table'],
        'object': {'radius': ep['scene']['objects'][0]['size'][0], 'half_height': ep['scene']['objects'][0]['size'][1]},
        'close': round(close, 3), 'run_end': round(run_end, 3),
        'plans': [{'t': round(play(p), 3), 'reedit': bool(p.get('reedit')), 'ghost': [r(q) for q in p['ghost']],
                   'edited': [r(q) for q in p['edited']], 'points': [r(q) for q in p['points']], 'roles': p['roles']}
                  for p in plans],
        'reedits': [{'t': round(play(x), 3), 'moved_cm': round((x.get('object_moved_m') or 0) * 100, 1),
                     'kind': (x.get('change') or {}).get('kind', 'moved')} for x in reedits],
        'frames': frames,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(out, open(OUT, 'w'), separators=(',', ':'))
    print('wrote', OUT, f'{os.path.getsize(OUT) / 1024:.0f} kB:', len(frames), 'frames,', len(out['plans']), 'plans,',
          'close', out['close'], 'end', out['run_end'], 'reedits', [(x['t'], x['moved_cm']) for x in out['reedits']])


if __name__ == '__main__':
    main()
