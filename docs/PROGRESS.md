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

## Phase 3: Niche profiles, research, facts (core + screens done on fixtures; real run pending your keys)
- [x] Screens (WebKit 320/390/430, light + dark, 97 tests): Research + facts ledger (quote highlighted, evidence disclosure), "What could be wrong" (disputes side by side, thin/syndicated/missing/rejected), People with legal status, Script approval (flagged-sentence view, per-sentence problems, inline edit re-runs the check, named-unconvicted review checkboxes, approve blocked with reason), Manual model paste screen (prompt copy, reply validation, resume), Studio presets editor. All run the REAL core code on labelled fixtures
- [x] Custom controls (Radix Dialog/Switch/Checkbox/RadioGroup; restyled real input/textarea; hidden file input behind button); scripts/lint-controls.mjs in CI; no native select/checkbox/radio in the DOM (tested)
- [x] Sticky top bar with back button, compacts on scroll, safe-area aware
- [ ] Bottom tab bar still the Phase 1 design (raised New button); more polish pending your review on device
- [ ] Niche generator UI (generate a profile from a topic) not built; core prompt exists
- Bugs the screenshots found and fixed: disabled approve button looked active; witness shown as "say alleged"; Title Case on segmented labels; blank gap while script loaded; 84 px horizontal overflow at 320 px (grid column stretched by no-wrap chips); fixture pages under 500 chars all flagged "thin"
- Test-method bug found: overflow was measured before the page settled, so a real overflow passed; now measured after network idle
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
- [~] Keys: Gemini works (smoke PASS, see below). Tavily, Groq, Pixabay pending. I then run the smoke test and fix mismatches (Exa/Firecrawl/Gemini 429 bodies, OpenRouter headers, Workers AI field, Gemini auth-key header)

## iPhone check fixes + live run (2026-12-22)
- [x] Launch flash: inline critical CSS (paper `#F3EFE6` / ink `#12110E`, auto/light/dark from saved theme) in index.html, theme-color meta synced to the saved theme, 20 apple-touch-startup-image PNGs (10 iPhone sizes x light/dark, generated by app/scripts/gen-splash.mjs, excluded from precache). Test: with JS blocked, first paint is ink for a saved dark theme. NOT verifiable without a device: whether iOS shows the startup images, uses manifest background_color/theme_color, or is the cause of the black screen (Apple/WebKit pages I could read do not document any of it).
- [x] Providers screen: it was a hard-coded placeholder skeleton (never had a data call). Now reads Router.status(): every provider per capability, state, quota label Reported/Estimated/Unknown/No quota, 2.5 s timeout + error state. Test: no `.skeleton`/`aria-busy` on ANY route after 3 s (mutation-checked: fails when a skeleton is added).
- [x] Settings: Fonts option (Studio / Easy to read = Atkinson Hyperlegible body), persisted.
- [ ] Bottom bar vs home indicator from Home Screen icon, airplane-mode offline: you will report. Bar unchanged.
- [x] Live research run (Kodak, Tavily + Gemini + Groq): worked end to end. Found and fixed: Gemini rejected our claims schema ("too many states" - size constraints now stripped for the request, Ajv still enforces them), Groq output cut at 3000 tokens (8 claims max per page, 4000 cap), YouTube watch page was fetched as a source (now blocked + test), a fact could show 0 origins. Known gaps: disputes not detected across differently-worded topics (Legal500 $6.24B assets vs two sources $5.1B); same figure in different wording is not merged, so most facts stay single-source; frameandfocal.com looks low quality. Raw run in core/runs (git-ignored).
- [x] Launch images: 393x852 @3x is in the list (exact media queries in app/index.html lines 23-24, light and dark). Waiting for your delete-and-re-add check.

