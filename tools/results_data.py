"""The numbers behind the Results section, read from the paper's own sources so that none is retyped by hand:

  tables/main.tex     Table I: successes out of ten per task and method, mean times, the improvement loops
  tables/routing.tex  Table IV: silent re-edits and rethinks per episode, and the two ablations
  figures/tikz/speed.tex  the target-speed figure: capture (read off the TikZ coordinates) and the lag at closure
                          (mean and standard deviation per speed, from its \spdbar lists)

    python3 tools/results_data.py /path/to/the/paper

Writes static/data/results.json. Checks that the group and overall rates printed in Table I match its counts, and adds
95% Wilson intervals for the overall rates (the paper's own: 73.6-86.2% for ADLIB, 29.4-44.6% for HuGo+).
"""
import json
import math
import os
import re
import sys

PAPER = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'static', 'data', 'results.json')
METHODS = ['ADLIB', 'AgP', 'AgP+', 'HuGo', 'HuGo+']
# group, its macro in the paper (\\gA ...), the prefix of its task codes (TR1 ...), what changes in it
GROUPS = [('TRACK', 'A', 'TR', 'the target or the goal moves while the robot reaches for it'),
          ('PLAN', 'B', 'PL', 'the robot has to work out what must happen first'),
          ('FAST', 'C', 'FA', 'targets move too fast to follow by looking')]


def read(p):
    return open(os.path.join(PAPER, p)).read()


def tex(s):
    s = s.replace('--', '\u2013').replace('\\,', '\u2009').replace('\\%', '%')
    return re.sub(r'\s+', ' ', s).strip()


def wilson(k, n, z=1.96):
    p = k / n
    c = (p + z * z / (2 * n)) / (1 + z * z / n)
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / (1 + z * z / n)
    return [round(100 * (c - h), 1), round(100 * (c + h), 1)]


# ---- Table I ----
main = read('tables/main.tex')
tasks = []
for line in main.splitlines():
    m = re.match(r'\s*((?:TR|PL|FA)\d)\s*&\s*([^&]+?)\s*&\s*([^&]+?)\s*&\s*(\d+)\s*&(.*?)\\\\', line)
    if not m:
        continue
    code, name, what, limit, rest = m.groups()
    cells = [c.strip() for c in rest.split('&')]
    assert len(cells) == len(METHODS), (code, cells)
    succ, time = {}, {}
    for meth, c in zip(METHODS, cells):
        mm = re.match(r'(\d+)\\,\((--|[\d.]+)\)', c)
        assert mm, (code, c)
        succ[meth] = int(mm.group(1))
        time[meth] = None if mm.group(2) == '--' else float(mm.group(2))
    tasks.append({'code': code, 'name': tex(name), 'what': tex(what), 'limit_s': int(limit), 'success': succ,
                  'time_s': time})
assert len(tasks) == 15, len(tasks)

printed = {}
for line in main.splitlines():
    m = re.match(r'.*Success rate \(\\%\) (?:in \\g([ABC])\\? \((\d+) episodes\)|over all (\d+) episodes)\}\s*&(.*?)\\\\', line)
    if m:
        key = m.group(1) or 'all'
        printed[key] = [float(re.sub(r'\\textbf\{([\d.]+)\}', r'\1', v).strip()) for v in m.group(4).split('&')]
groups = []
for gname, letter, prefix, what in GROUPS:
    gt = [t for t in tasks if t['code'].startswith(prefix)]
    n = 10 * len(gt)
    rate = {meth: round(100 * sum(t['success'][meth] for t in gt) / n, 1) for meth in METHODS}
    assert [rate[mm] for mm in METHODS] == printed[letter], (gname, rate, printed[letter])
    groups.append({'name': gname, 'prefix': prefix, 'what': what, 'tasks': [t['code'] for t in gt], 'episodes': n,
                   'rate': rate})
overall = {}
for meth in METHODS:
    k = sum(t['success'][meth] for t in tasks)
    overall[meth] = {'success': k, 'episodes': 150, 'rate': round(100 * k / 150, 1), 'ci95': wilson(k, 150)}
assert [overall[mm]['rate'] for mm in METHODS] == printed['all'], (overall, printed['all'])

