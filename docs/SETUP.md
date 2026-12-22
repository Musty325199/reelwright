# Phone-run setup: start a job and fetch the video with the laptop off

**Status (22 Dec, round 10).** The Worker, the job files, the workflows, the deploy workflow and the four app screens are built and pass their tests **with mocks only**. Nothing has been run against a real Cloudflare account yet, because the accounts do not exist. Until the live steps in section 5 pass on your phone, "start a job from my phone with the laptop off" is **not proven**. Pages were read on 2026-12-22; "NOT STATED" means the official page I read does not say it, and I cannot promise it is not asked later.

You can follow this on your phone. Everything is done in a browser: GitHub's website, Cloudflare's dashboard and the app. No terminal.

## 0. How it fits together (Supabase is gone)
```
phone app (public, GitHub Pages)  -- HTTPS, passphrase in a header (never in a link) -->  Cloudflare Worker
Cloudflare Worker  -- GitHub API, one scoped token -->  private repo Musty325199/reelwright-jobs
   start a job  = start a workflow (the workflow writes jobs/<id>/*.json)
   read status  = read jobs/<id>/status.json
   approve      = start the "approve" workflow (it writes jobs/<id>/approval.json)
   download     = ask GitHub for a short-lived link and hand THAT link to the phone
private repo workflows: find topics, research, script, render. Keys live only as that repo's Actions secrets.
```
- **Job state is small files in the private repo** (`request.json`, `status.json`, `result.json`, `table.json`, `approval.json`). Supabase steps are removed. I would bring it back only for a blocker, and I found none: job state is a few KB per job, the workflows write it, the Worker only reads it.
- **The Worker never writes to the repo.** So its token needs Contents **read-only**, not write.
- **Approval lands in the job record in the private repo** (`approval.json`), not only in the phone. The render workflow re-checks it from the files: the script on file must hash to the approved hash, and the facts must have been approved first. A script cannot be written before its facts are approved, and no video can be made from a script that was not approved or that changed after approval.
- Code: `worker/` (the Worker), `jobs-repo/` (the workflows and `.gitignore` that go in the private repo), `core/src/jobs.ts` and `core/scripts/job-runner.ts` (the job logic), `.github/workflows/deploy-worker.yml` (deploys the Worker from GitHub), `app/src/screens/Phone.tsx` and `PhoneJob.tsx` (the screens).

## 1. What I tested about the download (so the Worker does not stream video)
Measured on 22 Dec with a real private release file (6.5 MB test video), using my own GitHub login token:
- `GET /repos/.../releases/assets/{id}` with `Accept: application/octet-stream` answers **302 Found** with a `Location` to `release-assets.githubusercontent.com`, a signed link.
- The link carries an expiry (`se=`) **1 hour** after the request. Fetching the link with **no Authorization header** returned **200** and all 6,555,741 bytes; with a Range header it returned **206** (resumable). It sets `Content-Disposition: attachment; filename=release-test.mp4`, so the phone saves it with the right name.
- So the Worker returns that link as JSON (`{url, name, expiresInSeconds}`) and the phone downloads **straight from GitHub**. Nothing passes through the Worker. The self-test checks the 302 on your real token.
- **Not tested:** that the link really stops working after the hour; saving the file in iPhone Safari or Chrome on Android; the size YouTube accepts from a phone.
- **Which token the earlier release test used:** my GitHub CLI login (an OAuth token for your GitHub account, broad access, refreshed by the tool). It was **not** the scoped token below. The scoped token has not been created and has never been tested; the self-test is what tests it.

## 2. What I checked before asking you to sign up for anything
| Service | Card / phone / ID / approval / waitlist | Other facts from official pages |
|---|---|---|
| Cloudflare (Workers Free) | Create-account steps: email and password, then email verification. **Card: NOT STATED. Phone: NOT STATED. ID: NOT STATED. Approval or waitlist: NOT STATED.** | Workers Free: 100,000 requests a day, 10 ms CPU per request. A Worker gets a `workers.dev` address. |
| Cloudflare KV (the lock counters) | **Card, phone, ID: NOT STATED** on the KV pages. | "Workers KV is included in both the Free and Paid Workers plans." Free: 100,000 reads a day, 1,000 writes a day, 1 GB. |
| GitHub private repo Actions | You already have the account. $12 of free compute a month; "usage is blocked once you consume the included compute usage" without a payment method. Card up front: NOT STATED. | Release files under 2 GiB each. |

