# Reelwright — Design System ("Cutting Room")

Status: Phase 0 decisions. Defaults were applied for unanswered intake questions (marked **default**). Change any value here and the whole UI follows; components must use tokens only. No hard-coded colors, fonts, radii, shadows, durations or breakpoints in components.

## 0. Decisions

| # | Topic | Decision |
|---|---|---|
| 1 | Name / tagline | **Reelwright** — "Topic in. Video package out." (default) |
| 2 | Users / niches | Single creator now; `owner_id` kept in every table so more creators can be added. Niche-agnostic by construction. (default) |
| 3 | Color mode | Auto (system) + manual toggle: Auto / Light / Dark. Both modes are first-class. |
| 4 | Look | Bold creator-tool, editing-bay concept: paper and ink, timecode type, slate/clapper motifs, tape-yellow highlights. No gradients-on-white, no purple/indigo AI look, no glassmorphism, no emoji as icons. |
| 5 | Palette | Custom "Cutting Room" (section 1). Brand-color generator kept as a Settings option, AA-checked. |
| 6 | Fonts | Bricolage Grotesque (display/headings), Instrument Sans (body), JetBrains Mono (timecodes, counters, numbers), Atkinson Hyperlegible (captions), Anton (thumbnails). All SIL OFL 1.1 (licenses re-verified in docs/LIMITS.md at build time). Self-hosted via Fontsource, no Google request at runtime. |
| 7 | Motion | Balanced. CSS for state changes, Motion One for orchestrated entrances and progress. Everything collapses to opacity-only or none under `prefers-reduced-motion`. Setting: Off / Reduced / Balanced. |
| 8 | Navigation | Phone: bottom tab bar (5 tabs) with a raised center "New" button; tablet: rail; desktop: sidebar. Primary actions live in the thumb zone. |
| 9 | Responsive | Phone-first (design at 360-430 px, test 320). Min touch target 48 px (44 px absolute floor). PWA installable; offline = read past jobs/packages, queued actions explained. Safe-area insets honored (iPhone notch/home bar). |
| 10 | Foundation | React + Vite + Tailwind (mapped to CSS-variable tokens) + Radix primitives. Components copied into repo, no lock-in. |
| 11 | Icons | Lucide (ISC), 1.75 px stroke, plus bespoke token-colored empty-state art (film-strip, slate, tape) drawn as SVG. |
| 12 | Accessibility | WCAG 2.2 AA: 4.5:1 text, 3:1 UI, visible 2 px focus rings, labelled controls, live regions for job progress, target size 24 px minimum (we use 48). |
| 13 | Video engine | Style profiles per project/niche: palette, fonts, background (light/dark/textured), transition intensity, camera moves, pacing, SFX level. Presets: calm documentary, fast kinetic, playful, premium minimal. |
| 14 | Thumbnails | Per-niche templates, 3 variants each (bold text / photo-led licensed / minimal-illustrated). One focal element, 2-3 words. |
| 15 | Formats | Shorts 9:16 (25-58 s) and long form 16:9 (length by depth, never padded). Both selectable per project. |
| X | Extras | All accepted: skeleton loaders, unverified badges, quota meters, light/dark previews, honest microcopy, optional UI sounds (off by default), resume-job banner, copy-all-metadata. |

## 1. Color tokens

