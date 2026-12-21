# Free-tier limits (verified 2026-12-21)

Rule: no guessing. Each row says how it was verified:
- **Page read**: the official page was fetched and read.
- **Search summary**: a search restricted to the official domain returned the figure; the page itself was not opened. Re-read before relying on it for anything near a limit.
- **Not found**: the number was not published on a page I could reach. The adapter must learn the limit from response headers / 429s at runtime and the UI shows "quota unknown".

Free tiers change and can end without notice. The router treats every number below as a hint, never a guarantee (circuit breaker handles the rest).

## search

| Provider | Free limit | Card? | Verified | Source |
|---|---|---|---|---|
| Tavily | 1,000 credits/month, reset on the 1st. Basic search 1 credit, advanced 2. Overage only if pay-as-you-go is turned on | No | Search summary | https://docs.tavily.com/documentation/api-credits |
| Exa | $10 credit/month (about 2,500 Lite or 1,400 Auto searches), no rollover; one-time $10 onboarding bonus | No | Search summary (vendor pages/blog) | https://exa.ai/blog/best-free-web-search-apis |
| Firecrawl | 1,000 credits/month, no rollover, 2 concurrent. Search = 2 credits per 10 results. No pay-as-you-go on free | No | Search summary | https://www.firecrawl.dev/pricing |
| Diffbot | 10,000 credits/month (pricing page breakdown sums to 9,500; use 9,500 to be safe), 1 thread, 429 on exceed. Web Search API: separate token, 100,000 queries/month at 60/min, per its docs | No | Search summary | https://www.diffbot.com/pricing , https://www.diffbot.com/docs/web-search/ |
| SearXNG (self-hosted) | No vendor quota, but needs a host. Public instances rate-limit and block scripts | n/a | **Not verified.** Marked optional, last-but-one in the chain; I will only enable it if a free host is confirmed | none |
| Wikipedia API / direct fetch | Free, no key. Must send a descriptive User-Agent | No | **Not verified yet.** To read https://www.mediawiki.org/wiki/API:Etiquette before building the adapter | none |
| Brave Search | Skipped (needs a card, per your rule) | | | |

## llm

| Provider | Free limit | Card? | Verified | Source |
|---|---|---|---|---|
| Gemini (AI Studio) | **Per-model text limits are not published on the docs page.** Page lists free RPM/TPM/RPD only for specialized models (e.g. Transcribe 30/100K/300; Live 5/65K/20). RPD resets midnight Pacific; limits are per project. Forum reports say free text quotas have been cut before. **Free-tier content is used to improve Google products** | No | Page read (rate limits page; pricing page read partially) | https://aistudio.google.com/docs/rate-limits , https://aistudio.google.com/docs/pricing (ai.google.dev redirects here) |
| Groq | A table of 10 RPM / 100 RPD / 8K TPM / 200K TPD for gpt-oss-120b/20b, qwen3.8-27b, etc. **The page does not say whether this is the Free or Developer plan** ("limits shown are the base limits for the Developer plan"). Treat 100 RPD as the planning ceiling. Card and data-use terms not shown on that page | Not shown | Page read, ambiguous | https://console.groq.com/docs/rate-limits |
| OpenRouter | `:free` models: 20 requests/min; 50 requests/day with no purchased credits (1,000/day only after buying at least $10 in credits). Failed requests count. One shared cap across all `:free` models | No for 50/day | Search summary, matches FAQ + pricing page | https://openrouter.ai/docs/faq |
| Mistral | **No free API usage.** "Free mode" has no API usage; model requests return HTTP 402 until pay-as-you-go is enabled (prepaid credits) or a paid plan is chosen | Yes, to call the API | Page read | https://docs.mistral.ai/deployment/laplateforme/tier/ |

**Decision:** Mistral is **dropped** from the llm chain (it needs payment). Chain becomes Gemini -> Groq -> OpenRouter `:free`. If all are exhausted the job pauses, saves state and resumes at the earliest reset (Gemini midnight Pacific, OpenRouter daily). OpenRouter's realistic free budget is 50 requests/day, so it is a last resort. **Privacy:** Gemini free tier uses content to improve Google products, so only public research text is ever sent; the UI says so.

## stock_video / stock_image

