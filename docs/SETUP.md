# Setup steps for you (Phase 5)

Honest status first: I could only read some vendor pages. Where a step could not be confirmed it says **unverified**. Nothing here costs money. For the FIRST render you need none of Cloudflare, Supabase or a token: you press "Run workflow" on GitHub yourself.

## A. First render (needed now)
1. **Your clip (optional).** The repo is PUBLIC, so a clip you add is public. Only add a clip you are happy to publish. Name it `clip.mp4`, put it in `jobs/test20/`, commit and push. No clip: the test uses stock footage on that scene.
2. **Pixabay key as a GitHub secret (optional but recommended).** GitHub repo -> Settings -> Secrets and variables -> Actions -> New repository secret. Name `PIXABAY_API_KEY`, value = your key. Without it the render falls back to Wikimedia Commons and original graphics. I never read or set secrets for you.
3. **Run it.** GitHub repo -> Actions -> `render` -> Run workflow -> keep the defaults -> Run. When it is green, open the run and download the artifact `render-output` (video.mp4, credits.txt, manifest.json). Artifacts are kept 7 days (GitHub Free allows 500 MB of artifact storage in total).

## B. Later: the app starting renders itself (not needed for the first video)
Order: Cloudflare, then Supabase, then a GitHub token.

**Cloudflare** (Workers Free: 100,000 requests/day, 10 ms CPU, 50 subrequests, 100 Workers, 5 cron triggers)
- Sign-up needs an email and a password and an email verification (from Cloudflare's docs). Card, phone or ID: **not mentioned on any page I could read**. The sign-up page itself returned 403 to my reader, so **unverified** whether it asks for more.
- Create a Worker: dashboard -> Workers & Pages -> Create application. Where secrets and API tokens are created: **unverified** (not on a readable page). Tell me when you are logged in and I will give the exact clicks from what the dashboard shows.

**Supabase** (Free: 500 MB database, 1 GB file storage, 50 MB max upload, 5 GB egress, 2 active projects; projects pause after 1 week of inactivity and are restored from the dashboard)
- No card, phone or ID is mentioned for the Free plan on the pages I read. Login methods and where the project keys are shown: **unverified**.

**GitHub token** (lets the Worker press "Run workflow")
- Settings -> Developer settings -> Fine-grained tokens -> Generate new token. Choose ONLY the `reelwright` repository. Permission needed to start a workflow: **Actions: Read and write** (likely, **unverified** in the docs I read). Set an expiry. Paste it into Cloudflare as a secret, never into chat.

## C. Render facts
- Standard GitHub runners are free for public repos; one job may run up to 6 h. Runner RAM and disk: not read, so **unverified**.
- Voice: Kokoro (`kokoro-onnx`, MIT code, Apache-2.0 model, 326 MB model downloaded once and cached). CPU use on the runner and the Linux requirements (espeak-ng is installed in the workflow): **unverified until the workflow has run**.