Semantic roles. Components reference roles, never hex.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--c-bg` | #F3EFE6 | #12110E | App background (paper / dim room) |
| `--c-surface` | #FBF9F4 | #1B1A16 | Cards, sheets |
| `--c-surface-2` | #E9E4D7 | #25231D | Inset wells, inputs, tracks |
| `--c-line` | #CFC8B6 | #38352C | Hairlines, dividers |
| `--c-text` | #16140F | #F1ECDF | Body and headings |
| `--c-text-muted` | #5E584B | #A8A291 | Secondary text (>=4.5:1 on bg) |
| `--c-primary` | #16140F | #F1ECDF | Primary buttons (ink on paper, inverted in dark) |
| `--c-on-primary` | #FBF9F4 | #16140F | Text on primary |
| `--c-accent` | #C02F17 | #FF5A3C | Vermilion: ONLY live/running/recording state and the single hero CTA moment per screen |
| `--c-on-accent` | #FFFFFF | #16140F | Text on accent |
| `--c-tape` | #F2C230 | #F2C230 | Highlighter: selection, "new", focal highlights (text on tape is always ink) |
| `--c-success` | #1E7A4C | #52C28A | Done, confirmed fact |
| `--c-warning` | #9A5B00 | #E0A23A | Single-source, quota low, waiting for approval |
| `--c-error` | #B3261E | #FF7A6B | Failed, unverified-blocking |
| `--c-focus` | #0B57D0 | #8AB4FF | Focus ring (distinct from every status color) |

Rules: status is never color alone (always icon + label). Vermilion is rationed; if everything is red nothing is. Error uses an icon and message pattern so it is not confused with the accent. Dark mode is designed, not inverted.

## 2. Typography

| Token | Family | Use |
|---|---|---|
| `--f-display` | Bricolage Grotesque (wght 600-800) | Screen titles, big numbers |
| `--f-body` | Instrument Sans (400-600) | UI text |
| `--f-mono` | JetBrains Mono (500) | Timecodes, percents, quota, durations, IDs |
| `--f-caption` | Atkinson Hyperlegible (700) | Video captions, small dense text |
| `--f-thumb` | Anton | Thumbnails only |

Scale (rem, mobile -> desktop via clamp): `--t-xs` 0.75 / `--t-sm` 0.875 / `--t-base` 1 / `--t-md` 1.125 / `--t-lg` 1.375 / `--t-xl` 1.75 / `--t-2xl` 2.25 / `--t-3xl` clamp(2.75, 8vw, 4.5). Line height: 1.5 body, 1.1 display. Letter-spacing: display -0.02em, mono label caps +0.08em. Body min 16 px (prevents iOS input zoom).

## 3. Spacing, radius, shadow, layering

- Spacing (4 px base): `--s-1` 4, `--s-2` 8, `--s-3` 12, `--s-4` 16, `--s-5` 24, `--s-6` 32, `--s-7` 48, `--s-8` 64.
- Radius: `--r-sm` 6, `--r-md` 12, `--r-lg` 20, `--r-pill` 999. Cards use `--r-md`; sheets `--r-lg` top corners. A signature notch (clipped corner) on key cards references a film slate.
- Shadows are hard, not blurry: `--sh-1: 0 1px 0 var(--c-line)`; `--sh-2: 0 3px 0 var(--c-line)` (pressed-paper step); `--sh-focus: 0 0 0 2px var(--c-bg), 0 0 0 4px var(--c-focus)`. No glow, no soft drop shadows.
- Layers: base 0, sticky 10, tabbar 20, sheet 30, toast 40.
- Grid: 4 columns phone (16 px margins), 8 tablet, 12 desktop; content max width 1120.

## 4. Motion

| Token | Value |
|---|---|
| `--d-fast` | 120 ms (press, toggle) |
| `--d-base` | 200 ms (state, reveal) |
| `--d-slow` | 360 ms (page, sheet) |
| `--e-out` | cubic-bezier(0.2, 0.8, 0.2, 1) |
| `--e-in-out` | cubic-bezier(0.65, 0, 0.35, 1) |
| `--e-snap` | cubic-bezier(0.3, 1.4, 0.5, 1) (small overshoot, 1 use: button press release) |

What moves: page transition (slide + fade 8 px), checklist step state change (tick draws in), progress (linear, mono counter ticks), card entrance (stagger max 4 items, 40 ms), button press (translateY 2 px, shadow collapses). What never moves: text content while reading, anything looping except the single "running" pulse. Reduced motion: no transforms, opacity cross-fade 120 ms, pulse becomes a static ring.

## 5. Breakpoints and layout

`--bp-sm` 480 (large phone), `--bp-md` 768 (tablet: rail nav, 2-col), `--bp-lg` 1100 (desktop: sidebar, 3-col research/script). Design order: 360 -> 430 -> 768 -> 1100. Test at 320, 360, 390, 430, 768, 1024, 1440. Landscape phone keeps the tab bar compact (48 px). Use `dvh`, not `vh`. Bottom tab bar height 64 px + safe-area-inset-bottom; scroll areas get matching bottom padding. Sticky primary action bars sit above the tab bar, never under it.

## 6. Components and rules

- **Button**: 48 px min height. Variants: primary (ink), accent (vermilion, once per screen), quiet, danger. Pressed state shifts 2 px down, shadow collapses. Loading shows inline mono percent, keeps width.
- **Checklist (Render progress)**: vertical film-strip rail with sprocket-hole marks. Each step: state glyph + title + provider chip + mono elapsed time. States: pending (hollow), running (vermilion ring + percent bar), done (ink check + time), failed (error icon + reason), waiting (tape-yellow hand icon + "Needs you"). Fallbacks render as a small struck-through chip then the new one: "~~Tavily~~ → Exa · limit reached". Sticky header shows overall step count. Survives refresh (state from job store).
- **Provider chip**: name, status dot+icon, quota as `412 / 1000` mono, reset time. Tapping opens a sheet with the provenance log.
- **Fact row**: claim, value, source URL, status badge: Confirmed (2+ sources, success), Single-source (warning, "reported by X"), Unverified (error, excluded from script).
- **Script view**: beats as stacked cards with timecode gutter; sentences without a source are flagged in the gutter, not hidden.
- **Approval bar**: sticky, shows "N flagged" count; "Approve & render" is disabled until flags are resolved or explicitly accepted. Spoken text is never generated before this.
- **Sheet** (bottom sheet) for secondary actions on phone, popover on desktop. Drag handle 44 px hit area.
- **Empty states**: bespoke SVG (film strip, blank slate, tape reel), one line of purpose, one primary action. **Error states**: what failed, why in plain words, what to do, retry. **Loading**: skeleton shaped like final content, no spinners except button-inline.
- **Toasts**: bottom above tab bar, 4 s, polite live region.
- **Forms**: labels always visible (no placeholder-as-label), 16 px text, inline validation after blur, numeric keyboards where relevant.

### Do / Don't

- Do reference `var(--c-*)` / token utility classes. Don't write `#fff`, `rgb()`, or font names in component files (lint rule enforces this).
- Do keep one vermilion element per screen. Don't use vermilion for errors or decoration.
- Do show status with icon + text + color. Don't rely on color alone.
- Do write microcopy that is plain and honest: "Reported by CNN Money. One source." Don't write "Boost your views!", "Supercharge", "Unlock", "Magic".
- Do use real data in empty/loading previews. Don't use lorem ipsum or stock "dashboard card grid" layouts; every screen gets a layout built around its job (timeline rail, facts ledger, script beats).
- Do design thumb-reachable actions at the bottom. Don't put primary actions in the top corners on phones.

