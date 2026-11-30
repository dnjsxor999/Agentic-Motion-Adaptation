#!/usr/bin/env python3
"""Build the highlight reel at the top of the page from the real-robot clips: the moments listed in CUTS, cut, sped up
where marked, joined with short dissolves (a dip through black between tasks), with a speed badge burned in (x2 on a
yellow pill when sped up, x1 when real time).
    python3 tools/make_highlights.py [/path/to/Agentic_Motion_Control_Real_Exps]
Writes static/videos/highlights.mp4 (H.264, no sound) and its poster highlights.jpg, and static/data/highlights.json:
the reel's chapters (one per task) and cuts, in reel seconds, which static/js/highlights.js reads for the chapter bar.
The badges are tools/reel/badge_x1.png and badge_x2.png; `--badges FONT.ttf` redraws them (JetBrains Mono SemiBold)."""
import json
import os
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# task (chapter), source file, in, out (m:ss of the source file), playback speed
CUTS = [
    ('Balance ball maze puzzle', 'ball_maze_take3.MOV', '0:00', '0:21.5', 1),              # take 3, whole: the ball rolls home
    ('Snatch swinging banana', 'snatch_banana_2.MOV', '1:51', '1:56', 1),                   # take 2: the snatch
    ('Crawl and grasp', 'loco_manipulation_crawl_and_grasp.mov', '0:55', '1:12', 2),        # crawls under the table
    ('Crawl and grasp', 'loco_manipulation_crawl_and_grasp.mov', '3:17', '3:26', 2),        # grasps the toy
    ('Crawl and grasp', 'loco_manipulation_crawl_and_grasp.mov', '4:20', '4:25', 1),        # sets it on the table
    ('Handheld plate', 'loco_manipulation_moving_target.MOV', '0:13', '0:24', 2),           # picks up the pill bottle
    ('Handheld plate', 'loco_manipulation_moving_target.MOV', '0:45', '1:03', 2),           # walks to find the person
    ('Handheld plate', 'loco_manipulation_moving_target.MOV', '1:13', '1:20', 1),           # places it on the plate
]
DISSOLVE = 0.4      # s, between two cuts of one task
DIP = 0.5           # s, between tasks (through black)
FADE_IN, FADE_OUT = 0.3, 0.45
POSTER_AT = 7.0     # reel s: the board tilted, the ball in the maze's left lane
W, H, FPS = 1280, 720, 30
BADGE_MARGIN = 26   # px from the top and right edges
CRF = 23            # the reel's quality: ~1 Mb/s, about 7 MB for the minute


def sec(ms):
    m, s = ms.split(':')
    return int(m) * 60 + float(s)


def run(cmd):
    subprocess.run(cmd, check=True)


