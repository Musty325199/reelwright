# Keeping unpublished scripts and uploads out of the public repo (options, no change made)

Sources: docs.github.com and supabase.com pages read on 2026-12-22. "Unverified" = the page did not say.

## What is visible today (public repo `Musty325199/reelwright`)
- **Committed files are public to anyone**, signed in or not: job files (`jobs/*/job.json` hold the full script text), any clip or image you commit, and the whole git history (deleting a file later does not remove it from history).
- **Workflow logs:** the docs say "You must be logged in to a GitHub account to view workflow run information, including for public repositories", and read access is needed for failed-step logs. A public repo gives read access to every signed-in user, so treat logs as public. Elsewhere the docs say that when a repo goes private to public "Actions history and logs will be visible to everyone". The runner prints sentences and file names, so assume they are readable.
- **Artifacts (the rendered video):** "Read access to the repository is required" to download. Public repos give everyone read access, so a finished but unpublished video is downloadable by any signed-in GitHub user for the retention period (default 90 days; 1 to 90 days can be set on a public repo). Whether a logged-out visitor can download: **unverified**.
- **workflow_dispatch inputs** (for example `job`, `clip_url`): whether the run page shows them to others is **unverified**. Assume visible. A link with a short expiry is safer than a long-lived one. The workflow masks `clip_url` with `::add-mask::`, but masking is a log feature, not a guarantee.
- **Who can start a render:** write access to the repo ("Write access to the repository is required"), so only you. Secrets are not passed to workflows triggered from forks.

## Option 1: stay public, keep content in Supabase Storage (private bucket)
- App uploads the clip or script to a private bucket with a signed upload URL (valid 2 hours, no secret in the browser). The workflow receives only a job id plus a short-lived signed download URL (`createSignedUrl`, expiry in seconds you choose). The runner uploads the finished video back to the private bucket, and the workflow does NOT upload it as an artifact. Logs print no script text.
- Free limits: 1 GB storage, **50 MB max file size**, 5 GB egress, 2 active projects, paused after 1 week of inactivity. Card/phone/ID for sign-up: not stated on the pages I read.
- **Problem:** 50 MB per file. A 60 s Short (about 10 to 30 MB) fits; a long-form video does not. You would need to hand long videos back another way.
- Needs Supabase account + a secret in Actions + Worker logic: more moving parts, more things that can break.

## Option 2: private repo for jobs and renders (recommended, two repos)
- Keep `reelwright` public (the app on GitHub Pages: Pages on the Free plan works for **public repos only**; making it private unpublishes the site). Create a second, private repo, e.g. `reelwright-render`, holding `render.yml`, job files, uploaded clips and render artifacts.
- Free plan, private repo: **$12 of included Actions usage per month** (the docs now give dollars, not minutes). At the listed $0.006 per Linux 2-core minute that is about 2,000 minutes (my arithmetic). The 17.7 s test took 66 s in total, so roughly 1,800 test runs; a real long video may take 10 to 20 min (unmeasured). **500 MB** artifact storage shared with Packages; retention up to 400 days. Same 6 h job limit and 20 concurrent jobs on Free. Windows costs about 1.7x, macOS about 10x per minute.
- Logs and artifacts there need read access to that private repo, which only you have.
- Cost: you create the second repo and a fine-grained token limited to it (Actions: Read and write, to be confirmed) once the app has to start renders itself. For manual runs from the GitHub mobile app you need nothing extra.

## Option 3: make `reelwright` itself private
- Free plan: the app's GitHub Pages site would be unpublished ("Any published GitHub Pages site will be automatically unpublished"), so the PWA needs another free host (Cloudflare, later). Stars and watchers are erased. Not recommended before the app has a new home.

## For the phone test of the clip right now (nothing committed)
1. Put the clip somewhere that gives a direct https link you control and can make expire. If you want to use Supabase: create a private bucket, upload the clip, create a signed URL with a 1 hour expiry (dashboard flow unverified for me).
2. GitHub mobile or browser: Actions -> render -> Run workflow -> paste the link into `clip_url`.
3. Locally on your laptop, instead: copy the clip to `jobs/test20/local/clip.mp4`. That folder is git-ignored, so it can never be pushed. Then `cd core && npx tsx scripts/render.ts ../jobs/test20/job.json`.

## Decision needed from you
Option 2 (second private repo) vs Option 1 (Supabase) vs staying as is for tests only (test narration is not sensitive). Nothing has been changed.
