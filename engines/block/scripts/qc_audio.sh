#!/bin/bash
# usage: qc_audio.sh <video-or-wav>   prints loudness + peak. Target: about -14 LUFS, true peak under -1 dBFS.
ffmpeg -hide_banner -i "$1" -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I:|LRA:|Peak:)" | tail -3
