#!/usr/bin/env bash
# The studio's own AI: an open model (Apache 2.0) that runs on this machine. No company, no key, no daily limit. Started only when every free service is used up.
set -euo pipefail
D="${OWN_AI_DIR:-$HOME/own-ai}"; mkdir -p "$D"; cd "$D"; REPO="${OWN_AI_REPO:-unsloth/Qwen3.5-4B-GGUF}"; FILE="${OWN_AI_FILE:-Qwen3.5-4B-Q4_K_M.gguf}"; B="${OWN_AI_BUILD:-b13708}"
[ -s "$FILE" ] || { curl -fsSL --retry 5 -C - -o "$FILE.t" "https://huggingface.co/$REPO/resolve/main/$FILE" && mv "$FILE.t" "$FILE"; }
if ! ls */llama-server llama-server >/dev/null 2>&1; then curl -fsSL --retry 5 -o l.tgz "https://github.com/ggml-org/llama.cpp/releases/download/$B/llama-$B-bin-ubuntu-x64.tar.gz"; tar -xzf l.tgz; fi
S=$(find . -name llama-server -type f | head -1); export LD_LIBRARY_PATH="$(cd "$(dirname "$S")" && pwd)"
nohup "$S" -m "$FILE" -c 12288 -np 1 -t "$(nproc)" --host 127.0.0.1 --port 8099 --jinja --reasoning-budget 0 --cache-reuse 256 > "$D/log.txt" 2>&1 &
for i in $(seq 90); do curl -fsS http://127.0.0.1:8099/health >/dev/null 2>&1 && { echo ready; exit 0; }; sleep 2; done; tail -5 "$D/log.txt"; exit 1
