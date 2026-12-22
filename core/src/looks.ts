/**
 * Style presets the render READS (job file -> render.ts / cards.ts / toAss). No palette, font, grain or caption value lives in the render code.
 *  - A LOOK is the picture side: colours, card fonts, grain, the credit bar and the split-screen panel.
 *  - A CAPTION STYLE is the burned-in subtitles: font, size, colour, outline or plate, and where they sit.
 * Video fonts are bundled in render/fonts (see docs/FONTS.md) and are separate from the app's UI fonts (their internal family names start "RW ").
 * Hex colours are written #RRGGBB here and nowhere else in the render path.
 */
import type { RenderFormat } from './render'

export interface Look {
  id: string; name: string; blurb: string
  colors: { ink: string; paper: string; paper2: string; accent: string; muted: string; line: string; ink2: string; inkline: string }
  /** internal family names of the bundled render fonts */
  fonts: { display: string; body: string; mono: string }
  /** font sizes the card style sheet starts from (each card sets its own size on top) */ cardBase: { display: number; body: number; mono: number; monoSpacing: number }
  /** film-grain strength (ffmpeg noise) by card ground */ grain: { paper: number; paperSoft: number; ink: number; inkSoft: number }
  vignette: string
  /** credit bar over a photo and the split-screen panel */ layout: { barFill: string; barLabel: string; panelFill: string; panelGrain: number; panelText: string; labelSize: number; barLabelSize: number
    /** vertical placement as a share of the height; kept above the caption zone (see SAFE) */ barTop: number; barHeight: number; splitLabelY: number }
}
export const PAPER_AND_INK: Look = {
  id: 'paper-ink', name: 'Paper and ink', blurb: 'Documentary: warm paper cards, near-black ink, one vermilion accent, a little film grain.',
  colors: { ink: '#16140F', paper: '#F3EFE6', paper2: '#E9E4D7', accent: '#C02F17', muted: '#5E584B', line: '#CFC8B6', ink2: '#25231D', inkline: '#7D7766' },
  fonts: { display: 'RW Display', body: 'RW Body', mono: 'RW Mono' },
  cardBase: { display: 80, body: 40, mono: 30, monoSpacing: 3 },
  grain: { paper: 9, paperSoft: 7, ink: 13, inkSoft: 12 }, vignette: 'PI/6',
  layout: { barFill: 'black@0.6', barLabel: '#D9D9D9', panelFill: '#16140F', panelGrain: 10, panelText: '#FFFFFF', labelSize: 0.06, barLabelSize: 0.04, barTop: 0.47, barHeight: 0.066, splitLabelY: 0.545 },
}
export const LOOKS: Record<string, Look> = { [PAPER_AND_INK.id]: PAPER_AND_INK }

export interface CaptionStyle {
  id: string; name: string; blurb: string
  font: string; bold: boolean
  /** sizes in video pixels (the ASS canvas is the video size) */ size: { short: number; long: number }
  color: string; outlineColor: string
  /** outline width; for a plate style this is the padding around the text */ outline: { short: number; long: number }
  /** a solid plate behind the text (ASS BorderStyle 3) instead of a plain outline */ plate: { color: string; alpha: number } | null
  letterSpacing: number; uppercase: boolean
  /** extra hard spaces added at each word gap, so the outline of one word never touches the next (0 for a plate style) */ wordGap: number
  /** estimated advance of one character as a share of the font size (for the safe-area test) */ charWidth: number
}
export const CAPTION_STYLES: Record<string, CaptionStyle> = {
  plain: { id: 'plain', name: 'Plain', blurb: 'Bold sans-serif, white with a heavy dark outline. Reads on any picture.', font: 'RW Body', bold: false, size: { short: 92, long: 80 }, color: '#FFFFFF', outlineColor: '#000000', outline: { short: 6, long: 5 }, plate: null, letterSpacing: 0, uppercase: false, wordGap: 1, charWidth: 0.6 },
  editorial: { id: 'editorial', name: 'Editorial plate', blurb: 'Bold serif in paper white on a solid ink plate, like a documentary lower-third.', font: 'RW Caption Serif', bold: false, size: { short: 84, long: 74 }, color: '#F3EFE6', outlineColor: '#16140F', outline: { short: 14, long: 11 }, plate: { color: '#16140F', alpha: 0.12 }, letterSpacing: 0, uppercase: false, wordGap: 0, charWidth: 0.54 },
}
export const DEFAULT_LOOK = PAPER_AND_INK.id, DEFAULT_CAPTIONS = 'plain'
export interface StyleChoice { look?: string; captions?: string }
export function resolveStyle(c: StyleChoice | undefined): { look: Look; captions: CaptionStyle } {
  const look = LOOKS[c?.look ?? DEFAULT_LOOK]; const captions = CAPTION_STYLES[c?.captions ?? DEFAULT_CAPTIONS]
  if (!look) throw new Error(`Unknown look "${c?.look}". Known: ${Object.keys(LOOKS).join(', ')}`)
  if (!captions) throw new Error(`Unknown caption style "${c?.captions}". Known: ${Object.keys(CAPTION_STYLES).join(', ')}`)
  return { look, captions }
}

/** Where captions may sit. Shorts: bottom edge at 76% of the height, top no higher than 52%, and the right-hand rail (like, comment, share buttons) kept clear. Long form: the lower third. */
export const SAFE = {
  short: { top: 0.52, bottom: 0.76, rightRail: 0.176, left: 0.065 },
  long: { top: 2 / 3, bottom: 0.9, rightRail: 0.083, left: 0.083 },
} as const
export interface CaptionGeom { size: number; outline: number; marginV: number; marginL: number; marginR: number; lineH: number }
export function captionGeom(format: RenderFormat, st: CaptionStyle, height: number, width: number): CaptionGeom {
  const s = SAFE[format]; const size = st.size[format]; const outline = st.outline[format]
  return { size, outline, marginV: Math.round(height * (1 - s.bottom)), marginL: Math.round(width * s.left), marginR: Math.round(width * s.rightRail), lineH: Math.round(size * 1.25) }
}
/** "#RRGGBB" -> ASS "&H00BBGGRR" (alpha 0 = opaque, 1 = clear) */
export const assColor = (hex: string, alpha = 0) => `&H${Math.round(alpha * 255).toString(16).toUpperCase().padStart(2, '0')}${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}`.toUpperCase()
/** ffmpeg colour "0xRRGGBB" */ export const ffColor = (hex: string) => `0x${hex.slice(1)}`
