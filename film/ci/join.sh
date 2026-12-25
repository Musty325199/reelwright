#!/usr/bin/env bash
# join.sh <film id> <parts>: /tmp/video.mp4 with the full mix, checked, plus four thumbnails in /tmp/thumbs
set -euo pipefail
W="$(cd "$(dirname "$0")/.." && pwd)/web"; for i in $(seq 0 $(($2-1))); do echo "file '$(pwd)/parts/part-$i/part.mp4'"; done > /tmp/list.txt
if [ -f "$W/project/remix" ]; then pip install -q numpy scipy; python3 "$W/../py/mix.py" "$W/project"; fi   # the music was changed after the sound was made
ffmpeg -v error -y -f concat -safe 0 -i /tmp/list.txt -i "$W/project/mix.wav" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -movflags +faststart /tmp/video.mp4
WANT=$(node -p "JSON.parse(require('fs').readFileSync('$W/project/lines.json')).duration"); GOT=$(ffprobe -v error -select_streams v -show_entries stream=duration -of csv=p=0 /tmp/video.mp4 | tr -d ,); python3 -c "import sys; w,g=float('$WANT'),float('$GOT'); print('length',g,'wanted',w); sys.exit(0 if abs(w-g)<.4 else 1)" || { echo "Error: the joined video is too short or too long"; exit 1; }
B=$(ffmpeg -v info -i /tmp/video.mp4 -vf "scale=160:-1,blackdetect=d=0.6:pix_th=0.03" -an -f null - 2>&1 | grep -c black_start || true); [ "$B" = 0 ] || echo "note: $B dark stretch(es)"
cd "$W"; FMT=$(node -p "JSON.parse(require('fs').readFileSync('project/storyboard.json')).format"); [ "$FMT" = "16:9" ] && export VW=1920 VH=1080 || export VW=1080 VH=1920; export SOFTWARE_GL=1; . ../ci/gl.sh
node -e 'const fs=require("fs"),r=JSON.parse(fs.readFileSync(process.argv[1])),p="project/storyboard.json",b=JSON.parse(fs.readFileSync(p));b.thumbs=(r.pack&&r.pack.thumbs)||[];fs.writeFileSync(p,JSON.stringify(b))' "$GITHUB_WORKSPACE/films/$1/film.json"; node tools/capture.mjs posters /tmp/thumbs
for f in /tmp/thumbs/*.jpg; do if [ "$FMT" = "16:9" ]; then ffmpeg -v error -y -i "$f" -vf scale=1280:720 -q:v 2 /tmp/t.jpg; else ffmpeg -v error -y -i "$f" -q:v 3 /tmp/t.jpg; fi; mv /tmp/t.jpg "$f"; done; mkdir -p "$GITHUB_WORKSPACE/films/$1/prev"; for i in 1 2 3 4; do [ -f /tmp/thumbs/thumb$i.jpg ] || continue; ffmpeg -v error -y -i /tmp/thumbs/thumb$i.jpg -vf "scale=480:480:force_original_aspect_ratio=decrease" -q:v 4 "$GITHUB_WORKSPACE/films/$1/prev/thumb$i.jpg"; done