**Your rule applies at every screen.** These pages did not say a card, phone, ID or approval is needed, and they did not rule it out. If any screen asks for a card (even for verification), a phone number, an ID, an email approval, or puts you on a waitlist: **stop, enter nothing, and tell me which screen.** That provider is then dropped. If Cloudflare asks, there is no Worker, and the fallback is starting jobs from GitHub's own website (Actions, Run workflow) with the app showing results.

## 3. Wrong passphrases (what the Worker does)
5 wrong tries from one address within 10 minutes lock that address for 30 minutes (even the right passphrase is refused while locked). 30 wrong tries from anywhere within an hour lock everyone for an hour. The counters live in KV. If KV refuses a write (free plan: 1,000 writes a day) the Worker **fails closed** (it refuses everyone), so someone hammering it can lock you out for the rest of the day, but cannot get in. Correct requests write nothing.

## 4. Steps for tonight, from your phone, one at a time
Do a step, tell me "done" or what you saw. **Never paste a key, token or passphrase into chat or into Claude Code.** Not in this file either.

### Step 1: the keys, as secrets of the private repo (GitHub website)
Open `reelwright-jobs` -> Settings -> Secrets and variables -> Actions -> New repository secret. Add four secrets, names exactly:
`PIXABAY_API_KEY`, `TAVILY_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`.

**You can copy each key from its provider's own key page on your phone**: log in to that provider in the browser, open its API-key page, long-press the key, Copy, switch to the GitHub tab, paste into the secret's value box. Do not go through chat, notes you share, or Claude Code. If a provider only shows a key once, when you create it, make a new key there and copy it straight into GitHub; the old key stays in your laptop `.env` and still works. Where each key page is (from memory; I did not re-open them today, so if one differs tell me where you landed): Pixabay (API documentation page when logged in), Tavily (dashboard), Google AI Studio (API keys), Groq (console, API keys). Phone browsers sometimes hide the secret form: if so, use "Desktop site" in the browser menu (the mobile secrets page is **untested** by me).

### Step 2: the Cloudflare account only (no Worker yet)
Go to Cloudflare, create an account with email and password, verify the email. **Stop at any screen that asks for a card, phone number, ID, email approval or a waitlist, and tell me which one.** Do not pick a paid plan. Do not create anything else yet.

### Step 3: deploy the Worker from GitHub (public repo `Musty325199/reelwright`)
1. Cloudflare dashboard -> your profile -> API Tokens -> Create Token -> template **Edit Cloudflare Workers**. The templates page lists it as: Workers Scripts (Edit), Workers KV Storage (Edit), Workers Routes (Edit, zone), Workers Tail (Read), Workers R2 Storage (Edit), Account Settings (Read), User Details (Read), User Memberships (Read). The deploy needs Scripts and KV. Create it and copy it straight into the next step. Also copy your **Account ID** (dashboard, Workers & Pages, right-hand panel).
2. Public repo `reelwright` -> Settings -> Secrets and variables -> Actions -> New repository secret: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, and `APP_PASSPHRASE` (a long phrase you invent; this is what the app will ask for).
3. Actions -> **deploy-worker** -> Run workflow. It checks the secret names (never values), finds or creates the lock store (a KV namespace named `reelwright-lock`), deploys, sets the secrets on the Worker, and prints the Worker address in the run's summary.
4. If the run stops with a message about a workers.dev subdomain, tell me the message. (Whether a first deploy registers one automatically in CI is **untested**.)

### Step 4: connect the app to the Worker
App -> New video -> "Run it from your phone" (or the address `#/phone`). Paste the Worker address and the passphrase. Tap **Check connection**. Until the GitHub token exists it will say the Worker is not fully set up. That is expected.

