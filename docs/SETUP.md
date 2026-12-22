# Phone-run setup: start a job and fetch the video with the laptop off

Status in one line: **the pieces below are specified and the private-repo release test passed, but the Worker, the job store and the app screens that start jobs are NOT built yet.** Today the laptop is still needed (see `docs/PHONE_VS_LAPTOP.md`). Nothing in this file costs money. Pages were read on 2026-12-22; "NOT STATED" means the official page I read does not say it, and I cannot promise it is not asked later.

## 1. The design (small on purpose)
```
phone app (public, GitHub Pages)
   | HTTPS, with a passphrase you set (sent as a header, never in the URL)
Cloudflare Worker (holds all secrets; no heavy work)
   |-- Supabase: job rows (status, small JSON results)           <- optional, see 5
   |-- GitHub API (token limited to the PRIVATE jobs repo): start a workflow, read its status, stream the finished .mp4
private repo Musty325199/reelwright-jobs: GitHub Actions run find-topics / research / script / render with the model and Pixabay keys stored as that repo's Actions secrets
```
- The phone never holds an API key. Model, search and Pixabay keys live only as secrets of the private repo (Actions). The Worker holds only: the GitHub token, the Supabase secret key, the passphrase.
- Research and script generation also have to move into Actions (they need keys that today live only on your laptop). That workflow code is **not written yet**.
- Free Worker limits (official pages): 100,000 requests per day, 10 ms CPU per request (time waiting on fetches is not counted), 50 subrequests per request, 64 variables+secrets. The Worker only starts, checks and streams, so these fit; streaming a 50 MB video through it was **not tested**.

## 2. What I checked before asking you to sign up for anything
| Service | Card / phone / ID / approval / waitlist | Other facts from the official pages |
|---|---|---|
| Cloudflare (Workers Free) | Create-account steps: "Enter your Email and Password", then Create Account. **Card: NOT STATED. Phone: NOT STATED. ID: NOT STATED. Approval or waitlist: NOT STATED.** Email verification: required ("Cloudflare will automatically send an email to your address to verify"). | "By default, users have access to the Workers Free plan." Every Worker gets a workers.dev address. |
| Supabase (Free) | **Card: NOT STATED. Phone: NOT STATED. ID: NOT STATED. Approval or waitlist: NOT STATED.** (pricing page and billing page). Dashboard sign-in method (GitHub or email): NOT STATED. | 2 free projects; "Free projects are paused after 1 week of inactivity"; 500 MB database; 1 GB file storage; 50 MB max per file on Free; 5 GB egress. |
| GitHub private repo Actions | You already have the account. Included on Free: "$12 USD" of compute a month. "If your account does not have a valid payment method on file, usage is blocked once you consume the included compute usage." Card needed up front: NOT STATED. | Release files must be under 2 GiB each; no total or bandwidth limit stated. At the listed Linux price that is roughly 2,000 minutes (my arithmetic); the cloud test renders took about 2 minutes each. |

**Your rule applies at each screen:** these pages did not say a card, phone or ID is required, but they did not rule it out either. If any sign-up or dashboard screen asks for a card (even for verification), a phone number, an ID, an email approval or puts you on a waitlist, **stop, do not enter anything, and tell me which screen.** That provider is then dropped:
- If Cloudflare asks: no Worker. Fallback = you start jobs from GitHub's own website (Actions -> Run workflow), and the app only shows results. Slower, but no extra account.
- If Supabase asks: no job store. Fallback = job state lives as small files in the private repo, written by the Worker or the workflows. (Supabase is optional in this design; see 5.)

## 3. Order of work (one step at a time)
Do a step, tell me "done" or what you saw, and I give the next. Never paste a key or token into chat or into Claude Code.

**Step 1: keys as secrets of the private repo (GitHub website).** `reelwright-jobs` -> Settings -> Secrets and variables -> Actions -> New repository secret. Names (exactly): `PIXABAY_API_KEY`, `TAVILY_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`. Values come from your own `.env` file on your computer; copy them there, not into chat. Later steps will add `SUPABASE_URL` and `SUPABASE_SECRET_KEY` the same way.

**Step 2: Cloudflare (dashboard, no laptop tools).** Sign up with email and password and verify the email. Stop at any card, phone or ID screen. Then: dashboard -> Workers & Pages -> Create application. Secrets are added at: your Worker -> Settings -> Variables and Secrets -> Add -> type **Secret** -> name and value -> Deploy. Worker secrets to add: `GITHUB_TOKEN_JOBS` (step 4), `APP_PASSPHRASE` (a long phrase you choose), and, if you use Supabase, `SUPABASE_URL` and `SUPABASE_SECRET_KEY`.