m = re.search(r'Improvement loop[^&]*&(.*?)\\\\', main)
loops = {}
for meth, c in zip(METHODS, [c.strip() for c in m.group(1).split('&')]):
    mm = re.match(r'(\d+)\\,\(([\d.]+)\)', c)
    loops[meth] = {'episodes_per_task': int(mm.group(1)), 'hours': float(mm.group(2))} if mm else None

# ---- Table IV ----
routing = read('tables/routing.tex')


def row(label):
    m = re.search(re.escape(label) + r'[^&]*&(.*?)\\\\', routing)
    return [float(v) for v in m.group(1).split('&')]


reedits, rethinks, handled = row('Silent re-edits per episode'), row('Rethinks per episode'), \
    row('Changes handled without the agent')
abl = {}
for key, label in (('ADLIB', '\\method'), ('no_reedit', 'without silent re-editing'), ('no_rethink', 'without rethinking')):
    v = row(label)
    abl[key] = {'TRACK': v[0], 'PLAN': v[1], 'FAST': v[2], 'All': v[3], 'decisions': int(v[4])}
assert abl['ADLIB']['All'] == overall['ADLIB']['rate']
routing_out = {g[0]: {'reedits': reedits[i], 'rethinks': rethinks[i], 'handled_pct': int(handled[i])}
               for i, g in enumerate(GROUPS)}

# ---- the target-speed figure (its TikZ source; figures/speed.tex only includes the rendered PDF) ----
speed = read('figures/tikz/speed.tex')
scopes = re.findall(r'\\begin\{scope\}(.*?)\\end\{scope\}', speed, re.S)
assert len(scopes) == 2


def series(scope, style):
    m = re.search(r'\\draw\[' + style + r'\] plot\[[^\]]*\] coordinates \{(.*?)\}', scope)
    return [tuple(float(v) for v in p.split(',')) for p in re.findall(r'\(([^)]*)\)', m.group(1))]


xs = float(re.search(r'\\v\*([\d.]+)', scopes[0]).group(1))           # cm/s -> TikZ x
ys = [float(re.search(r'\\(?:p|l)\*([\d.]+)', s).group(1)) for s in scopes]   # value -> TikZ y, per panel


def mean_sd(scope, style):
    """The lag panel's points, (speed, mean, standard deviation): '\\foreach \\v/\\m/\\s in {0/0.57/0.16, ...} {\\spdbar{fo}...}'."""
    m = re.search(r'\\foreach \\v/\\m/\\s in \{([^}]*)\}\s*\{\\spdbar\{' + style + r'\}', scope)
    return [tuple(float(v) for v in t.split('/')) for t in m.group(1).replace(' ', '').split(',')]


fig4 = {'speed_cmps': [], 'captured_pct': {}, 'lag_cm': {}, 'lag_sd_cm': {}}
for key, style in (('anticipating', 'an'), ('non_anticipating', 'fo')):
    cap, lag = series(scopes[0], style), mean_sd(scopes[1], style)
    fig4['speed_cmps'] = [round(x / xs, 2) for x, _ in cap]
    assert [v for v, _, _ in lag] == fig4['speed_cmps'], (lag, fig4['speed_cmps'])
    fig4['captured_pct'][key] = [round(y / ys[0]) for _, y in cap]
    fig4['lag_cm'][key] = [m for _, m, _ in lag]
    fig4['lag_sd_cm'][key] = [sd for _, _, sd in lag]
fig4['seeds_per_point'] = 5

data = {
    'source': 'Table I (tables/main.tex), Table IV (tables/routing.tex) and the target-speed figure (figures/tikz/speed.tex) of the paper',
    'methods': METHODS, 'tasks': tasks, 'groups': groups, 'overall': overall, 'improvement_loop': loops,
    'routing': routing_out, 'ablation': abl, 'speed': fig4,
}
os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump(data, open(OUT, 'w'), indent=1, ensure_ascii=False)
print('wrote', OUT)
print('overall:', {k: (v['rate'], v['ci95']) for k, v in overall.items()})
print('groups:', {g['name']: g['rate'] for g in groups})
print('loops:', loops)
print('routing:', routing_out)
print('ablation:', abl)
print('fig4:', fig4)