## 7. Microcopy tone

Direct, calm, specific, a little dry. Short sentences. No exclamation marks, no hype, no "AI-powered". Never promise views or CTR. Quota is shown as it is, including "no data" when a provider does not report it.

## 8. Thumbnails and video style profile tokens

A project's style profile mirrors these tokens (palette, fonts, background mode, transition intensity 0-3, camera-move set, pacing, SFX level) and is stored as JSON, so the engine reads the same shape the UI edits. Thumbnail templates: one focal element, 2-3 words in `--f-thumb`, min 3:1 contrast, checked at 160 px wide.

## 9. Offline / PWA

Manifest with maskable icons, theme-color per mode, standalone display. Service worker caches the app shell and last 20 jobs/packages for reading. Offline banner explains what is unavailable. Resume-job banner on reopen when a job is running or waiting.

## Form controls and bars (binding, 2026-12-22)
No browser-default controls. Select -> bottom-sheet picker on mobile (Radix Dialog), popover list on wide screens. Checkbox/radio/toggle -> custom drawn controls on a visually hidden native input (so a11y and forms still work). Text inputs and textareas -> custom field shell with label, helper/error line, clear button, own focus ring. Top and bottom bars are bespoke: safe-area insets, compact-on-scroll title, raised New button, active indicator that never crosses it.
