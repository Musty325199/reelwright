#!/usr/bin/env bash
# The studio's own AI: an open model that runs on this machine. No company, no key, no daily limit. Started only when every free service is used up.
set -uo pipefail
D="${OWN_AI_DIR:-$HOME/own-ai}"; mkdir -p "$D"; cd "$D"; B="${OWN_AI_BUILD:-b13708}"; get(){ curl -fsSL --retry 5 --retry-all-errors -o "$2.t" "$1" && mv "$2.t" "$2"; }
find . -name llama-server -type f | grep -q . || { get "https://github.com/ggml-org/llama.cpp/releases/download/$B/llama-$B-bin-ubuntu-x64.tar.gz" l.tgz && tar -xzf l.tgz; }
S=$(find . -name llama-server -type f | head -1); [ -n "$S" ] || { echo "the engine could not be downloaded"; exit 1; }; export LD_LIBRARY_PATH="$(cd "$(dirname "$S")" && pwd)"
# the better model first; the small one if this machine is short of memory
for M in ${OWN_AI_REPO:+"$OWN_AI_REPO $OWN_AI_FILE"} "unsloth/gemma-4-E4B-it-GGUF gemma-4-E4B-it-Q4_K_M.gguf" "unsloth/Qwen3.5-4B-GGUF Qwen3.5-4B-Q4_K_M.gguf"; do set -- $M
  [ -s "$2" ] || get "https://huggingface.co/$1/resolve/main/$2" "$2" || continue
  nohup "$S" -m "$2" -c 12288 -np 1 -t "$(nproc)" --host 127.0.0.1 --port 8099 --jinja --reasoning-budget 0 --cache-reuse 256 > "$D/log.txt" 2>&1 & P=$!
  for i in $(seq 90); do curl -fsS http://127.0.0.1:8099/health >/dev/null 2>&1 && { echo "ready: $2"; exit 0; }; kill -0 $P 2>/dev/null || break; sleep 2; done
  tail -4 "$D/log.txt"; kill $P 2>/dev/null; sleep 1
done; exit 1