## Fact-engine fixes before Phase 4 (your 9-point list, 2026-12-22)
- [x] 1 Disputes by entity + metric + period (program finds them from the quote, not the model's topic wording): facts become `disputed`, both values and sources shown, script check blocks either as fact and allows only "sources differ: X says A, Y says B" with both values.
- [x] 2 Number/date/percent normalisation (core/src/values.ts): "$6.75 billion" = "6.751 billion dollars" = "$6,751,000,000"; dates in any notation; merged within rounding, original wording kept; values that truly differ stay separate.
- [x] 3 Source tiers (core/src/sources.ts, editable lists): primary / major / reference / not rated / low quality; low never counts as an origin and never confirms alone (status `low_quality`, left out of the script); tier shown on every fact; extra queries for filings, court records and official releases; primary sources read first.
- [x] 4 Thin pages (<500 chars) flagged and not counted as an origin.
- [x] 5 Offline replay of the saved Kodak run (`npm run replay`, 0 provider calls) + labelled fixtures (tests/factrules.test.ts, tests/values.test.ts); mutation-checked (thin rule, dispute rule).
- [x] 6 Gemini: second 503 skips to the next provider and puts Gemini on a 90 s cooldown, counted in its counters (test).
- [x] 7 docs/LIMITS.md + KEYS.md updated (Groq per-model limits, Commons).
- [x] 8 see above.
- [ ] 9 Phase 4: script + approval (next, in progress after commit).

## Phase 4: Script, packaging, approval (2026-12-22)
- [x] Refinement 1: a low-quality source never blocks a better one ("contradicted by a low-quality source: X says A" on the better fact, which stays usable). Two non-low sources that differ still block.
- [x] Refinement 2: up to 12 useful pages per topic, primary-source queries, extraction spread over Gemini + 3 Groq models with per-minute gaps; one failing page no longer aborts a run.
- [x] `core/src/script.ts`: 3 hook + 3 title options, each tied to facts (a tie to a fact the line does not use is dropped), clickbait check, title only on confirmed facts, outline with promise / chapters / re-hooks / payoff, script with up to 3 repair rounds, structure report.
- [x] `core/src/approval.ts`: approval bound to a SHA-256 of the script text and its fact ids; editing withdraws it; the router refuses voice and render without it. Raw model answers are saved (`core/runs/*.json`, git-ignored) for exact replay.
- [x] Approval screen: full script, flagged sentences, support per paragraph, Approve button; Live checklist waits until approved.
- [x] Live true-crime run (Antwerp diamond heist, Notarbartolo): 21 pages (11 counted), 26 research model calls + about 7 for the script, 2 min 4 s research + 20 s script; findings and fixes below.
  - Found and fixed: one 403 opened an hour-long breaker on all direct fetching; Groq answered in markdown (now JSON mode, gpt-oss with json_schema + reasoning_effort low); models' legal-status words outside our list (mapped); footnote markers `[ 6 ]` and non-breaking hyphens made correct quotes fail the literal check; day ranges ("15-16 February") clashed with single days (false BLOCKING dispute); trailing-comma number tokens; Notarbartolo recorded as legal status "unknown" although three confirmed facts state his sentence; count facts (109 of 189 vs 123 of 160 boxes) were both "confirmed" (now a count dispute).
  - Still wrong / open: see "Later".
- [ ] Your iPhone check of the approval screen and a decision on the open points below.

## Phase 4 follow-ups from your iPhone check (2026-12-22)
- [x] A. Tab bar: positioned against the visual viewport (`--vv-shift`, MDN "device-fixed" technique, hidden probe for the layout viewport), keeps `env(safe-area-inset-bottom)`; content padding matches. WebKit scroll test (Research + Script, light + dark, Antwerp too) checks bar bottom == visual viewport bottom within 1 px. **Not verified on a real device**: real Safari toolbar collapse, the Home Screen app, and the flicker MDN warns about. The shrink test fakes `visualViewport.height`.
- [x] B. Research and Script redesigned for phones: summary first, plain labels, filter chips, hook/title cards with reasons, sticky Approve bar, one approved state with Undo. Frames at 320/390/430, light + dark in `app/shots/` (git-ignored). The Antwerp saved run is shown on both screens.
- [x] C. Sourcing: mirrors = one origin, social media never fetched or quoted, unrated domains never named in speech, 3 primary-source queries + one domain-restricted query, Wikipedia's cited links read first, boxes disputes split, at most 2 values per "Sources differ", off-topic media facts only in the last chapter. Offline replay of the saved Antwerp answers: before 61 facts (18 confirmed, 7 disputed, 25 one-source, 11 low-quality-only; 0 primary/major/reference counted pages); after 36 facts (9 confirmed, 5 disputed, 22 one-source, 0 low-quality-only; 2 reference pages merged as one Wikipedia origin). Live survey with the new queries: the 12 counted pages are all major outlets (Wired, BBC, CNN, CBS, DW, Time). Fact extraction on those new pages has NOT been run live (Gemini daily quota used up).
- [~] D. Phase 5: render plan (`core/src/render.ts`), runner (`core/scripts/render.ts`: voice, assets via the router, per-scene ffmpeg, burned captions, credits, manifest), Kokoro script, `render.yml`, test job `jobs/test20`. Verified LOCALLY (Windows, Windows voice, Pixabay assets, a synthetic clip): 1080x1920 h264/aac, 21 s, one caption line at a time, credits written. GitHub Actions run 51061258251 (Kokoro voice on Linux, no Pixabay secret so Openverse/Commons images): green in 1 min 6 s, 17.7 s 1080x1920 video + credits + manifest artifact; downloaded and a frame checked. NOT yet verified: your real clip, the Pixabay secret in Actions, a long-form (16:9) render, the real Antwerp script (needs your approval first). Steps for you: `docs/SETUP.md`.

## Phase 5 fixes after your frame-by-frame review (2026-12-22)
- [x] 1. Visual relevance: shot intent per sentence (`core/src/shots.ts`: subject, setting, mood, 3 queries specific to general, fallback card type); stock only if its own title/tags match at least 2 ideas, one of them subject or setting; meta lines get a title card; named people never get stock; specific places/events only if the file's title names them; abstract lines get a drawn scene or card. Contact sheet with reasons: `app/shots/contact-test20.png`. Weak shots are flagged.
- [x] 2. Clip slot: labelled placeholder card when nothing is uploaded; your clip plays with trim, crop-x and ducked audio (measured 8.7 dB lower under the voice). Phone test without committing: `clip_url` workflow input, or the git-ignored `jobs/test20/local/clip.mp4`.
- [x] 3. Captions: 92 px bold with a 9 px outline (short), 2 to 5 words per beat, kept at about 71 to 76% of the height (not in the top 14%, not in the bottom 20%), right margin 190 px for the button column. Frames: `app/shots/phone-strip.png`.
- [x] 4. Motion: six moves (push, pan right, pull, tilt up, pan left, tilt down), never the same twice in a row, on stills (16%) and stock clips (10%); cards fade and slowly scale. Measured mean frame-to-frame luma difference 7 to 22 on every stock scene.
- [x] 5. Antwerp, 12 new major-outlet pages, Groq only (no Gemini), 14 raw answers saved, offline replay exact (0 provider calls): 54 facts, 6 confirmed, 48 one source, 0 disputed, 0 low-quality; counted pages: 12 major outlet, 0 primary, 0 reference, but only 6 origins (7 are BBC). Only 5 of the 12 pages are really about the heist; 7 are loose. Junk facts came from the loose pages (Mona Lisa, Picasso, Millennium Dome, podcast date). Script stage not run (Groq quota/limits hit at packaging).
- [x] 6. Public repo privacy: `docs/PRIVATE_JOBS.md` (three options with numbers; nothing changed). Waiting for your decision.
- [ ] 7. First real video: waits for your approval of 1 to 6.

## Round 3 after your second frame review (2026-12-22)
- [x] 1. Contact sheet now built from the run's own `choices.json` and video frames, inside the workflow, uploaded as `contact.html` in the run's artifact. Why local and cloud differed: scene count follows the voice (Windows voice vs Kokoro give different lengths), and the old code picked an asset per scene in search order. Now picks are per sentence, ranked (ideas matched, query specificity, id) and saved as a locked `shots.json`; the cloud reuses it. Checked: cloud and local pick the same asset for every sentence.
- [x] 2. Stricter relevance: the first subject word must be in the title or first five tags (the castle, whose "pier" was its ninth tag, is rejected); adjectives (wooden, golden...) no longer count as subjects; nothing passes -> labelled card. In the long test 22 of 85 scenes (26%) became drawn cards because filler lines like "tractor" or "bakery" found no matching stock.
- [x] 3. Shot review screen (`#/project/shots`, stage 3): thumbnail, sentence, source and licence, why, Swap (next 3 passing + drawn card + my upload), Lock, lock all, export `shots.json`. A real render refuses shots that are not locked. Checked at 320/390/430, light and dark. Not built yet: the app has no backend, so confirmed shots reach the render by file until the Cloudflare layer exists.
- [x] 4. Page-relevance gate: pages must be about the topic (two entity terms in the title or first 1,500 characters and 6 mentions of the distinctive names, or 15 mentions) or they are "loosely related" and give no facts. Offline replay of the saved Antwerp run: before 12 counted pages, 54 facts (6 confirmed); after 6 counted pages, 4 independent origins (Wired, BBC, Time, CNN), 27 facts (3 confirmed, 24 one source, 0 disputed). 0 primary, 0 reference. One outlet is already capped at ONE origin however many of its articles are used (7 BBC pages = 1 origin); per-article-family origins would raise the confirmed count, I did not do that. The offline replay cannot refill the freed places (needs a live run).
- [~] 5. Private repo: facts and your steps in `docs/DELIVERY.md`. Waiting for your "repo created".
- [~] 6. Delivery: options and limits in `docs/DELIVERY.md`; workflow can attach video + preview + credits to a release (`publish_release`, default off). Not verified: Safari download of a private release asset, saving to Photos.
- [~] 7. Phase 6 step 1 started: layouts for pictures and clips (full-bleed, caption bar with credit, picture-in-picture, split with text panel), never the same twice in a row, upload on any sentence (`uploads` in the job file). Frames: `app/shots/layouts-strip.png`. Next steps in your order: transitions by meaning, document/map/timeline/quote cards, strong first frame, quality gate, true-crime safety.
- [ ] 8. Antwerp script stage: not run; call budget in `docs/DELIVERY.md`.
- Timing (public 4-CPU runner, Kokoro): 354 s of 1080p long-form video took 584 s of render time (voice 118 s, shot planning 151 s, downloads 23 s, segments 169 s, final encode 123 s) plus about 1 min setup. With a locked plan the planning step disappears.

## Later (not on the shortest path to the first rendered video)
- Antwerp facts are mostly one source now: add Wikipedia back as a cited "reference" origin and extend with court/official pages.
- **REQUIRED BEFORE THE FIRST PUBLIC TRUE-CRIME VIDEO** (not before Phase 5): live test of the "alleged" wording rule with an unconvicted person. The Antwerp sources contain none, so the rule has only been tested on fixtures.
- Near-duplicate facts without numbers (vault lock x3, "unrecovered" x3) are not merged; hooks and titles are generic.
- Relevance score per fact against the chapter, beyond the media-release rule.
- Real-device check of the tab bar (Safari and Home Screen app) after every iOS update.
- Outline text can carry model typos; only the script is checked for names.
- Niche generator screen, live API layer on Cloudflare, Supabase job store, Phase 6 spec, image sources.

## Phase 6 SPEC (from you, 2026-12-22; supersedes every earlier Phase 6 / image note)
Goal: videos that look made for their niche, with real imagery and footage; charts/diagrams only as support; long form driven by pictures and clips cut to narration.
**1 Edit decisions from the script**
- [ ] Beat intent tags: reveal_number, timeline, map, document, quote, comparison, list, location, stock_mood, text_only + media intents illustrate, mood, evidence, place, object, person, footage; engine picks scene component from intent + style profile
- [ ] Transitions by meaning from a rules table (hard cut on impact, whip on time jump, zoom into documents, match cut between similar shapes); never random; never the same twice in a row
- [ ] Different slow camera move per beat, exit blur, shakes on big numbers, generated SFX tied to visuals, quiet beats before reveals, music level from style profile
**2 Image and clip scene types**
- [ ] Full-bleed photo + Ken Burns + palette grade; photo + caption bar; split screen photo/clip + text; layered cutout/parallax; quick B-roll cutaway sequences timed to narration; full-frame clip (trim, crop, zoom, grade, captions, narration over); picture-in-picture clip with frame; newspaper-style and document cards (original layouts, quoted headline + "Source: X", no copied mastheads); evidence board from my photos; image + screenshot/document card; beat-synced zooms into a detail
**3 Sources**
- [ ] Source modes per project, shown clearly: Safe (licensed only: Pixabay, Openverse, Wikimedia Commons, public-domain archives, other verified self-serve) and Standard = DEFAULT (licensed + my uploads)
- [ ] Upload slot on every scene (real file input behind custom button; iPhone photos + videos). Images: Ken Burns, grade, captions, crops, timing. Clips: trim in/out, crop to format, zoom, grade, mute/duck own audio, captions. Also offers licensed results for the same scene
- [ ] Upload handling: in-browser compress/downscale of big iPhone video, progress, resume after dropped connection; VERIFY free storage + upload limits of chosen storage (Supabase or other) from current official docs into LIMITS.md; delete uploads after project or on command; never commit uploads
- [ ] Never auto-fetch/scrape photos of real people (people photos only from my uploads; otherwise upload prompt, name card, quote card or silhouette). Never scrape screenshots of copyrighted sites/products/other channels' clips (offer redrawn/simplified UI scenes or my uploads)
- [ ] Up to 3 licensed candidates (images + clips) per beat; I pick or replace
- [ ] Labels not blocks: every image/clip labelled in the contact sheet (licensed, public domain, user-supplied); no refusal of my uploads, no legal lectures in the UI
- [ ] Credits: licensed assets' source/creator/license auto-added to description; user media listed as "supplied by the channel"
- [ ] Optional image generation: check Cloudflare Workers AI and others from current official docs (no card, no email, self-serve); verify terms; label every generated image; remind me to switch on YouTube AI disclosure when it looks realistic
- [ ] Provider rule: only instant self-serve free providers, no card, no email approval
**4 Niche scene libraries (data, driven by style profile)**
- [ ] Business/tech collapse (ported from reference engine: timelines, counters, charts, quote cards, stamps, comparisons)
- [ ] True crime (timeline, case-file/document cards, redactions, evidence board, message/transcript card, waveform, stylized region maps with pins from public-domain Natural Earth, labelled schematic for street level, moody licensed stock, grain)
- [ ] Education/habit-science (step cards, diagrams, before/after, analogies, labelled illustrations)
- [ ] Other niches: generic components + image/clip scenes styled by project palette/fonts; new libraries addable as data
**5 True-crime rules**
- [x] (core, fixtures) every claim/quote maps to a fetched source row; named people carry legal status; unconvicted must be "alleged" or approval is blocked; unconvicted named people flagged for my review; imagined scenes / graphic words / unsourced dialogue blocked (keyword best-effort)
- [ ] Stock searches never include person-related queries (query filter, to build in Phase 5/6)
**6 Quality gate**
- [ ] Flag same layout or transition twice in a row; flag >8 s with no visual change, image or clip; report share of video with real imagery/footage + variety score + contact sheet; media label table shipped with the package
**7 Delivery and testing**
- [ ] Phase 5: 20-second test with real images, B-roll and ONE uploaded video clip (not only graphics), true-crime fixture topic; show frames; ask me what looks generic before Phase 6 continues. No quality claims: show frames, variety report, contact sheet
- [ ] App screens for this phase checked at 320/390/430 in light + dark in WebKit
- [ ] Keep this list and docs/LIMITS.md updated

## Source candidates (checked 2026-12-22 by page reader; awaiting your decision before any adapter)
- Wikimedia Commons: no key; CC BY / CC BY-SA / CC0 / PD only (NC not allowed). Attribution + share-alike apply per file; people and trademark limits; needs a meaningful User-Agent. Usable with per-file licence capture.
- NASA: general "not copyrighted" but guidelines sit under NON-COMMERCIAL heading; editorial non-promotional use OK; no logos/insignia, no implied endorsement, identifiable people and third-party items need care. Conditional. API key page could not be read.
- Internet Archive: terms and API docs unreadable (404/empty). Unverified, not added.
- Library of Congress free-to-use: commercial use not stated on page. Per-item check. Not added.
- Unsplash: commercial use OK, but app must hotlink, report downloads and credit photographer; api terms bind "Developer Apps". Not added, needs your call.
- Pixabay: basic key needs login; full-resolution fields (fullHDURL etc.) need extra approval, which breaks the no-approval rule for those fields.

## Phases 4-9
- [ ] 3 Niche profiles, research, facts table
- [x] 4 Script and approval gate (core + screens on fixtures; live true-crime run done 2026-12-22, see below; waiting for your iPhone check of the approval screen)
- [ ] 5 Render workflow, live checklist, 20 s test
- [ ] 6 Full engine, style profiles, transitions
- [ ] 7 Thumbnails and metadata
- [ ] 8 Quality gate
- [ ] 9 Mobile polish, a11y, motion, README, two niche tests

## Binding UI rules (added 2026-12-22, from the user)
- [ ] No native/default form controls anywhere: every select/dropdown, checkbox, radio, toggle, input, textarea, date/number picker, file picker is a custom Radix-based component in the Cutting Room style (own focus ring, 44 px targets, keyboard + screen-reader correct). Lint rule to block raw `<select>`, `<input type=checkbox|radio|date|range|file>` outside the control components.
- [ ] Mobile top bar and bottom bar designed to a high standard (not a generic template): safe-area aware, scroll-linked compact title, distinct raised New button, press/active states, haptic-feel motion, tested at 320/390/430 with notch in light and dark.
- [ ] Nothing in the app may look like a generic AI/template UI; review every screen against docs/DESIGN.md do/don't list before a phase is called done.

## Round 4 (Phase 6 steps 1-3 in progress)

**Done (run and verified):** designed card set in `core/src/cards.ts` (title, document, quote, counter, timeline, place, 3 drawn variants, placeholder cards) in the Cutting Room palette with grain; bundled render fonts (`render/fonts`, OFL); caption/panel/card boxes never intersect the caption zone (new vitest block; core suite 272 passed); placeholder refusal (exit 5) in `core/scripts/render.ts`.

**Known defects found in the long (16:9) card frames (open):** title kicker underline strikes through the kicker text; timeline middle year collides with the body text; document text bars touch the frame edge. Short (9:16) frames look correct. The caption test does not catch collisions inside a card.

**In progress:** NEW REQUIREMENT, style per video (see below).

**Left (in order):** (a) fix the long-card defects + self-collision test; (b) style system: looks + caption styles actually read by the render; (c) recommendation package after script approval; (d) transitions by meaning; (e) first-frame/hook rules; (f) quality gate additions; (g) true-crime safety rules; (h) private repo token walkthrough + release test; (i) SETUP.md for Worker/Supabase.

### New requirement (user, round 4): styles per video, caption styles, recommendations
- Render does NOT yet read the niche style fields (palette, grain, transitions, fonts, caption look are hard-coded). To wire.
- 4-6 looks per niche, side-by-side frames, pick per video in New video flow; honest about weak looks.
- 6+ genuinely different caption designs, each with its own open-licence font bundled in `render/fonts`, licences recorded in docs, tested on light/dark/busy frames.
- Rule-based recommendation package after approval (look, caption, voice, pacing/transitions, hook), labelled as not proven; no vidIQ without quoted cost + approval.
- Self-sourcing: see report. Generated images: docs checked, nothing built (user decides).

### REQUIRED before Phase 6 counts as done (not Later) - user decisions, round 4
1. **Staged style plan (approved):** first ONE good look + TWO caption styles with different fonts, wired so the render reads them (so the first real video can be made). Then, still required: 4-6 looks per niche with side-by-side frames, 6+ caption styles each with its own open-licence font (licences in docs, bundled in `render/fonts`, tested on light/dark/busy at phone size, report which fail readability), per-video style picker in the New video flow, and the per-video recommendation package (look, caption style+font, voice, pacing/transitions, hook treatment; rule-based, labelled not proven; no vidIQ without quoted cost + approval). Voice descriptions: only what the Kokoro docs say (grades/hours in VOICES.md), no claims about sound.
2. **"Find topics" step in the New video flow (build right after the style system):**
   - Input: chosen channel + niche preset + a list of topics already covered (editable in the app).
   - Output: 5 candidates, each with a one-line story, why it fits the niche, a SOURCE-STRENGTH check from a light free search (counts of primary sources, major outlets, reference pages) and a verdict strong / workable / thin.
   - Ranked by how well facts can be confirmed; already-covered topics dropped; show the check's cost in searches and model calls; budgeted to fit free Tavily/Groq/Gemini limits and warn BEFORE running if a limit is near.
   - Tap a candidate -> research starts with the right seed sources (no URLs from the user). Buttons "none of these" and "give me 5 more".
   - vidIQ demand/competition checks OFF by default; if enabled, show credit cost first and wait for a yes. No other paid service.
   - UI must say plainly: this ranks how well a topic can be SOURCED, not how it will perform on YouTube.
   - Mobile-first at 320/390/430, light and dark, design system + custom controls; frames to be shown.
3. **Self-sourcing:** `choices.json` now records the host of every asset (Pixabay | Wikimedia Commons | Openverse | card | upload | placeholder); specific nouns from the facts table are searched first; shot review offers "upload your own" before "drawn card"; named-person shots stay drawn or uploaded.
4. **Generated images:** NOT built; user decides after the terms report. Intended rule if allowed: atmosphere/abstract scenes only, never real events, people or evidence, each labelled, off by default.

### Round 4 update (after the style-plan report)
- Done and verified: long-format card defects fixed + in-card collision test (core suite 274 passed); placeholder refusal (exit 5) shown end to end; "use a drawn card" choice renders; uploaded photo clears the placeholder (bug fixed); split panel now ink (was navy); `choices.json` records `host` per scene.
- Done: MoviePass live research (research only; no script, no render). Run files in `core/runs/` (git-ignored): `moviepass_run1.json` (first run), `moviepass2.json` (resume with PDF reading and vouched URLs). Findings are in the chat report.
- Fixed in research: user-supplied URLs are now always candidates (they were ignored when Tavily answered); PDFs are read with `unpdf` (FTC order was raw bytes before); user-supplied URLs skip the page-focus gate (the SEC release was wrongly "loosely related": long nav boilerplate pushed its text past the first-1,500-chars test).
- OPEN, found by this run: people list does not merge name variants (Farnsworth / Theodore J. Farnsworth / Ted Farnsworth have conflicting statuses: convicted, unconvicted, charged; Lowe / J. Mitchell / Mitch likewise). Must be fixed before any script is written. Authors, companies and commissioners also land in the people list.
- OPEN: near-duplicate facts are not merged, so confirmed is low (4 of 63).
- Still to do in order: style system (one look + two caption fonts), Find topics, transitions, hook rules, quality-gate additions, true-crime safety rules, token walkthrough + release test, SETUP.md.

### Round 5 (user decisions on the MoviePass research)
- Done and verified: people resolver (`core/src/subjects.ts`; rules P1-P6 with labelled fixtures in `tests/subjects.test.ts`); near-duplicate claim merge (`core/src/merge.ts`, fixtures in `tests/merge.test.ts`); quote check tolerant of conversion artefacts only (stray space before punctuation, closing full stop), fixtures Q1-Q6; shorter quotes requested from the extractor; long documents are read from the stretch richest in the topic, not the cover page; EDGAR filings fetched (10-K FY2017, 10-Q/A restatement, NT 10-K FY2018); MoviePass saved run in the app (Research, People, 320/390/430, light+dark, `app/tests/moviepass.spec.ts`, 6 passed). Core suite 311 passed.
- Done: voice-sample workflow (`voice-samples.yml`), `docs/VOICES.md`.
- Could not get: bankruptcy court documents (CourtListener API needs a login/token; its web pages return 403; EDGAR full-text and govinfo search are JavaScript-only). FY2018 10-K does not exist (only "NT 10-K" notices were filed).
- OPEN: a real blocking dispute in the data: acquisition of the majority interest in MoviePass, "December 11, 2017" (10-Q/A, SEC) vs "August 2017" (FTC order). Needs the reviewer.
- Still Left, in order: style system (one look + two caption fonts), Find topics, transitions, hook rules, quality-gate additions, true-crime safety rules, token walkthrough + release test, Cloudflare/Supabase setup guide. Required later: 4-6 looks per niche, 6+ caption styles, per-video recommendation package, per-video style picker.

## Round 6: "stated in a primary document" status (DONE, verified)
- [x] New fact status `primary_document` (UI label "Official document"), separate from `confirmed` (still needs 2 independent origins). Only a single primary-tier page (FTC, DOJ, SEC, court, filing) that is counted, not thin, not loosely related, with the literal quote found. Low-quality and unrated sources can never produce it. Blocking disputes still override to `disputed`.
- [x] Script rule: may be spoken "according to the [FTC order / SEC filing / DOJ release]"; non-primary single-source still "reported by X". Titles may now rest on confirmed OR primary-document facts (design decision, tell the user).
- [x] Research screen: own chip, filter and legend; checked 320/390/430 light+dark, no overflow. Core 328 tests, app 177 WebKit tests pass.
- [x] Offline replay of saved MoviePass run (0 provider calls): before confirmed 4 / single-source 57 / disputed 2 / unverified 4; after confirmed 4 / primary document 34 / single-source 23 / disputed 2 / unverified 4. Helios majority-interest dispute (11 Dec 2017 in the 10-Q/A vs August 2017 in the FTC order) remains blocking, neither picked.
- Caveat: fact F11 quote does not itself name Helios; subject comes from the claim wording.

## Round 7: three fixes to "Official document" (DONE, verified)
- [x] Subject-in-quote check: named people/companies/numbers/dates must be in the literal quote or the same page sentence, else the fact stays single-source with reason "subject not in quote". Literal-quote rule untouched.
- [x] Wording by document type stored with each fact (docKind, speakAs): company filing "according to <Company>'s own SEC filing" (never "according to the SEC"); agency documents name the agency and keep "alleged"; court outcomes plain with date and "not yet sentenced". Script check rejects wrong wording (rule document_wording).
- [x] Metadata facts (only say when a document was issued/filed/signed): own count, hidden by default behind "Show metadata", never offered to or accepted by the script.
- [x] Titles and thumbnail text: confirmed facts, or Official-document facts only when court outcomes; allegations, agency and company claims never (titleBlock, thumbnailProblems; thumbnail UI not built yet, the check is ready).
- Replay (0 provider calls): confirmed 4, official document 30, single-source 25, disputed 2, unverified 4, metadata 2 (67 facts). Lost the status: F11 and F18 (subject not in quote); F9 and F28 became metadata.
- Tests: core 357, app WebKit 183.

## Round 8
- [x] Style system slice 1: `core/src/looks.ts` (one look "Paper and ink", two caption styles "Plain" and "Editorial plate"), read by render.ts, cards.ts and toAss from the job file (`style`) or `--look/--captions`. Test H1 scans render.ts, cards.ts and render.ts (core) for hex colours, ASS colour literals, font names and grain numbers: none. Fonts and licences: docs/FONTS.md. Safe areas in `SAFE` (Shorts captions 52% to 76% of height, right rail clear; long form lower third); credit bar and split-panel label moved up out of the caption zone to match.
- [x] Voice shortlist: picker offers af_heart, af_bella, am_michael, am_fenrir (`core/src/voices.ts`). **Default voice for Went Dark: not set, the request left the name blank.**
- [x] Cloud test render, once per caption style: runs 51163303713 (plain) and 51163334685 (editorial), job test20, both success; contact sheets rebuilt from each run's own choices.json and video.mp4 (app/shots/cloud-contact-*.png). Earlier attempts: 51162966465 and 51163000699 refused (clip slot empty in the cloud), fixed with a generated stand-in clip for technical tests.
- [x] Find topics: core/src/topics.ts, scripts/topics.ts, app screen project/topics (saved live batch for Went Dark). Ranks SOURCING only. Live use: 3 batches x 12 Tavily searches = 36 searches and 3 model requests while tuning (wire releases and video sites were wrongly counted in batch 1, fixed; batch 3 saved the raw hits so re-scoring is offline). vidIQ never called.

## Round 9
- [x] Test outputs published for phone review: release test-outputs-2026-12-22 on the public repo (2 cloud mp4s, caption sheets, 2 contact sheets). publish_release stays default off.
- [x] Test-pattern guard: scripts/standin-clip.ts (technical tests only, exit 6 otherwise), render.ts refuses the stand-in clip in a real job (exit 6), --allow-placeholders honoured for technical tests only, real job with empty clip slot exits 5. Tests: core/tests/guard.test.ts (6).
- [x] docs/PHONE_VS_LAPTOP.md (literal table).
- [x] docs/SETUP.md rewritten; private-repo release test passed (run 51172422070; anonymous 404, authenticated download valid). iPhone Safari save: untested.
- [ ] NOT BUILT: Worker, job store, app screens that start jobs, research/script/topics workflows in the private repo, approval that reaches the job record. Laptop-off is not achievable until these exist and pass on the phone.
- Default voice for Went Dark: af_heart (provisional, owner will change after comparing).

## Round 10
- [x] Plain captions: word gaps visible (`wordGap` hard space per gap; editorial unchanged). Before/after crops at the same size on cream, dark, photo and busy (app/shots/capcmp-short-plain-*.png). Test W1.
- [x] Long-form captions larger: plain 62 -> 80 px, editorial 58 -> 74 px, at most 2 lines inside the lower third (tests W2, C2, C3 tightened). Option B (96 px) shown in capcmp-long-sizes.png; 96 uses the whole lower third at 2 lines, so 80 is the default.
- [x] Encoder: final video stream capped at 7.5 Mbps (VBV maxrate), segments capped at 30 Mbps. Cloud test: 17.7 s Short 17.3 MB (was 55 MB), 7.8 Mbps whole file; 5.9 min long-form test 219 MB, 4.95 Mbps. Manifest records video_mbps and file_mbps. Grain strength unchanged in the look; the encoder makes the grain on flat dark cards clumpier (see enc-compare-old-new.png). Photos and stock video look the same.
- [x] New public release test-outputs-captions-v2 (test files only).
- [x] Phone-run system built and tested with mocks (live tests wait for accounts): worker/ (passphrase header, rate limit, lockout, fail closed, start/status/approve/download, self-test), core/src/jobs.ts + scripts/job-runner.ts (job files, gates), jobs-repo/ workflows (job, approve, render, ping), .github/workflows/deploy-worker.yml, app screens Phone and PhoneJob. Supabase dropped.
- [x] Measured: GitHub answers a private release asset with a 302 to a signed link (1 hour, no auth header needed, Range works, filename set). The Worker hands that link to the phone.
- [x] docs/SETUP.md rewritten for the phone: Step 1 secrets (copy from each key page, never into chat), Step 2 Cloudflare account only (stop at card/phone/ID/approval/waitlist), token last.
- [ ] LIVE, NOT DONE: every workflow run, Cloudflare deploy and KV, the scoped token and its permission names, iPhone/Android download save, mobile GitHub website secrets.
- Still Left (not started): transitions by meaning, hook rules, quality-gate additions, true-crime safety rules; Phase 6 remainder (4-6 looks per niche, 6+ caption styles, per-video picker, recommendation package).
