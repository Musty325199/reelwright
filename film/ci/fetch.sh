#!/usr/bin/env bash
# fetch.sh <film id>: brings the prepared work folder back from the film's private release
set -euo pipefail
W="$(cd "$(dirname "$0")/.." && pwd)/web/project"; rm -rf "$W"; mkdir -p "$W"; gh release download "film-$1" -R "$GITHUB_REPOSITORY" -p project.tar -O /tmp/project.tar --clobber; tar -xf /tmp/project.tar -C "$W"; du -sh "$W"