def draw_badges(font_path, out_dir):
    """Two pills, drawn at 4x and scaled down for smooth edges: a play mark and x1 on dark glass; a fast-forward mark
    and x2 on Sprout's yellow."""
    from PIL import Image, ImageDraw, ImageFilter, ImageFont
    S = 4
    font = ImageFont.truetype(font_path, 27 * S)
    for speed, bg, fg in ((1, (21, 23, 26, 168), (255, 255, 255, 255)), (2, (242, 205, 24, 255), (21, 23, 26, 255))):
        text = '×%d' % speed
        h = 48 * S
        tw = font.getbbox(text)[2]
        icon_w = (15 if speed == 1 else 26) * S
        pad, gap = 17 * S, 10 * S
        w = pad + icon_w + gap + tw + pad
        sh = 10 * S                                   # room for the soft shadow
        img = Image.new('RGBA', (w + 2 * sh, h + 2 * sh), (0, 0, 0, 0))
        shadow = Image.new('RGBA', img.size, (0, 0, 0, 0))
        ImageDraw.Draw(shadow).rounded_rectangle((sh, sh + 2 * S, sh + w, sh + h + 2 * S), radius=h // 2, fill=(0, 0, 0, 70))
        img = Image.alpha_composite(img, shadow.filter(ImageFilter.GaussianBlur(5 * S)))
        d = ImageDraw.Draw(img)
        d.rounded_rectangle((sh, sh, sh + w, sh + h), radius=h // 2, fill=bg)
        x0, cy, th = sh + pad, sh + h / 2, 17 * S     # triangles: height th, pointing right
        tri_w = 15 * S if speed == 1 else 13 * S
        for k in range(1 if speed == 1 else 2):
            x = x0 + k * tri_w
            d.polygon([(x, cy - th / 2), (x + tri_w, cy), (x, cy + th / 2)], fill=fg)
        bbox = font.getbbox(text)
        d.text((x0 + icon_w + gap, cy - (bbox[1] + bbox[3]) / 2), text, font=font, fill=fg)
        img = img.resize((img.width // S, img.height // S), Image.LANCZOS)
        img.save(os.path.join(out_dir, 'badge_x%d.png' % speed))
        print('badge x%d: %dx%d' % (speed, img.width, img.height))


def main():
    args = [a for a in sys.argv[1:]]
    reel_dir = os.path.join(ROOT, 'tools', 'reel')
    if '--badges' in args:
        i = args.index('--badges')
        os.makedirs(reel_dir, exist_ok=True)
        draw_badges(args[i + 1], reel_dir)
        del args[i:i + 2]
    src = args[0] if args else os.path.expanduser('~/Downloads/Agentic_Motion_Control_Real_Exps')
    out_mp4 = os.path.join(ROOT, 'static', 'videos', 'highlights.mp4')
    out_jpg = os.path.join(ROOT, 'static', 'videos', 'highlights.jpg')
    out_json = os.path.join(ROOT, 'static', 'data', 'highlights.json')

    tmp = tempfile.mkdtemp(prefix='reel_')
    parts, lens = [], []
    # 1. each cut on its own: trimmed, sped up, at 30 fps, badge on top (near-lossless, re-encoded once more below)
    for k, (task, f, a, b, speed) in enumerate(CUTS):
        t0, t1 = sec(a), sec(b)
        n = round((t1 - t0) / speed * FPS)             # whole frames
        lens.append(n / FPS)
        part = os.path.join(tmp, 'cut%d.mp4' % k)
        badge = os.path.join(reel_dir, 'badge_x%d.png' % speed)
        run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-ss', str(t0), '-t', str(t1 - t0 + 0.5), '-i', os.path.join(src, f),
             '-i', badge, '-filter_complex',
             '[0:v]setpts=(PTS-STARTPTS)/%g,fps=%d,scale=%d:%d:flags=lanczos,setsar=1[v];'
             '[v][1:v]overlay=W-w-%d:%d,format=yuv420p' % (speed, FPS, W, H, BADGE_MARGIN - 10, BADGE_MARGIN - 10),
             '-frames:v', str(n), '-an', '-c:v', 'libx264', '-preset', 'fast', '-crf', '10', part])
        parts.append(part)
        print('cut %d  %-26s %s-%s  x%d  -> %.2f s' % (k, task, a, b, speed, n / FPS))

    # 2. the cuts in sequence: a dissolve inside a task, a dip through black between tasks
    trans = [DISSOLVE if CUTS[k][0] == CUTS[k + 1][0] else DIP for k in range(len(CUTS) - 1)]
    starts = [0.0]
    for k in range(len(CUTS) - 1):
        starts.append(starts[k] + lens[k] - trans[k])
    total = starts[-1] + lens[-1]
    chain, prev = [], '[0:v]'
    for k in range(len(CUTS)):
        chain.append('[%d:v]settb=AVTB,fps=%d[s%d]' % (k, FPS, k))
    prev = '[s0]'
    for k in range(1, len(CUTS)):
        kind = 'fade' if trans[k - 1] == DISSOLVE else 'fadeblack'
        chain.append('%s[s%d]xfade=transition=%s:duration=%g:offset=%.4f[x%d]' % (prev, k, kind, trans[k - 1], starts[k], k))
        prev = '[x%d]' % k
    chain.append('%sfade=t=in:st=0:d=%g,fade=t=out:st=%.3f:d=%g,format=yuv420p[out]' % (prev, FADE_IN, total - FADE_OUT, FADE_OUT))
    cmd = ['ffmpeg', '-nostdin', '-v', 'error', '-y']
    for p in parts:
        cmd += ['-i', p]
    cmd += ['-filter_complex', ';'.join(chain), '-map', '[out]', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', str(CRF),
            '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out_mp4]
    run(cmd)
    run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-ss', str(POSTER_AT), '-i', out_mp4, '-frames:v', '1', '-q:v', '3', out_jpg])

    # 3. chapters for the page: a cut's span runs from the middle of the transition before it to the middle of the next
    cuts = []
    for k, (task, f, a, b, speed) in enumerate(CUTS):
        s = 0.0 if k == 0 else starts[k] + trans[k - 1] / 2
        e = total if k == len(CUTS) - 1 else starts[k + 1] + trans[k] / 2
        cuts.append({'task': task, 'start': round(s, 2), 'end': round(e, 2), 'speed': speed, 'source': f, 'in': a, 'out': b})
    chapters = []
    for c in cuts:
        if not chapters or chapters[-1]['name'] != c['task']:
            chapters.append({'name': c['task'], 'start': c['start'], 'end': c['end'], 'speeds': []})
        chapters[-1]['end'] = c['end']
        if c['speed'] not in chapters[-1]['speeds']:
            chapters[-1]['speeds'].append(c['speed'])
    json.dump({'duration': round(total, 2), 'chapters': chapters, 'cuts': cuts}, open(out_json, 'w'), indent=1)
    size = os.path.getsize(out_mp4) / 1e6
    print('highlights.mp4: %.1f s, %.1f MB; chapters: %s' % (total, size, ', '.join('%s %.1f-%.1f' % (c['name'], c['start'], c['end']) for c in chapters)))


if __name__ == '__main__':
    main()