| Provider | Free limit | License / attribution | Verified | Source |
|---|---|---|---|---|
| Pexels | 200 requests/hour, 20,000/month. Limit increases are currently paused | Free license; credit with link recommended and required for higher limits. We always store and print credits | Search summary | https://www.pexels.com/api/documentation/ |
| Pixabay | 100 requests per 60 s per key; responses must be **cached 24 h**; no systematic mass downloads | Pixabay Content License (verify per asset at fetch time) | Search summary | https://pixabay.com/api/docs/ |
| Coverr | 50 requests/hour for demo apps, 2,000/hour for production apps. **Attribution conflicts between pages:** developer page says API content requires attribution; the homepage says none. We assume attribution is required and credit "Videos by Coverr" | Commercial use allowed | Search summary, conflict unresolved | https://coverr.co/developers |
| Openverse | Free; anonymous and authenticated tiers exist (standard tier unlocked by registering an app); exact numbers **not found**. Read rate-limit headers at runtime. Keep creator, license and source URL for every image | Per-image CC licenses; attribution stored | Search summary, numbers not found | https://docs.openverse.org/api/reference/authentication_and_throttling.html |

## tts

| Provider | Limit | License | Verified | Source |
|---|---|---|---|---|
| Gemini TTS | Pricing page summary says several Flash TTS models are "free of charge", Pro TTS is not on free. **No RPM/RPD figures were shown, and I did not read that section verbatim.** Free-tier content is used to improve products. Per your rule it stays **off** until I confirm the free TTS limits from the page itself | | **Unconfirmed** | https://aistudio.google.com/docs/pricing |
| Kokoro ONNX | Local in the render job, no key, no quota | Weights Apache 2.0; kokoro-onnx wrapper MIT; phonemizer path uses espeak-ng (GPL), which we call, not redistribute | Search summary | https://github.com/thewh1teagle/kokoro-onnx |
| Piper | Local, no quota | **Engine GPL-3.0-or-later. Voices carry their own dataset licenses; some (the lessac line) restrict use to research.** Only voices with a verified permissive license may be offered; otherwise Piper stays off | Search summary | https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/LICENSING.md |

**Decision:** default chain is Kokoro first (confirmed free, no key), Piper only with license-checked voices, Gemini TTS only after the free limits are confirmed.

## render / hosting / data

| Service | Limit | Verified | Source |
|---|---|---|---|
| GitHub Actions, public repo, standard runners | Free; job max 6 h; workflow run max 35 days. Some pages still cite 2,000 minutes on Free; current page expresses an included $12 compute amount. A community thread says public-repo standard runners are not metered (informal) | Search summary | https://docs.github.com/en/actions/reference/limits |
| Artifacts | GitHub Free storage **500 MB, shared with Packages**; default retention 90 days (max 90 for public repos). Long videos can exceed this, so the plan is **release assets** as the main delivery path and artifacts only for short test renders | Search summary | https://docs.github.com/en/billing/concepts/product-billing/github-actions |
| GitHub Pages | Used for the preview now; fine for static hosting | (deployed and verified) | https://musty325199.github.io/reelwright/ |
| Supabase (job store) | 500 MB database per project; 2 active free projects; **project pauses after a week of low activity** (paused projects restorable; docs say 1 year, an older changelog said 90 days). No card | Search summary | https://supabase.com/docs/guides/platform/free-project-pausing |
| Cloudflare Workers (API layer) | 100,000 requests/day (reset midnight UTC); 10 ms CPU per request (waiting on network not counted); 50 subrequests per invocation; KV free: 100,000 reads/day, 1,000 writes/day | Search summary | https://developers.cloudflare.com/workers/platform/limits/ |

## Consequences for the design
- Free quotas are small (OpenRouter 50/day, Groq about 100/day, Tavily 1,000/month). One full video must stay well under them; the router logs usage per provider and the UI shows it.
- Supabase pausing means the app should ping the project on open and show "waking up" honestly.
- Artifacts cap means long-form MP4s ship as GitHub **release assets**, and the Package screen links to them.
- Anything marked Unconfirmed or Not found is shown in the Providers screen as "quota unknown" instead of an invented number.

## Still to verify before the related phase
- Wikipedia API etiquette and rate limits (before Phase 3)
- Openverse exact limits, Coverr attribution wording in its API docs (before Phase 2 adapters)
- Gemini TTS free limits, read verbatim (before enabling it)
- Groq: which plan the published table belongs to
- Whether a free SearXNG host exists (optional)
- GitHub release asset size limit (before Phase 5)
