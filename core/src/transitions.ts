/**
 * Transitions chosen by MEANING: what the next sentence does decides how the picture changes, not a random effect.
 *   topic change (a new chapter, the payoff)      -> dip to black: the old subject ends and a new one begins
 *   time jump (a later year, "years later")        -> dip to paper: time passes
 *   contrast ("But", "However", "Despite")         -> flash cut: a hard cut with a short flash, the picture turns
 *   anything else (the story simply continues)     -> plain cut
 * Pure and deterministic. The render applies a fade to the two segments that touch, so no segment is blended with another and the file stays cut-and-concat.
 * Two effects never run in a row unless the second is a topic change, and a sentence shorter than a second never gets one.
 */
export type TransitionKind = 'cut' | 'dip_black' | 'dip_paper' | 'flash'
export interface Transition { sentence: number; kind: TransitionKind; why: string }
export interface TSentence { text: string; beat?: string }

const beatKind = (b?: string) => (b ?? '').split(':')[0]
const chapterOf = (b?: string) => (/^ch:(\d+)/.exec(b ?? '') ?? [])[1]
const CONTRAST = /^\s*["“]?(but|however|yet|still|instead|despite|even so|nevertheless|on the other hand|and yet|except|although|though)\b/i
const TIME_WORDS = /\b(years? later|months? later|weeks? later|days? later|decades? later|the (next|following) (year|month|decade)|by then|by the end of (that|the) (year|decade)|a (year|decade) (earlier|before|after)|years? (earlier|before))\b/i
const years = (t: string) => [...t.matchAll(/\b(1[5-9]\d{2}|20\d{2})\b/g)].map((m) => +m[1])

/** The year the story is "at" after a sentence: the latest year it mentions, or the previous one. */
export function planTransitions(sentences: TSentence[], opts: { minSeconds?: (i: number) => number } = {}): Transition[] {
  const out: Transition[] = []; let at: number | undefined; let lastEffect = -2
  sentences.forEach((s, i) => {
    const prev = sentences[i - 1]; const ys = years(s.text); let kind: TransitionKind = 'cut'; let why = 'the story continues'
    if (i === 0) { why = 'the opening'; at = ys.length ? Math.max(...ys) : at; out.push({ sentence: i, kind, why }); return }
    const newChapter = chapterOf(s.beat) !== undefined && chapterOf(s.beat) !== chapterOf(prev.beat) && beatKind(prev.beat) !== 'rehook'
    const fromRehook = beatKind(prev.beat) === 'rehook' && beatKind(s.beat) !== 'rehook'
    const payoff = beatKind(s.beat) === 'payoff' && beatKind(prev.beat) !== 'payoff'
    if (newChapter || fromRehook || payoff) { kind = 'dip_black'; why = payoff ? 'the payoff begins: the story is delivered' : 'a new chapter: the topic changes' }
    else if (TIME_WORDS.test(s.text) || (ys.length && at !== undefined && Math.min(...ys) - at >= 2 && !/\b(since|until|from)\b/i.test(s.text.slice(0, 20)))) { kind = 'dip_paper'; why = TIME_WORDS.test(s.text) ? 'time passes ("' + (TIME_WORDS.exec(s.text)?.[0] ?? '') + '")' : `time jumps from ${at} to ${Math.min(...ys)}` }
    else if (CONTRAST.test(s.text)) { kind = 'flash'; why = 'a contrast: the sentence turns against the one before' }
    if (kind !== 'cut' && kind !== 'dip_black' && i - lastEffect < 2) { kind = 'cut'; why = 'kept as a plain cut: the previous change was one sentence ago' }
    if (kind !== 'cut' && (opts.minSeconds?.(i) ?? 99) < 1) { kind = 'cut'; why = 'kept as a plain cut: the sentence is under a second' }
    if (kind !== 'cut') lastEffect = i
    if (ys.length) at = Math.max(at ?? 0, ...ys)
    out.push({ sentence: i, kind, why })
  })
  return out
}
/** Fade lengths in seconds for each kind: how long the old picture fades out and the new one fades in. */
export const FADES: Record<TransitionKind, { out: number; in: number; color: 'black' | 'paper' | 'white' }> = {
  cut: { out: 0, in: 0, color: 'black' }, dip_black: { out: 0.25, in: 0.35, color: 'black' }, dip_paper: { out: 0.2, in: 0.3, color: 'paper' }, flash: { out: 0, in: 0.14, color: 'white' },
}
