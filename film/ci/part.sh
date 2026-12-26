#!/usr/bin/env bash
# part.sh <n> <of> <out>: draws one part, silent, cut on whole frames so the parts join exactly
set -euo pipefail
OUT="$(pwd)/$3"; cd "$(dirname "$0")/../web"; eval "$(node -e 'const fs=require("fs"),b=JSON.parse(fs.readFileSync("project/storyboard.json")),d=JSON.parse(fs.readFileSync("project/lines.json")).duration,[n,m]=process.argv.slice(1).map(Number),F=Math.round(d*30),a=Math.floor(F*n/m),z=Math.floor(F*(n+1)/m);console.log(`A=${a/30} B=${z/30} STYLE=${b.style} VW=${b.format==="16:9"?1920:1080} VH=${b.format==="16:9"?1080:1920}`)' "$1" "$2")"
export VW VH; if [ "$STYLE" = blocky ] || [ "$STYLE" = body ]; then export SOFTWARE_GL=1; . ../ci/gl.sh; fi
node tools/capture.mjs video "$OUT" "$A" "$B" --silent; ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT"
