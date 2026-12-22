/**
 * Phase 5: the render PLAN. Pure functions (no network, no ffmpeg): an approved script + the voice durations become scenes, captions and credits.
 * The ffmpeg side lives in render/ and only follows this plan. Nothing here runs without an approval record (see approval.ts and the router guard).
 */
import { captionGeom, assColor, CAPTION_STYLES, DEFAULT_CAPTIONS, type CaptionStyle } from './looks'
export type RenderFormat = 'short' | 'long'
export interface FormatSpec { width: number; height: number; fps: number; maxSceneSec: number; captionChars: number }
export const FORMATS: Record<RenderFormat, FormatSpec> = {
  short: { width: 1080, height: 1920, fps: 30, maxSceneSec: 3.5, captionChars: 22 },
  long: { width: 1920, height: 1080, fps: 30, maxSceneSec: 6, captionChars: 38 },
}
export interface RenderSentence { /** where the sentence's fact came from, shown on document and quote cards as "Source: ..." */ source?: string; text: string; kind?: 'claim' | 'framing'; beat?: string; factIds?: string[] }
export interface License { title: string; creator?: string; license: string; url: string; source: string }
export type Visual =
  | { kind: 'image'; query: string; file?: string; license?: License }
  | { kind: 'video'; query: string; file?: string; license?: License }
  | { kind: 'clip'; file: string; label: string }
  | { kind: 'graphic'; label: string }
  | { kind: 'card'; spec: import('./cards').CardSpec }
export interface CaptionChunk { text: string; start: number; end: number }
export interface Scene { index: number; start: number; end: number; duration: number; sentence: number; text: string; captions: CaptionChunk[]; visual: Visual }
export interface PlanOptions { format: RenderFormat; topic: string; /** seconds of voice per sentence, from the TTS engine */ durations: number[]; gap?: number
  /** names of people in the facts table: never used in a stock-footage query (studio never auto-fetches photos of real people) */ avoidNames?: string[]
  /** the user's own clip: placed on this sentence index (default 1) */ clip?: { file: string; sentence?: number; label?: string } }

const STOP = new Set(['about', 'after', 'again', 'also', 'because', 'before', 'being', 'between', 'could', 'during', 'every', 'first', 'from', 'have', 'into', 'just', 'later', 'more', 'most', 'other', 'over', 'reports', 'reported', 'said', 'says', 'should', 'since', 'some', 'still', 'than', 'that', 'their', 'them', 'then', 'there', 'these', 'they', 'this', 'those', 'through', 'under', 'until', 'were', 'what', 'when', 'where', 'which', 'while', 'with', 'would', 'according', 'wikipedia', 'sources', 'differ', 'learn', 'discover', 'examine', 'finally', 'next'])
/** A short stock search query from a sentence: up to three plain nouns. Capitalised words (names, places) and anything in `avoid` are dropped, so no real person is ever searched for. */
export function visualQuery(text: string, topic: string, avoid: string[] = []): string {
  const bad = new Set(avoid.flatMap((n) => n.toLowerCase().split(/\s+/)))
  const words = text.split(/\s+/).map((w, i) => ({ w: w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''), i })).filter((x) => x.w.length >= 5)
  const plain = words.filter((x) => !/^\p{Lu}/u.test(x.w) && !STOP.has(x.w.toLowerCase()) && !bad.has(x.w.toLowerCase())).map((x) => x.w.toLowerCase())
  const uniq = [...new Set(plain)].slice(0, 3)
  if (uniq.length) return uniq.join(' ')
  const t = topic.split(/\s+/).filter((w) => w.length >= 5 && !/^\p{Lu}/u.test(w) && !STOP.has(w.toLowerCase())).slice(0, 2)
  return t.join(' ') || 'abstract background'
}

/** Split a sentence into caption chunks of at most `max` characters, timed in proportion to their length across [start, end]. */
export function captionChunks(text: string, start: number, end: number, max: number, maxWords = 5): CaptionChunk[] {
  const words = text.trim().split(/\s+/).filter(Boolean); const parts: string[][] = []; let cur: string[] = []
  for (const w of words) { if (cur.length && (cur.length >= maxWords || (cur.join(' ') + ' ' + w).length > max)) { parts.push(cur); cur = [w] } else cur.push(w) }
  if (cur.length) parts.push(cur)
  // never leave a single word on its own: join it to the previous beat when that still fits, else take a word from it
  for (let i = parts.length - 1; i > 0; i--) if (parts[i].length === 1) {
    if (parts[i - 1].length < maxWords && (parts[i - 1].join(' ') + ' ' + parts[i][0]).length <= max * 1.3) { parts[i - 1].push(parts[i][0]); parts.splice(i, 1) }
    else if (parts[i - 1].length > 2) parts[i].unshift(parts[i - 1].pop() as string)
  }
  const strs = parts.map((p) => p.join(' ')); const total = strs.reduce((s, p) => s + p.length, 0) || 1; let t = start
  return strs.map((p) => { const d = ((end - start) * p.length) / total; const c = { text: p, start: t, end: t + d }; t += d; return c })
}

