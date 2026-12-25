#!/usr/bin/env bash
# fetch.sh <film id>: brings the prepared work folder back from the film's private release
set -euo pipefail
W="$(cd "$(dirname "$0")/.." && pwd)/web/project"; rm -rf "$W"; mkdir -p "$W"; gh release download "film-$1" -R "$GITHUB_REPOSITORY" -p project.tar -O /tmp/project.tar --clobber; tar -xf /tmp/project.tar -C "$W"; du -sh "$W"
# the captions and music he chose last (they can change after the scenes were drawn)
gh api -H "Accept: application/vnd.github.raw+json" "repos/$GITHUB_REPOSITORY/contents/films/$1/film.json" > /tmp/film-look.json
node -e 'const fs=require("fs"),i=JSON.parse(fs.readFileSync("/tmp/film-look.json")).input||{},p=process.argv[1]+"/storyboard.json",b=JSON.parse(fs.readFileSync(p));const was=JSON.stringify(b.track||null);if(i.captions)b.captions=i.captions;if(i.music)b.track=i.music;fs.writeFileSync(p,JSON.stringify(b));if(JSON.stringify(b.track||null)!==was)fs.writeFileSync(process.argv[1]+"/remix","1")' "$W"
