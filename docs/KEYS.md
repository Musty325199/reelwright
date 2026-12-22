# Keys, sign-ups and where each value goes

Written 2026-12-22. Sign-up facts were read from each provider's own pages that day. "Not stated" means the page I could read did not say, NOT that it is free of the requirement: where a sign-up page itself could not be read, that is marked. Check the screen in front of you before entering a card, phone number or ID, and stop if it asks for one that is not listed here.

## Where values go

| Place | Used for | When |
|---|---|---|
| **Local `.env`** (repo root, git-ignored; copy `.env.example`) | Running the smoke test and local development | Now |
| **GitHub repository secrets** (Settings > Secrets and variables > Actions) | The render job running in GitHub Actions | Phase 5 (stock keys and anything the render job calls) |
| **Cloudflare Worker secrets** (`wrangler secret put NAME`, or dashboard) | The API layer that holds search/LLM keys so the phone app never sees them | When we set up Cloudflare (you create the account then) |

Never paste a key into chat. Never commit `.env`. The browser app never receives a key.

## Variable names (exact)

| Variable | Provider | Required? | `.env` | GitHub secret (render job) | Worker secret |
|---|---|---|---|---|---|
| `TAVILY_API_KEY` | Tavily (search + extract) | recommended | yes | no | yes |
| `EXA_API_KEY` | Exa (search + contents) | optional | yes | no | yes |
| `FIRECRAWL_API_KEY` | Firecrawl (search + scrape) | optional | yes | no | yes |
| `DIFFBOT_TOKEN` | Diffbot | optional | yes | no | yes |
| `SEARXNG_URL` | your own SearXNG instance | optional | yes | no | yes |
| `GEMINI_API_KEY` | Google AI Studio (LLM; TTS later) | recommended | yes | only if Gemini TTS is used in the job | yes |
| `GROQ_API_KEY` | Groq (one key serves three registered models: gpt-oss-20b, gpt-oss-120b, qwen3.8-27b; each has its own 100 requests/day and 8,000 tokens/minute) | recommended | yes | no | yes |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | OpenRouter (model id must end in `:free`) | optional | yes | no | yes |
| `CF_ACCOUNT_ID`, `CF_API_TOKEN` | Cloudflare Workers AI | optional | yes | no | not needed (Worker has a native AI binding) |
| `PIXABAY_API_KEY` | Pixabay (video + images) | recommended | yes | yes | yes |
| `OPENVERSE_TOKEN` | Openverse (works without it) | optional | yes | no | yes |
| `GH_DISPATCH_TOKEN`, `GH_REPO`, `GH_REF` | GitHub: start render runs | Phase 5 | yes | **no** (it is the caller's secret) | yes |

`GH_REPO` is `Musty325199/reelwright` and `GH_REF` is `main`. They are not secrets.
GitHub forbids repository secret names that start with `GITHUB_`; none of ours do.

## Sign-up facts, in the order I suggest you create them

Order is by how much Phase 3 needs: something to search, something to write, then stock footage later.

| # | Provider | Card? | Phone? | ID? | Evidence and gaps |
|---|---|---|---|---|---|
| 1 | **Google AI Studio (Gemini)** | Not stated for the free tier | Not stated; **some accounts or projects are asked for a QR-code mobile-device check** (a code scanned with a phone, not an SMS; needs Android, or iOS 16.4+) | Not stated | Needs a Google account. New keys created since 2026-05-28 are "auth keys" tied to a service account; my adapter sends the `x-goog-api-key` header and that must be confirmed by the smoke test. |
| 2 | **Tavily** | Pricing page: "No credit card required" | Not stated (sign-up page could not be read) | Not stated | The only first-hand statement is the pricing page. |
| 3 | **Groq** | Card only to upgrade | Not stated (sign-up page could not be read) | Not stated | |
| 4 | **Pixabay** | Not mentioned | Not mentioned | Not mentioned | Register with email or Facebook; the key is shown after login. |
| 5 | **Cloudflare (Workers AI, and the API layer later)** | Not stated | Not stated | Not stated | Account = email, password, email verification. The sign-up page returned 403 to my reader, and the Workers AI token step was not verified. You create this account later. |
| 6 | **OpenRouter** | Not stated for creating a key | Not stated | Not stated | Free models are capped at 50 requests/day unless you buy credits. Keys at openrouter.ai/keys. |
| 7 | **Exa** | Pricing page: "No payment method required" | Not stated (sign-up page could not be read; dashboard returned 429) | Not stated | |
| 8 | **Firecrawl** | "no credit card required" | Not stated | Not stated | Sign-in with email, GitHub, ChatGPT or Google. |
| 9 | **Diffbot** | "No credit card required" | Not stated | Not stated | Form asks name, role and use case; email activation. |
| - | **Removed: Pexels, Coverr** | | | | Pexels: "New API key issuance is currently paused and cannot be requested." Coverr: key only by emailing the company. Both break the rule "instant self-serve, no card, no email", so neither is in any chain (Pexels adapter kept, disabled; Coverr deleted). |

## Run the smoke test

```
cd core
npm install                   (first time only)
copy ..\.env.example ..\.env  (PowerShell: Copy-Item ..\.env.example ..\.env), then edit .env
npm run smoke -- --list       (no network; shows what is ready and what is missing)
npm run smoke                 (ONE real call per adapter that has its key)
npm run smoke -- --only groq --verbose
```

Each line shows PASS/FAIL/SKIP, the HTTP status and what came back. A missing key is SKIP, not a failure. Output never contains a key: values from `.env` are masked and URLs are printed without their query string. `--verbose` shows the start of a provider's error body and the top-level field names of a successful response, which is how I will check the open mismatches (429 bodies for Exa, Firecrawl and Gemini; OpenRouter rate-limit headers; Workers AI response field) once your first keys work. Render is a read-only check and never starts a workflow.

## Provider facts measured with the first real keys (2026-12-22)
- **Groq**: 100 requests per DAY per model (separate counters), 8,000 tokens per MINUTE; Llama models are not available on this key. Registered: `groq` = gpt-oss-20b, `groq_120b`, `groq_qwen`. See LIMITS.md for the call budget of one video.
- **Wikimedia Commons**: no key. Needs the descriptive User-Agent already set in the adapter; accepts only CC BY, CC BY-SA, CC0 and public domain.
- **Openverse**: not registered; works anonymously at about 10 searches/day. `npm run smoke` skips it unless you pass `--only openverse`.
- **Replay without spending quota**: `cd core && npm run replay` re-runs the fact checks on the pages saved by the last live run (`core/runs/`, git-ignored). It makes no provider calls.
