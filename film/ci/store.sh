#!/usr/bin/env bash
# store.sh <film id> <what...>: puts files on the film's private release and prints {"name":{"assetId":..,"name":..,"bytes":..}}
set -euo pipefail
HERE="$(cd "$(dirname "$0")/.." && pwd)"; W="$HERE/web/project"; ID="$1"; shift; case " $* " in *" thumb3 "*) [ -f /tmp/thumbs/thumb4.jpg ] && set -- "$@" thumb4 ;; esac; TAG="film-$ID"; OUT="{}"
gh release view "$TAG" -R "$GITHUB_REPOSITORY" >/dev/null 2>&1 || gh release create "$TAG" -R "$GITHUB_REPOSITORY" --title "Film $ID" --notes "Files for film $ID. Private." >&2
if [ -f "$W/found.json" ] && [ -f "$W/find.json" ]; then      # found clips: all of them at once
  gh release upload "$TAG" "$W"/clips/c*.mp4 --clobber -R "$GITHUB_REPOSITORY" >&2; gh api "repos/$GITHUB_REPOSITORY/releases/tags/$TAG" --jq '[.assets[]|select(.name|test("^c[0-9]+\\.mp4$"))|{key:(.name|rtrimstr(".mp4")),value:{assetId:.id,name:.name,bytes:.size}}]|from_entries'; exit 0; fi
case " $* " in *" project "*) [ -f "$W/rank.json" ] && set -- "$@" video thumb1 ;; esac
case " $* " in *" project "*) [ -f "$W/kit.json" ] && set -- "$@" kit ;; esac
for x in "$@"; do case "$x" in
  project) F=/tmp/project.tar; tar -cf "$F" -C "$W" --exclude=vc . ;; voice) F=/tmp/voice.m4a; cp "$W/sound.m4a" "$F" ;; kit) F=/tmp/kit.json; cp "$W/kit.json" "$F" ;; video) F=/tmp/video.mp4 ;; thumb*) F="/tmp/thumbs/$x.jpg" ;; esac
  gh release upload "$TAG" "$F" --clobber -R "$GITHUB_REPOSITORY" >&2; N=$(basename "$F"); A=$(gh api "repos/$GITHUB_REPOSITORY/releases/tags/$TAG" --jq ".assets[]|select(.name==\"$N\")|.id"); OUT=$(jq -c --arg k "$x" --arg n "$N" --argjson a "$A" --argjson b "$(stat -c %s "$F")" '.[$k]={assetId:$a,name:$n,bytes:$b}' <<<"$OUT"); done; echo "$OUT"
