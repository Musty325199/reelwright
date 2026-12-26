#!/usr/bin/env bash
# prepare.sh <film dir> [scene list]   film dir holds storyboard.json + script.json. Makes the voice, pictures, sound mix and one preview per scene.
# With a scene list ("3,7" or "none") the voice is reused and only those scenes are drawn again. The work folder is film/web/project.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; SRC="$(cd "$1" && pwd)"; ONLY="${2:-}"; W="$HERE/web/project"; PY="${PYTHON:-python3}"
if [ -f "$SRC/find.json" ]; then exec bash "$HERE/find.sh" "$SRC"; fi   # looking for clips, nothing is made yet
if [ -f "$SRC/rank.json" ]; then exec bash "$HERE/rank.sh" "$SRC"; fi   # his own clips, ranked: another road from here
mkdir -p "$W"; cp "$SRC/storyboard.json" "$SRC/script.json" "$W/"
STYLE=$(node -p "JSON.parse(require('fs').readFileSync('$W/storyboard.json')).style"); FMT=$(node -p "JSON.parse(require('fs').readFileSync('$W/storyboard.json')).format")
if [ "$FMT" = "16:9" ]; then export VW=1920 VH=1080; else export VW=1080 VH=1920; fi
if [ "$STYLE" = blocky ] || [ "$STYLE" = body ]; then export SOFTWARE_GL=1; . "$HERE/ci/gl.sh"; fi
if [ "$STYLE" = real ]; then $PY "$HERE/py/assets.py" "$W" --check; fi   # before the voice, so a dead key costs nothing
if [ ! -f "$W/vo.wav" ] || [ ! -f "$W/lines.json" ] || [ -z "$ONLY" ]; then
  OWN=$(node -p "JSON.parse(require('fs').readFileSync('$W/script.json')).own||''")
  if [ -n "$OWN" ]; then curl -fsSL --retry 4 -o "$W/own.bin" "$OWN" || { echo "Error: Your recording is no longer stored. Upload it again."; exit 3; }; $PY "$HERE/py/own.py" fit "$W"; else $PY "$HERE/py/voice.py" "$W" ${VOICE_MODE:-all}; fi
fi
if [ "$STYLE" = real ]; then $PY "$HERE/py/assets.py" "$W" ${ONLY:+--only "$ONLY"}; fi
cd "$HERE/web"; node tools/capture.mjs cues; $PY "$HERE/py/mix.py" "$W"
if [ -n "$ONLY" ]; then [ "$ONLY" = none ] || node tools/capture.mjs scenes project/prev "$ONLY"; else rm -rf project/prev; node tools/capture.mjs scenes project/prev; fi
ffmpeg -v error -y -i project/mix.wav -c:a aac -b:a $([ "$STYLE" = body ] && echo 192k || echo 96k) -movflags +faststart project/sound.m4a
# this look is drawn on the owner's own phone or laptop: everything it needs, in one small file (the sound is the other one)
if [ "$STYLE" = body ]; then node -e 'const fs=require("fs"),r=(f)=>JSON.parse(fs.readFileSync("project/"+f));fs.writeFileSync("project/kit.json",JSON.stringify({"storyboard.json":r("storyboard.json"),"lines.json":r("lines.json"),"words.json":r("words.json"),"mouth.json":fs.existsSync("project/mouth.json")?r("mouth.json"):{}}))'; fi
