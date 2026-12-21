# Live progress (updated after every task)

Legend: [x] done and verified by running it, [~] in progress (only one), [ ] left, [!] failed or blocked.

## Phase 0: Design intake
- [x] Ask design questions, get answers
- [x] docs/DESIGN.md
- [x] Approval change 1: contrast script, docs/CONTRAST.md (0 failures, both modes; vermilion darkened to #C02F17 in light)
- [x] Approval change 2: app uses self-hosted variable Latin-subset fonts (Fontsource); render job will copy the same woff2 files (wired in Phase 5). Anton is render-only.
- [x] Approval change 3: tabs approved and built (Projects, New, Live, Packages, Studio; More sheet)
- [x] Approval change 4: Playwright WebKit at 320/390/430 passing; offline cache excludes media. Preview link: needs your OK on hosting (see below)

## Phase 1: Skeleton, design system, deployment
- [x] Scaffold Vite + React + Tailwind + Radix from tokens.json (build OK)
- [x] Variable fonts, self-hosted
- [x] Token lint rule (scripts/lint-tokens.mjs, verified it catches violations)
- [x] App shell and navigation
- [x] Loading / empty / error state components (used on screens)
- [x] Playwright WebKit 320/390/430, light+dark, 10 screens: 60/60 pass, no overflow, nav targets >= 44 px
- [x] Pre-push: .gitignore, secrets/URL scan (clean), base path /reelwright/ verified (manifest, PNG icons, SW scope, offline reload), Pages workflow written, local commit made
- [x] gh login (Musty325199), commit identity rewritten to noreply (verified), public repo created, pushed, Pages enabled (Actions source), workflow green, live URL verified: https://musty325199.github.io/reelwright/
- [ ] iPhone check by you (list given in chat). Open item: Actions Node 20 deprecation warning (bump action versions later)
- [x] docs/LIMITS.md written with dates, URLs and verification level; Mistral dropped (needs payment); open items listed at the bottom of that file

## Phase 2: Provider router (core/)
- [x] Research Workers AI + GitHub Models free tiers: both usable, added as LLM fallbacks 4 and 5 (LIMITS.md)
- [x] Read Diffbot, Coverr, Openverse docs (closes three open LIMITS items; Coverr keys are by email request)
- [x] Router: breaker, counters, 24 h cache, provenance log, honest quota (reported/estimated/unknown/none), pause/resume
- [x] 30 adapters across 6 capabilities (search 7, llm 5, stock_video 4, stock_image 4, tts 3, render 2)
- [x] Failover tests, mocked: 114 passing; mutation-checked (tests fail when router is broken)
- [x] Bug found and fixed by the tests: Retry-After ignored by hand-written adapters; direct-fetch needed explicit urls
- [x] Actions bumped to checkout v7, setup-node v7, upload-pages-artifact v5, deploy-pages v5; CI now runs core tests
- [x] CI green after push (core typecheck + 114 tests run in CI, deploy ok, no Node 20 warning)

## Phase 2b: Doc verification of adapters (your request)
- [x] Re-read 12 official API references; fixed Firecrawl v2, Pexels video path, Groq/OpenRouter max_completion_tokens, Gemini model + deprecations, Workers AI default, GitHub dispatch 200
- [x] GitHub Models removed (retired 2026-07-30); LLM chain is Gemini -> Groq -> OpenRouter -> Workers AI
- [x] Contract tests pin each request to the docs; 123 tests passing; doc URL + date in each adapter header and in LIMITS.md
- [x] Manual LLM mode: exact prompt + schema shown, reply pasted and validated, job resumes from cache without repeating searches/fetches (tested: round trip, 1 auto-repair then manual, manual-on)

## Phase 3: Niche profiles, research, facts (core done on fixtures; UI screens + real run pending)
- [x] (core) Niche profile schema, generator prompt, 3 starter presets as editable data, save/override/remove. [ ] editor UI not built
- [x] Fetch capability (direct, Tavily extract, Exa contents, Firecrawl scrape)
- [x] Claims extracted WITH verbatim quote; confirmed only when anchors AND the claim's own words co-occur in 2 independent origin groups (syndication check). Fixture-tested, mutation-checked
- [x] (core) Facts table + risks (disputed, missing source, thin page, syndicated, single-source, unverified, rejected claims, fixture). [ ] UI not built
- [x] (core) Script rules checked programmatically with a listed error per sentence. [ ] approval UI not built
- [x] (core) Demand check: off by default, Wikipedia pageviews (response fields UNVERIFIED until a live call), vidIQ gate throws without a per-topic approval carrying a quoted cost. vidIQ NOT called
- [x] (core) True-crime script rules: alleged wording, imagined scenes, graphic words, dialogue without source, review flags for unconvicted people; legal status cannot be upgraded by the model. Graphic filtering is best-effort keyword matching
- [x] Synthetic FICTIONAL fixtures for business collapse and true crime (labelled; never real articles); 171 tests passing. [ ] real-search run waits for keys

## Keys and smoke test (your request)
- [x] docs/KEYS.md: exact variable names, where each goes (.env / GitHub secrets / Worker secrets), sign-up facts read from provider pages (gaps marked as not stated)
- [x] .env.example and `npm run smoke` (one call per adapter, masks secrets, never dispatches a render); list mode and masking verified with a FAKE key
- [ ] You create keys; I then run the smoke test and fix mismatches (Exa/Firecrawl/Gemini 429 bodies, OpenRouter headers, Workers AI field, Gemini auth-key header)

## Phase 6 additions (from you, 2026-12-22)
- [ ] Beats carry intent tags (reveal_number, timeline, map, document, quote, comparison, list, location, stock_mood, text_only); engine picks scene component from intent + style profile
- [ ] Transitions chosen by meaning (hard cut on impact, whip on time jump, zoom into documents), not rotation
- [ ] Scene libraries as data: business/tech collapse (ported), true crime (timeline, pin map, case-file/document cards, redactions, evidence board, clipping, message card, waveform, moody stock, grain), one lifestyle/education
- [ ] Quality gate: same layout/transition twice in a row, >8 s with no visual change, variety score, contact sheet
- [ ] True-crime safety enforcement (court records/reliable reporting, "alleged", no invented dialogue/scenes, no graphic content, no real victim/suspect photos, flag unconvicted named people for review)
- [ ] Phase 5: 20 s test, frames + variety report, ask you what feels dull before Phase 6 (no quality claims)

## Phases 4-9
- [ ] 3 Niche profiles, research, facts table
- [ ] 4 Script and approval gate
- [ ] 5 Render workflow, live checklist, 20 s test
- [ ] 6 Full engine, style profiles, transitions
- [ ] 7 Thumbnails and metadata
- [ ] 8 Quality gate
- [ ] 9 Mobile polish, a11y, motion, README, two niche tests

## Binding UI rules (added 2026-12-22, from the user)
- [ ] No native/default form controls anywhere: every select/dropdown, checkbox, radio, toggle, input, textarea, date/number picker, file picker is a custom Radix-based component in the Cutting Room style (own focus ring, 44 px targets, keyboard + screen-reader correct). Lint rule to block raw `<select>`, `<input type=checkbox|radio|date|range|file>` outside the control components.
- [ ] Mobile top bar and bottom bar designed to a high standard (not a generic template): safe-area aware, scroll-linked compact title, distinct raised New button, press/active states, haptic-feel motion, tested at 320/390/430 with notch in light and dark.
- [ ] Nothing in the app may look like a generic AI/template UI; review every screen against docs/DESIGN.md do/don't list before a phase is called done.
