#!/usr/bin/env bash
# Tools for the board stage: ffmpeg, the voice (Kokoro), the word timer (Parakeet) and the picture cut-out model. Models are cached between runs.
set -euo pipefail
which ffmpeg >/dev/null && which espeak-ng >/dev/null || { sudo apt-get update -qq; sudo apt-get install -y -qq ffmpeg espeak-ng; }
pip install -q kokoro-onnx sherpa-onnx scipy numpy opencv-python-headless onnxruntime
M="$FILM_MODELS"; mkdir -p "$M/kokoro"; get(){ [ -s "$2" ] || { curl -fsSL --retry 4 -o "$2.tmp" "$1" && mv "$2.tmp" "$2"; }; }
get https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx "$M/kokoro/kokoro-v1.0.onnx"
get https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin "$M/kokoro/voices-v1.0.bin"
get https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx "$M/isnet-general-use.onnx"
if [ ! -s "$M/parakeet/tokens.txt" ]; then N=sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8; curl -fsSL --retry 4 -o /tmp/p.tar.bz2 "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/$N.tar.bz2"; tar -xjf /tmp/p.tar.bz2 -C /tmp; rm -rf "$M/parakeet"; mv "/tmp/$N" "$M/parakeet"; rm -rf "$M/parakeet/test_wavs"; fi
du -sh "$M"/*
