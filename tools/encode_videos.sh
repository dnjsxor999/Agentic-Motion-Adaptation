#!/usr/bin/env bash
# Re-encode the real-robot clips for the web: H.264 (plays in every browser; the originals are HEVC), no audio track,
# 1280x720, moov atom up front (starts playing before the download ends), plus a poster frame for each.
#   tools/encode_videos.sh [/path/to/Agentic_Motion_Control_Real_Exps] [name ...]
# Names after the folder (e.g. moving_plate handover) re-encode only those clips.
set -euo pipefail
SRC="${1:-$HOME/Downloads/Agentic_Motion_Control_Real_Exps}"
ONLY="${*:2}"
OUT="$(cd "$(dirname "$0")/.." && pwd)/static/videos"
mkdir -p "$OUT"
# name in the site  <-  source file  @ poster time (s)  [end (s): the clip stops there]
while read -r name file poster end; do
  [ -z "$name" ] && continue
  if [ -n "$ONLY" ] && [[ " $ONLY " != *" $name "* ]]; then continue; fi
  cut=()
  [ -n "${end:-}" ] && cut=(-t "$end")
  ffmpeg -nostdin -v error -y -i "$SRC/$file" ${cut[@]+"${cut[@]}"} -an -c:v libx264 -preset slow -crf 24 -pix_fmt yuv420p \
    -profile:v high -movflags +faststart -vf "scale=1280:720" "$OUT/$name.mp4"
  ffmpeg -nostdin -v error -y -ss "$poster" -i "$OUT/$name.mp4" -frames:v 1 -q:v 3 "$OUT/$name.jpg"
  echo "$name: $(du -h "$OUT/$name.mp4" | cut -f1)"
done <<'LIST'
banana_1 snatch_banana_1.MOV 21
banana_2 snatch_banana_2.MOV 40
maze_1 ball_maze_1.MOV 100
maze_2 ball_maze_2.MOV 80
crawl loco_manipulation_crawl_and_grasp.mov 45
moving_plate loco_manipulation_moving_target.MOV 95 128
handover simple_loco_manipulation_1.MOV 70 117
LIST
