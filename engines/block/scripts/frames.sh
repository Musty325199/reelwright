#!/bin/bash
# usage: frames.sh <project> "t1,t2,..." out.jpg [cols] [rows]   -> quick contact sheet of low-res frames (about 0.2 s each)
P=$(cd "$1" && pwd); cd "$P"; rm -rf review/f; mkdir -p review
SOFTWARE_GL=1 QS='&res=0.5&aa=0' node tools/capture.mjs frames review/f "$2" >/dev/null 2>&1
cd review/f; i=0; for f in $(ls | sort -V); do i=$((i+1)); mv "$f" "$(printf 'n%02d.jpg' $i)"; done
ffmpeg -v error -y -i n%02d.jpg -vf "scale=270:480,tile=${4:-6}x${5:-2}:padding=4:color=black" -frames:v 1 "../$3" && echo "$P/review/$3"
