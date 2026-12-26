#!/usr/bin/env bash
# save.sh <film id> <what>: saves the film's record to the repo from a separate clone, so it never touches files the running job is writing. Rebuilds the list each time.
exec 9>/tmp/save.lock; flock 9; [ "$2" = delete ] || [ -f "$GITHUB_WORKSPACE/films/$1/film.json" ] || exit 0
C=/tmp/jobsclone; [ -d "$C" ] || git clone -q --depth 1 "https://x-access-token:$GH_TOKEN@github.com/$GITHUB_REPOSITORY.git" "$C" || exit 1; cd "$C" || exit 1
git config user.name "reelwright-bot"; git config user.email "reelwright-bot@users.noreply.github.com"
for i in 1 2 3 4 5 6; do
  git fetch -q --depth 1 origin main && git reset -q --hard origin/main; mkdir -p films; if [ "$2" = delete ]; then rm -rf "films/${1:?}"; else rsync -a --delete "$GITHUB_WORKSPACE/films/$1/" "films/$1/"; fi; git add films; git diff --cached --quiet && exit 0
  node -e 'const fs=require("fs"),L=[];for(const d of fs.readdirSync("films")){try{const r=JSON.parse(fs.readFileSync(`films/${d}/film.json`));if(r.find)continue;L.push({id:r.id,title:r.title,state:r.state,stage:r.stage,waitingFor:r.waitingFor,retryAt:r.retryAt,step:r.step,message:r.message,style:r.input.style,rank:!!r.rank||undefined,format:r.input.format,seconds:r.seconds??(r.story&&r.story.seconds),channel:r.input.channel,updatedAt:r.updatedAt,thumb:!!(r.files&&r.files.thumb1)})}catch{}}L.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));fs.writeFileSync("films/index.json",JSON.stringify({films:L.slice(0,100)})+"\n")'
  git add films; git commit -qm "film $1: $2"; git push -q origin HEAD:main && exit 0; sleep $((RANDOM % 4 + 2))
done; exit 1