**Step 3 (optional): Supabase job store.** Sign up; stop at any card, phone or ID screen. New project. Keys are shown under Settings -> API Keys. The **secret key** (`sb_secret_...`, "bypasses Row Level Security", "Never put one in a browser") goes only into the Worker secret and the private repo's Actions secret. The **publishable key is not needed**: the phone talks only to the Worker, so nothing in Supabase is exposed to the browser. Still, turn Row Level Security on for the one table, with no policies ("A table in an exposed schema without RLS is readable and writable by any role with a grant on it"). Table (spec, not yet created): `jobs(id uuid primary key, kind text, status text, input jsonb, result jsonb, run_id text, created_at timestamptz default now())`. Free projects pause after a week unused: the first job after a pause waits for you to restore it in the dashboard (restoring from the phone browser: untested).

**Step 4: the GitHub token (walk through each permission before creating it).** Create it LAST, after steps 1 to 3. Menu path (GitHub docs): profile picture -> Settings -> Developer settings -> Personal access tokens -> **Fine-grained tokens** -> Generate new token.
1. *Token name:* `reelwright-worker`.
2. *Expiration:* the docs say the default is 30 days (range 1 to 366 days, or none). Pick 90 days and put the date in your calendar: when it expires the app stops starting jobs until you make a new one. Tell me your choice.
3. *Repository access:* **Only select repositories** -> choose **only** `reelwright-jobs`. Not the public repo, not all repositories.
4. *Permissions, one at a time (names as the docs print them):*
   - **Actions: Read and write.** Why: starting a workflow ("Create a workflow dispatch event" needs Actions write) and reading its progress (Actions read). Without it the Worker cannot start or watch a job.
   - **Contents: Read-only.** Why: downloading the finished video from a private release ("Get a release asset": Contents read, per a summary of the permissions page that I could not read in full). Not Write: the workflows publish releases themselves with GitHub's built-in token, so the Worker never needs to write files.
   - **Metadata: Read-only.** The token form lists it as read-only; whether it is added for you: NOT STATED.
   - **Workflows: leave OFF.** It is only needed to create a release whose commit changes files under `.github/workflows/`; the Worker never does that.
   - Everything else: leave at "No access".
5. Generate. GitHub shows the token **once**. Copy it straight into Cloudflare (Worker -> Settings -> Variables and Secrets -> Secret `GITHUB_TOKEN_JOBS`). Do not paste it into chat, a file, or Claude Code.
6. If a call later fails with "Resource not accessible by personal access token", a permission is missing: tell me the message (never the token) and we adjust.

**Step 5: build (me), then you test from the phone.** Not written yet: the Worker (endpoints: start job, job status, download), the Supabase table or file store, workflows for find-topics, research, script and render that read their job from the store, the app screens to submit a job, approve a script and download the video, and an approval that lands in the job record instead of only in the phone's browser. When these exist, the test is: laptop off, phone on mobile data, start a job, wait, download the .mp4. Until it passes on your phone, it is not done.

## 4. Release test on the private repo (done, with what it does NOT prove)
- Workflow `release-test` in `Musty325199/reelwright-jobs` (private) made a 10 s test video and attached it to a release. Run 51172422070: success, 41 s of job time.
- Anonymous download of the browser link: **404** (the file is private).
- Authenticated download through the API with `Accept: application/octet-stream` (the way the Worker will do it): 6,555,741 bytes, valid H.264/AAC, 1080x1920, 10.0 s.
- **Not tested:** saving the .mp4 from iPhone Safari; the Worker streaming it; uploading it from YouTube Studio on a phone; the size YouTube accepts from a phone. These stay unverified until you try.
- Size note from the cloud test renders: a 17.7 s video came out at about 53 MB because film grain makes video hard to compress. A 10-minute video at that rate would be about 1.8 GB, which is under GitHub's 2 GiB file limit but heavy on mobile data. I will tune the encoder before the first long render.

## 5. Is Supabase needed at all?
Not strictly. The Actions run list already shows status, and small results could be committed to the private repo. Supabase buys a cleaner job list for the app. If any screen asks you for a card, phone or ID, skip it: the design works without it.

## 6. Rules that stay
Keys go only in your local `.env`, GitHub Actions secrets, or Cloudflare secrets. Never in chat, never in Claude Code, never committed. No sign-up proceeds past a card, phone or ID request without asking you first.
