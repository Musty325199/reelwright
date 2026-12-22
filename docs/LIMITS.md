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
| Diffbot | 10,000 credits/month (pricing table sums to 9,500; planning figure 9,500), 60 requests/min, no concurrency, 1 credit per web-search query, 429 on exceed. **Endpoint read from docs 2026-12-21:** `GET https://llm.diffbot.com/api/v1/web_search?text=...`, header `Authorization: Bearer <token>`; results use `pageUrl`, `title`, `content`. The 100,000-queries figure in an earlier search summary conflicts with the docs and is **not used** | No | Search summary | https://www.diffbot.com/docs/web-search/ , https://www.diffbot.com/pricing |
| SearXNG (self-hosted) | No vendor quota, but needs a host. Public instances rate-limit and block scripts | n/a | **Not verified.** Marked optional, last-but-one in the chain; I will only enable it if a free host is confirmed | none |
| Wikipedia API / direct fetch | Free, no key. Must send a descriptive User-Agent | No | **Not verified yet.** To read https://www.mediawiki.org/wiki/API:Etiquette before building the adapter | none |
| Brave Search | Skipped (needs a card, per your rule) | | | |

## llm

| Provider | Free limit | Card? | Verified | Source |
|---|---|---|---|---|
| Gemini (AI Studio) | **Per-model text limits are not published on the docs page.** Page lists free RPM/TPM/RPD only for specialized models (e.g. Transcribe 30/100K/300; Live 5/65K/20). RPD resets midnight Pacific; limits are per project. Forum reports say free text quotas have been cut before. **Free-tier content is used to improve Google products** | No | Page read (rate limits page; pricing page read partially) | https://aistudio.google.com/docs/rate-limits , https://aistudio.google.com/docs/pricing (ai.google.dev redirects here) |
| Groq | A table of 10 RPM / 100 RPD / 8K TPM / 200K TPD for gpt-oss-120b/20b, qwen3.8-27b, etc. **The page does not say whether this is the Free or Developer plan** ("limits shown are the base limits for the Developer plan"). Treat 100 RPD as the planning ceiling. Card and data-use terms not shown on that page | Not shown | Page read, ambiguous | https://console.groq.com/docs/rate-limits |
| OpenRouter | `:free` models: 20 requests/min; 50 requests/day with no purchased credits (1,000/day only after buying at least $10 in credits). Failed requests count. One shared cap across all `:free` models | No for 50/day | Search summary, matches FAQ + pricing page | https://openrouter.ai/docs/faq |
| Cloudflare Workers AI (4th and last fallback) | 10,000 Neurons/day free, reset 00:00 UTC, no card (pricing page dateModified 2026-12-14). **Not every model is free:** Kimi K2.6/K2.7-code, GLM 5.2/5.3/5.3-flash, DeepSeek V4 flash/pro variants and Inkling 2 small need a paid billing method. Default `@cf/openai/gpt-oss-20b` (18,182 / 27,273 neurons per M input / output tokens, about 150 calls/day at 2k in / 1k out). Llama 3.3 70B fp8-fast costs 26,668 / 204,805 (about 38 calls/day). Over the limit: requests fail. Quota shown as unknown (unit is neurons) | No | Page read | https://developers.cloudflare.com/workers-ai/platform/pricing/ |
| GitHub Models | **RETIRED.** GitHub's docs: "As of July 30, 2026, GitHub Models has been fully retired" (playground, catalog, inference API, BYOK). **Removed from the chain** | n/a | Page read 2026-12-22 | https://docs.github.com/en/rest/models/inference |
| Mistral | **No free API usage.** "Free mode" has no API usage; model requests return HTTP 402 until pay-as-you-go is enabled (prepaid credits) or a paid plan is chosen | Yes, to call the API | Page read | https://docs.mistral.ai/deployment/laplateforme/tier/ |