### Step 5: the GitHub token (create it LAST; the Worker and its self-test already exist)
Menu path (GitHub docs): profile picture -> Settings -> Developer settings -> Personal access tokens -> **Fine-grained tokens** -> Generate new token. Walk through each field with me:
1. *Name:* `reelwright-worker`.
2. *Expiration:* the docs say the default is 30 days (1 to 366, or none). Pick 90 days and set a calendar reminder; when it expires the app stops starting jobs until you make a new one. Tell me your choice.
3. *Repository access:* **Only select repositories** -> only `reelwright-jobs`. Not the public repo, not all repositories.
4. *Permissions:*
   - **Actions: Read and write.** Starting a workflow and reading its progress.
   - **Contents: Read-only.** Reading the job files and asking for the download link. Not Write: the workflows write the files with GitHub's own built-in token.
   - **Metadata: Read-only.** Listed read-only on the token form. Whether GitHub adds it for you: NOT STATED.
   - **Workflows: leave off.** Everything else: "No access".
   I could not confirm these names against GitHub's endpoint pages (they list permissions only for classic tokens), so the self-test is what proves them.
5. Generate. GitHub shows it **once**. Copy it into the public repo's Actions secrets as **`JOBS_GITHUB_TOKEN`**. Not into chat, not into Claude Code.
6. Actions -> deploy-worker -> Run workflow again. It sets the token on the Worker and then **runs the self-test**; the result is in the run's summary (pass, fail or skipped for each call; never the token).

### Step 6: the self-test, in the app
Phone run -> **Run self-test**. Each call shows Passed, Failed or Skipped, with HTTP status and, on a failure, the permission to fix. It checks: repo is reachable and private; files can be read; workflows can be listed and the four workflow files exist; runs can be read; a harmless `ping` workflow can be started; releases can be listed; the download link is a 302 to GitHub (skipped until a release exists); the token's expiry date; and that the lock store works. If one fails, tell me the line (never the token).

### Step 7: a real job
Start with **Find topics** (about 12 searches), then **Research a topic**, read and approve the facts, **Write a script**, read and approve it, **Make the video**, then **Download**. MoviePass: do not start a script or video for it until you have approved the facts.

## 5. What is and is not proven
Tested with mocks and local tests (core 447 tests, app tests at 320, 390, 430 px light and dark): passphrase checking, lockout, rate limit, fail-closed, header-only passphrase, CORS, job start and approve, the approval gates, the download link handoff, self-test results, workflow inputs matching what the Worker sends, no input interpolated into a script, the screens.

**Not tested live (needs the accounts):**
- Deploying with the workflow (KV find-or-create through Cloudflare's API, `wrangler deploy`, setting secrets, the workers.dev address).
- The Worker running on Cloudflare with real KV (limits as stated above).
- **Run live on 22 Dec (no keys needed):** in the private repo, `ping` (success), `job` with kind topics and no secrets (run 51184517087: stopped with "Missing Actions secret(s): TAVILY_API_KEY, GEMINI_API_KEY, GROQ_API_KEY" and committed that status back to `jobs/<id>/status.json`), and `approve` on a job that cannot be approved (refused in plain words, recorded). That proves checkout of both repos, `npm ci`, the runner, the missing-secret message and the commit-back.
- **Not run:** research and script with real keys, and the whole `render` workflow (Kokoro, ffmpeg, release creation, release asset id written to status).
- The scoped token and every permission name.
- Saving the video from iPhone Safari or Android Chrome; uploading it to YouTube Studio from a phone.
- Mobile GitHub website: adding secrets and starting workflows from a phone browser.

**What the phone render cannot do yet:** upload your own clip or photo for a shot, or use the shot review. It renders from licensed stock (Pixabay) and drawn cards. If any shot would be a placeholder the render stops with "N shot(s) still show a placeholder" and the job shows as Stopped.

## 6. Rules that stay
Keys go only in your local `.env`, GitHub Actions secrets or Cloudflare secrets. Never in chat, never in Claude Code, never committed. No sign-up proceeds past a card, phone or ID request without asking you first. Nothing here guarantees views or income.
