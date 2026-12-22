# Private render repo and delivery to your iPhone (plan, nothing created yet)

Sources: docs.github.com, developers.cloudflare.com, supabase.com, read 2026-12-22. "Not stated" = I read the page and it does not say.

## A. Private repo checks (your item 5)
| Question | What the docs say |
|---|---|
| (a) Free private-repo minutes without a card | Included usage covers private repos "on all plans". Free plan: **$12 of compute per month** and 500 MB artifact storage. "If your account does not have a valid payment method on file, usage is blocked once you consume the included compute usage." So no card is needed to use the included amount, and without one, jobs stop at the limit instead of billing. The page does not literally say "no card needed to start", so this is my reading. |
| (b) Release assets | Each file **under 2 GiB**, up to 1,000 assets per release, "no limit on the total size of a release, nor bandwidth usage". Who may download from a private repo and whether assets expire: **not stated** on the pages I read. |
| (b) Artifacts | Free: **500 MB** total, shared with Packages, cannot be raised by support. Retention default 90 days; the private-repo range (1 to 400 days) came from a model summary of a truncated page, so treat it as **unverified**. Per-file artifact size and what happens over quota: not stated. |
| (c) Runner hardware | Private repo, standard Linux: **2 CPU, 8 GB RAM, 14 GB disk**. Public repo, same label: 4 CPU, 16 GB. So private runs on half the CPU of what I have measured so far. |
| (c) Time for a 6 to 8 minute 1080p render | Measured, see the table in `docs/PROGRESS.md` (long-form timing job on the public 4-CPU runner), then my estimate for the 2-CPU private runner. |

## B. What you would do yourself (I create nothing until you confirm)
1. GitHub -> top right "+" -> New repository. Name `reelwright-render`. Visibility **Private**. Add no files. Create.
2. In that repo: Settings -> Actions -> General: leave defaults. Settings -> Secrets and variables -> Actions: add `PIXABAY_API_KEY` (same key as before).
3. Tell me "repo created". I then push the render workflow, runner scripts, job files and the locked shot plans to it. The app repo `reelwright` stays public (GitHub Pages).
4. Token for the app later (only when the app must start renders itself): Settings (your profile) -> Developer settings -> Fine-grained tokens -> Generate new token. Resource owner: you. Repository access: **Only select repositories -> reelwright-render**. Permissions: **Actions: Read and write** (start workflows and list runs) and **Contents: Read and write** (release assets). Expiry 90 days. These two permission names are what I expect but could NOT confirm from the docs pages I could read (the dispatch endpoint page only says classic tokens need the `repo` scope), so check the list GitHub shows and tell me what you see before you generate anything. Never paste the token in chat; it goes into Cloudflare as a secret.

## C. Delivery of the finished .mp4 to your iPhone
| Option | Works on iPhone? | Limits (from docs) | Verdict |
|---|---|---|---|
| **Release asset in the private repo** (workflow attaches `video.mp4` + `preview.jpg`; link `github.com/<you>/reelwright-render/releases`) | Opening the release page in Safari while signed in to GitHub should offer the file; this is **not stated in the docs, test needed** | under 2 GiB per file, no bandwidth limit stated | Best fit: nothing extra to sign up for, covers long form |
| Actions artifact | Downloads as a **.zip** (extra unzip step in Files) | 500 MB total, 90-day default retention | Fallback only |
| Supabase signed link | Direct link, works in Safari | **50 MB per file** on Free, so Shorts only | Not for long form |
| Cloudflare R2 signed link | Direct link, works in Safari | 10 GB storage, 1M writes and 10M reads a month free, egress free, links valid up to 7 days. Whether a payment method is needed: **not stated** on the pricing page, check the dashboard | Possible later if release assets do not work from Safari |
- Where a Safari download lands: Files -> Downloads (Apple's iPhone guide, a summary of the page). Whether you can save an .mp4 from Files to Photos, and YouTube's upload size limits: **I could not read those pages**, so I am not stating them. Test once with the 20-second video.
- Built so far: the workflow can attach the video, a preview frame and the credits to a release (input `publish_release`, default off). The app's "download link" screen needs the Cloudflare API layer, which does not exist yet; until then the link is on the workflow run page.

## D. Call budget for the Antwerp run (item 8; nothing is run until limits reset and you approve)
Measured limits: Groq 100 requests per day per model (3 models = 300), 8K tokens per minute; Gemini's daily quota was gone after about 17 requests.
| Stage | Calls | Notes |
|---|---|---|
| Research, 8 to 12 pages | 12 to 14 extraction calls (+2 repairs) | done once, saved, replayed offline afterwards |
| Script: packaging, outline, script | 7 to 9, up to 3 repair rounds | needs about 60 s pause between rounds (tokens per minute) |
| Reserve for one full redo | same again | stays inside Groq's 300 per day |
Plan: start the day on Gemini for packaging and script (fresh daily quota), fall back to the three Groq models, 75 s pause between stages, cap 60 calls in total, stop and ask instead of retrying when two providers fail in a row. Total expected: about 30 calls.
