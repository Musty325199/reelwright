#!/usr/bin/env bash
# rank.sh <film dir>   a ranking Short: brings his clips, records the voice and makes the finished video in one go
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; SRC="$(cd "$1" && pwd)"; W="$HERE/web/project"; PY="${PYTHON:-python3}"; mkdir -p "$W/clips"; cp "$SRC/rank.json" "$SRC/parts.json" "$SRC/script.json" "$W/"
echo '{"format":"9:16","style":"real","scenes":[],"thumbs":[]}' > "$W/storyboard.json"
get(){ # <name> <url>: a file that is already here from the last time is kept
  [ -n "$2" ] || return 0; if [ -s "$W/clips/$1.bin" ] && [ "$(cat "$W/clips/$1.url" 2>/dev/null)" = "$2" ]; then return 0; fi
  curl -fsSL --retry 4 -o "$W/clips/$1.tmp" "$2" || { echo "Error: ${3:-A clip} is no longer stored. Upload it again."; exit 3; }; mv "$W/clips/$1.tmp" "$W/clips/$1.bin"; printf %s "$2" > "$W/clips/$1.url"; }
v(){ node -p "const r=JSON.parse(require('fs').readFileSync('$W/rank.json'));$1"; }
for r in $(v "r.clips.map(c=>c.rank).join(' ')"); do get "$r" "$(v "r.clips.find(c=>c.rank===$r).url")" "Clip $r"; U=$(v "(r.clips.find(c=>c.rank===$r).sound||{}).url||''"); get "sound-$r" "$U" "The sound of number $r"; done
R=$(v "(r.reaction||{}).url||''"); if [ -n "$R" ]; then get reaction "$R" "The reaction clip"; else rm -f "$W/clips/reaction.bin" "$W/clips/reaction.url"; fi; get lead "$(v "(r.lead||{}).url||''")" "The sound before number 1"
node -e 'const fs=require("fs"),p=process.argv[1]+"/rank.json",r=JSON.parse(fs.readFileSync(p));for(const c of r.clips)if(c.sound&&c.sound.url)c.sound.file=`sound-${c.rank}.bin`;if(r.lead&&r.lead.url)r.lead.file="lead.bin";fs.writeFileSync(p,JSON.stringify(r))' "$W"
rm -f "$W/music.mp3"; M=$(v "r.musicUrl||''"); [ -z "$M" ] || curl -fsSL --retry 3 -o "$W/music.mp3" "$M" || echo "note: the music could not be fetched, so there is none"
OWN=$(v "(r.recording||{}).url||''"); if [ -n "$OWN" ]; then get own "$OWN" "Your recording"; cp "$W/clips/own.bin" "$W/own.bin"; $PY "$HERE/py/own.py" fit "$W"; else $PY "$HERE/py/voice.py" "$W" "${VOICE_MODE:-all}"; fi
$PY "$HERE/py/rank.py" "$W"
