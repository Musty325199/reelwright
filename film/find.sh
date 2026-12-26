#!/usr/bin/env bash
# find.sh <film dir>   clips for a ranking title: searched, watched and cut here, so nothing has to be saved on the phone
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; SRC="$(cd "$1" && pwd)"; W="$HERE/web/project"; PY="${PYTHON:-python3}"; mkdir -p "$W"; cp "$SRC/find.json" "$W/"
command -v yt-dlp >/dev/null || pip install -q yt-dlp || true
$PY -c "from tokenizers import Tokenizer as T; T.encode; import onnxruntime" 2>/dev/null || pip install -q --force-reinstall "tokenizers<0.22" onnxruntime || true
$PY "$HERE/py/find.py" "$W" "$(dirname "$SRC")"; cp "$W/judged.json" "$SRC/"