**Decision:** Mistral is **dropped** (it needs payment). Chain: Gemini -> Groq -> OpenRouter `:free` -> Cloudflare Workers AI. **GitHub Models was retired on 2026-07-30 and is out.** OpenRouter needs `OPENROUTER_MODEL` (its free list rotates and my earlier default was no longer listed); Workers AI works with its default model. If all four are exhausted the job pauses, or you use manual LLM mode. If all are exhausted the job pauses, saves state and resumes at the earliest reset (Gemini midnight Pacific, OpenRouter daily). OpenRouter's realistic free budget is 50 requests/day, so it is a last resort. **Privacy:** Gemini free tier uses content to improve Google products, so only public research text is ever sent; the UI says so.

## stock_video / stock_image

| Provider | Free limit | License / attribution | Verified | Source |
|---|---|---|---|---|
| ~~Pexels~~ | REMOVED from chains 2026-12-22: new key issuance paused. Adapter kept, disabled. | | |
| Pixabay | 100 requests per 60 s per key; responses must be **cached 24 h**; no systematic mass downloads | Pixabay Content License (verify per asset at fetch time) | Search summary | https://pixabay.com/api/docs/ |
| ~~Coverr~~ | REMOVED 2026-12-22: API keys are not self-serve (email required). Adapter deleted. | | |
| Openverse | Free; anonymous and authenticated tiers exist (`standard` tier is unlocked by authenticating). **The throttling page was read in full on 2026-12-21 and publishes no numbers**; token endpoint is documented elsewhere (https://api.openverse.org/v1/). Read rate-limit headers at runtime, quota shown as unknown. Keep creator, license and source URL for every image | Per-image CC licenses; attribution stored | **Page read**, no numbers published | https://docs.openverse.org/api/reference/authentication_and_throttling.html |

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
- Openverse: token endpoint (https://api.openverse.org/v1/ Register and Authenticate section); numbers are not published
- Live smoke test of every adapter once you add keys (Phase 3). All request shapes are now doc-verified (table below) but still only mock-tested
- Default model names change often; all are env-overridable
- Gemini TTS free limits, read verbatim (before enabling it)
- Groq: which plan the published table belongs to
- Whether a free SearXNG host exists (optional)
- Exa/Firecrawl/Tavily rate-limit headers, Exa 429 body, OpenRouter rate-limit headers, Workers AI response field, Gemini 429 body: not shown in the docs; handled by status code and Retry-After only
- GitHub release asset size limit (before Phase 5)

## API reference verification (2026-12-22)
Every adapter's request/response shape was re-read from the official reference; the URL is also in a comment at the top of each adapter file, and `core/tests/contract.test.ts` pins every request to it. "Verified" means the shape matches the docs, not that a live call succeeded (that needs your keys).

| Adapter | Docs read | What changed vs my memory-based version |
|---|---|---|
| Tavily | https://docs.tavily.com/documentation/api-reference/endpoint/search , /extract | max_results capped at 20; published dates need `include_published_date`; **432 = plan limit, 433 = pay-go limit** (now treated as quota); 429 has Retry-After; 434 flex capacity |
| Exa | https://docs.exa.ai/reference/search , /get-contents | Shape matched. Error envelope `{requestId,error,tag}`; 402 = out of credits; no `score` field in results |
| Firecrawl | https://docs.firecrawl.dev/api-reference/endpoint/search , /scrape | **Moved to `/v2/search`; results at `data.web`** (I used v1). 429 body is `{"error": "..."}` with no Retry-After |
| Groq | https://console.groq.com/docs/api-reference#chat-create , /rate-limits , /models | **`max_tokens` is deprecated, now `max_completion_tokens`**. Headers `x-ratelimit-*-requests` are per day; `retry-after` only on 429. gpt-oss-20b/120b listed |
| OpenRouter | https://openrouter.ai/docs/api-reference/chat-completion , /collections/free-models | **My default free model is no longer listed**; free ids rotate, so there is no default and the adapter stays off until you set `OPENROUTER_MODEL`. `max_completion_tokens`. Error `{error:{code,message}}` |
| Pexels | https://www.pexels.com/api/documentation/ | **Video search moved to `/v1/videos/search`** (old path deprecated). per_page max 80. Rate-limit headers are monthly, only on 2xx. Rule: prominent link to Pexels + credit photographers |
| Pixabay | https://pixabay.com/api/docs/ | Shape matched. **Images must be downloaded, permanent hotlinking is not allowed**; videos may be embedded but storing is recommended; `large` video url can be empty. Must show where results come from |
| Openverse | https://api.openverse.org/v1/schema/?format=json (the docs pages did not contain these details) | Shape matched. No page_size maximum listed. Token: `POST /v1/auth_tokens/token/` (form, client_credentials). `GET /v1/rate_limit/` reports usage. No numeric limits published |
| Gemini | https://aistudio.google.com/api-reference/generate-content , /docs/models , /docs/speech-generation , /docs/api-errors | **`gemini-2.5-*` are deprecated**; default now `gemini-3.8-flash` (env-overridable). Structured output field is `responseJsonSchema`. TTS guide now uses the Interactions API, so the TTS adapter stays off. 429 body shape is not documented |
| Workers AI | https://developers.cloudflare.com/workers-ai/get-started/rest-api/ , /models/gpt-oss-20b/ , /platform/pricing/ | `llama-3.1-8b-instruct` not in the catalog listing; default changed to `@cf/openai/gpt-oss-20b` (`messages` + `max_tokens` confirmed). **Response field is not documented**, parser accepts two shapes (unverified) |
| GitHub Models | https://docs.github.com/en/rest/models/inference | **Retired 2026-07-30. Removed** |
| GitHub dispatch | https://docs.github.com/en/rest/actions/workflows#create-a-workflow-dispatch-event , /self-hosted-runners , permissions page | **Returns 200 with `workflow_run_id`/`html_url` (not 204)**; both accepted. Header `X-GitHub-Api-Version: 2026-03-10`. Fine-grained token needs **Actions: write** to dispatch and **Administration: read** to list runners (classic: `repo`; listing runners needs repo admin) |


## Sign-up findings (2026-12-22)
- **Pexels: "New API key issuance is currently paused and cannot be requested."** Existing keys unaffected; no new key can be made. Adapters stay but are skipped without a key.
- Gemini / AI Studio: keys created since 2026-05-28 are "auth keys" bound to a service account; some accounts need a QR-code mobile-device verification. Card/phone/ID not stated for the free tier.
- Card statements found on provider pages: Tavily "No credit card required"; Exa "No payment method required"; Firecrawl "no credit card required"; Diffbot "No credit card required"; Groq card only to upgrade. Pixabay, OpenRouter, Cloudflare, Coverr: not stated. Phone/ID: not stated anywhere I could read; several sign-up pages could not be read. See docs/KEYS.md.
- Wikimedia pageviews: endpoint and mandatory User-Agent documented; response field names and rate limits were NOT shown on the page read, so the demand adapter's `items[].views` is unverified.

## Stock chains (2026-12-22, user rule: instant self-serve, no card, no email)
stock_video = Pixabay -> Wikimedia Commons -> engine-drawn graphics. stock_image = Pixabay -> Wikimedia Commons -> Openverse (treated as 10 searches/day, cached) -> engine-drawn graphics.

## Gemini live check (2026-12-22, real key, masked output)
- Network fine (DNS 17 ms, TCP 46-152 ms, ListModels 200 in 631 ms, 54 models support generateContent). The earlier smoke timeout was NOT network or the adapter: the big Flash models are overloaded. gemini-3.8-flash answered 503 "high demand" after 38 s; gemini-3.7-flash and gemini-3.5-flash also 503; gemini-flash-latest hung over 30 s; gemini-2.5-flash is 404 "no longer available to new users".
- gemini-3.5-flash-lite and gemini-3.1-flash-lite answered in under 1 s (one 4 s). Default model is now gemini-3.5-flash-lite (override with GEMINI_MODEL). Adapter: 45 s per attempt, one retry on a hang or 503, 100 s total. Smoke PASS took 15.1 s on one call, so latency varies a lot.
- Gemini TTS default model changed to gemini-3.1-flash-tts-preview (name seen in ListModels); TTS stays OFF until confirmed.

## Measured on the user's keys, 2026-12-22

### Groq (measured with real calls; the docs pages disagree with each other, the account's own response headers are the truth)
- Models this key can call for chat: `openai/gpt-oss-20b`, `openai/gpt-oss-120b`, `openai/gpt-oss-safeguard-20b`, `qwen/qwen3.8-27b`, `allam-2-7b`. **Llama models are NOT available on this key.**
- **Every chat model: 100 requests per DAY, each model with its own counter.** Tokens per MINUTE: 8,000 (gpt-oss-20b, gpt-oss-120b, qwen3.8-27b), 6,000 (allam-2-7b), 2,000 (gpt-oss-safeguard-20b, too small for research). Header meaning: `x-ratelimit-*-requests` = per day, `x-ratelimit-*-tokens` = per minute.
- Registered as three providers with separate counters: `groq` (gpt-oss-20b), `groq_120b` (gpt-oss-120b), `groq_qwen` (qwen3.8-27b) = about 300 requests/day in total. allam (Arabic-focused) and safeguard (2K TPM) are not used. No model has a higher daily limit than another.
- Real cost of one claim-extraction call (live Kodak run): about 2,100 tokens in and 2,600 out, so at most ONE such call per minute per Groq model (8K TPM). A second call inside the same minute got a 429 and the router moved to the next Groq model.
- One full video needs about 15-20 model calls (about 6 claim extractions, 1 niche profile, 1 script plus up to 3 repairs, 1-2 metadata, 1 thumbnail brief). Order when a provider is out: Gemini -> Groq 20b -> Groq 120b -> Groq qwen -> OpenRouter (needs OPENROUTER_MODEL) / Workers AI -> manual mode (paste the reply).

- **Measured on the live true-crime run (2026-12-22):** the Groq gpt-oss models accept `response_format: json_schema` and `reasoning_effort: low`; qwen only `json_object`. Without a JSON mode they answered in markdown. One 21-page research run plus script used about 15 Gemini and about 20 Groq requests in 2 minutes; **Gemini then answered 429 "exceeded your current quota" (daily) after about 17 requests in the same day**, so plan on one to two full topics per day on Gemini and use Groq (about 300 requests a day, 8K tokens a minute each) for the rest.
- A direct fetch answering 401/403/404/410/451 is that one site's refusal: it is skipped and falls through to Tavily Extract, and never puts the provider on cooldown.

### Gemini (measured)
- `gemini-3.5-flash-lite` answers in 1-20 s; the big Flash models return 503 "high demand" often. A 503 is retried once; on the second 503 the provider is put on a 90 s cooldown at once (counted in `cooldowns` on its counter, shown as "cooling" on the Providers screen) and the router moves on without paying two more slow tries per call.
- Gemini rejects JSON schemas with many size constraints ("too many states for serving"); the request schema has minLength/maxItems/pattern/additionalProperties removed and our own Ajv check still enforces them on the reply.

### Wikimedia Commons (no key)
- API: `commons.wikimedia.org/w/api.php`, `action=query`, `generator=search`, namespace 6, `prop=imageinfo` with `extmetadata`. Policy: send a descriptive `User-Agent` and `Api-User-Agent` with contact info; with a compliant UA about 200 requests/minute, without one about 10/minute; at most 3 concurrent requests. Used here: `Reelwright/0.1 (https://github.com/Musty325199/reelwright; video studio tool)`.
- Accepted licences only: CC BY, CC BY-SA, CC0, public domain. Everything else is dropped. Files with a "personality" restriction or in person categories are dropped. Each asset gets a label "Wikimedia Commons - licence - author" that goes to the provenance log and the video description. CC BY-SA is labelled "share-alike" (the label travels with the asset; do not remove it).
- Not verified: the exact list of `mediatype` values for video; whether `origin=*` is needed in a browser (server-side calls do not need it).

### Openverse registration (read, nothing registered)
Registering needs a name, a description and a contact email; the application is limited like an anonymous user until the email is verified. Not stated anywhere I could read: approval wait, card, phone, numeric limits. Treated as 10 searches/day with 24 h caching; smoke test skips it unless `--only openverse`.
