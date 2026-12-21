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

## Phases 3-9
- [ ] 3 Niche profiles, research, facts table
- [ ] 4 Script and approval gate
- [ ] 5 Render workflow, live checklist, 20 s test
- [ ] 6 Full engine, style profiles, transitions
- [ ] 7 Thumbnails and metadata
- [ ] 8 Quality gate
- [ ] 9 Mobile polish, a11y, motion, README, two niche tests