/** One scene per sentence; a sentence longer than the format's limit is split into several scenes so no picture stays up too long. Visuals rotate video / image, the user's clip goes where asked. */
export function planScenes(sentences: RenderSentence[], o: PlanOptions): Scene[] {
  if (sentences.length !== o.durations.length) throw new Error(`Plan needs one duration per sentence (${sentences.length} sentences, ${o.durations.length} durations).`)
  const spec = FORMATS[o.format]; const gap = o.gap ?? 0.3; const scenes: Scene[] = []; let t = 0; let rot = 0; const clipAt = o.clip ? (o.clip.sentence ?? 1) : -1
  sentences.forEach((s, si) => {
    const dur = o.durations[si] + gap; const n = Math.max(1, Math.ceil(dur / spec.maxSceneSec)); const part = dur / n
    const q = visualQuery(s.text, o.topic, o.avoidNames)
    for (let k = 0; k < n; k++) {
      const start = t + k * part; const end = start + part
      const visual: Visual = si === clipAt && k === 0 && o.clip ? { kind: 'clip', file: o.clip.file, label: o.clip.label ?? 'Your clip' } : (rot++ % 2 === 0 ? { kind: 'video', query: q } : { kind: 'image', query: q })
      // captions: the voice runs over the first `durations[si]` seconds; the gap is silence
      const speakEnd = Math.min(end, t + o.durations[si]); const caps = captionChunks(s.text, start, Math.max(start + 0.2, speakEnd), spec.captionChars)
      // when a sentence is split into scenes, each scene carries the caption chunks that fall inside it
      scenes.push({ index: scenes.length, start, end, duration: part, sentence: si, text: s.text, captions: n === 1 ? caps : captionChunks(s.text, t, t + o.durations[si], spec.captionChars).filter((c) => c.end > start && c.start < end), visual })
    }
    t += dur
  })
  return scenes
}
export const totalSeconds = (scenes: Scene[]) => (scenes.length ? scenes[scenes.length - 1].end : 0)

const ts = (s: number) => { const cs = Math.round(s * 100); const h = Math.floor(cs / 360000), m = Math.floor((cs % 360000) / 6000), sec = Math.floor((cs % 6000) / 100); return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}` }
/** ASS subtitle file for the whole video (captions are burned in by ffmpeg's subtitles filter). */
export function toAss(scenes: Scene[], format: RenderFormat, style: CaptionStyle = CAPTION_STYLES[DEFAULT_CAPTIONS]): string {
  const { width, height } = FORMATS[format]; const g = captionGeom(format, style, height, width)
  const plate = style.plate; const outline = plate ? assColor(plate.color, plate.alpha) : assColor(style.outlineColor)
  const head = `[Script Info]\nScriptType: v4.00+\nPlayResX: ${width}\nPlayResY: ${height}\nWrapStyle: 0\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n` +
    `Style: Cap,${style.font},${g.size},${assColor(style.color)},&H000000FF,${outline},${assColor(style.outlineColor)},${style.bold ? -1 : 0},0,0,0,100,100,${style.letterSpacing},0,${plate ? 3 : 1},${g.outline},0,2,${g.marginL},${g.marginR},${g.marginV},1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`
  const esc = (s: string) => { const t = s.replace(/\\/g, '').replace(/[{}]/g, '').replace(/\n/g, ' '); const u = style.uppercase ? t.toUpperCase() : t; return style.wordGap > 0 ? u.replace(/ +/g, ' ' + '\\h'.repeat(style.wordGap)) : u }
  return head + [...new Map(scenes.flatMap((s) => s.captions).map((c) => [`${c.start}|${c.end}|${c.text}`, c] as const)).values()].map((c) => `Dialogue: 0,${ts(c.start)},${ts(c.end)},Cap,,0,0,0,,${esc(c.text)}`).join('\n') + '\n'
}

/** The credits that go in the video description: one line per stock asset used, plus the user's own clip. */
export function creditsText(scenes: Scene[]): string {
  const seen = new Set<string>(); const lines: string[] = []
  for (const s of scenes) { const v = s.visual
    if ((v.kind === 'image' || v.kind === 'video') && v.license && !seen.has(v.license.url)) { seen.add(v.license.url); lines.push(`${v.license.title}${v.license.creator ? ` by ${v.license.creator}` : ''}, ${v.license.license}, ${v.license.url} (via ${v.license.source})`) }
    if (v.kind === 'clip' && !seen.has(v.file)) { seen.add(v.file); lines.push(`${v.label}: supplied by the channel owner`) } }
  return lines.join('\n')
}
