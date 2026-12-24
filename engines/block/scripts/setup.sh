#!/bin/bash
# Standalone setup. usage: setup.sh <new_project_dir>
# Installs the free voice engine once (~1 min), then copies the render engine into the project.
set -e
HERE=$(cd "$(dirname "$0")/.." && pwd)            # .../engine
export FACELESS_HOME=${FACELESS_HOME:-$HOME/.story-studio}
mkdir -p "$FACELESS_HOME"
if [ ! -x "$FACELESS_HOME/venv/bin/python" ]; then python3 -m venv "$FACELESS_HOME/venv"; fi
if ! "$FACELESS_HOME/venv/bin/python" -c "import numpy, scipy, kokoro_onnx" 2>/dev/null; then "$FACELESS_HOME/venv/bin/pip" install -q numpy scipy kokoro-onnx; fi
if [ ! -f "$FACELESS_HOME/kokoro/kokoro-v1.0.onnx" ]; then "$FACELESS_HOME/venv/bin/python" "$HERE/scripts/voice.py" --download; fi
python3 -c "import pocketsphinx" 2>/dev/null || pip install -q --break-system-packages pocketsphinx
command -v node >/dev/null && command -v ffmpeg >/dev/null || { echo "need node 22+ and ffmpeg"; exit 1; }
P=${1:?project dir}; mkdir -p "$P"/{src/core,vendor,data,renders,review,tools,fonts,scripts}
cp "$HERE/index.html" "$P/"; cp "$HERE"/fonts/* "$P/fonts/"; cp "$HERE"/tools/* "$P/tools/"; cp "$HERE"/vendor/* "$P/vendor/"
cp "$HERE"/src/blocks.js "$HERE"/src/main.js "$P/src/"; cp "$HERE"/src/core/* "$P/src/core/"; cp "$HERE"/scripts/* "$P/scripts/"
[ -f "$P/src/story.js" ] || cp "$HERE/src/story.example.js" "$P/src/story.js"
[ -f "$P/script.json" ] || cp "$HERE/script.example.json" "$P/script.json"
echo "READY: $P   (voice engine: $FACELESS_HOME)"
