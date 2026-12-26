/**
 * Thumbnails: the writer chooses layouts and words, this file checks them, and film/web/src/thumbs.js draws them.
 * Each layout was seen again and again on faceless videos with millions of views (25 Dec 2026). What the bigger studies add: 4 to 6 words is the busiest winning length,
 * a clear face or strong contrast is on most winners, a shocked face is not needed, and nothing guarantees clicks. So every video gets four different ideas to choose from.
 */
import { objectFor, FILM_FEELS, FILM_PLACES, wordsOf, type FilmInput, type FilmScene, type FilmStory } from './film'
import { kindOf, type NicheKind } from './niches'
import { docThumbHelp, docThumbs, type DocThumbStyle } from './docthumbs'

export const THUMB_STYLES = ['moment', 'face', 'statement', 'label', 'trouble', 'versus', 'number', 'wanted', 'evidence', 'glow', 'rule'] as const
export type ThumbStyle = (typeof THUMB_STYLES)[number]
export interface FilmThumb { /** the words, kept under the old name so older videos still open */ text: string; scene: number; style?: ThumbStyle | DocThumbStyle; words?: string; hot?: string; who?: string; who2?: string; feel?: string; feel2?: string; place?: string; time?: string; object?: string; objects?: string[]; labels?: string[]; others?: { who: string; feel: string; pose: string; hold?: string; badge?: string }[]; hold?: string; hue?: string; mark?: 'box' | 'circle'; font?: 'type'; scene2?: number; badge?: string; /** a photo found only for this thumbnail, kept after the scenes' own pictures */ image?: { search: string; alt: string[]; kind: 'photo' }; slot?: number; stamp?: string; proof?: { type: string; [k: string]: unknown }; focus?: number[] }
export const THUMBS_PER_FILM = 4

/** the layouts that fit a kind of video, strongest first */
const BEST: Record<NicheKind, ThumbStyle[]> = { story: ['moment', 'trouble', 'versus', 'number', 'face', 'glow'], advice: ['statement', 'label', 'face', 'versus', 'glow'], case: ['evidence', 'wanted', 'trouble', 'glow', 'number', 'moment'], facts: ['glow', 'statement', 'moment', 'versus', 'number', 'evidence'] }
export function kindOfFilm(i: Pick<FilmInput, 'truth' | 'idea' | 'style'>): NicheKind { if (i.truth === 'story') return 'story'; const k = kindOf(i.idea); if (i.truth === 'advice') return k === 'facts' ? 'facts' : 'advice'; return k === 'facts' || k === 'case' ? k : 'case' }
/** long videos made of photos or organs have their own four layouts, in docthumbs.ts */
export const isLongPhoto = (i: Pick<FilmInput, 'style' | 'format'>) => i.format === 'long' && (i.style === 'real' || i.style === 'body')
export const bestThumbs = (i: Pick<FilmInput, 'truth' | 'idea' | 'style'> & { format?: FilmInput['format'] }): ThumbStyle[] => { const b = BEST[kindOfFilm(i)], l: ThumbStyle[] = i.format === 'long' && i.truth === 'story' ? ['rule', ...b] : b; return i.style === 'real' || i.style === 'body' ? [...l.filter((s) => s !== 'label' && s !== 'face' && !(i.style === 'body' && s === 'versus')), ...(['moment', 'evidence', 'trouble', ...(i.style === 'body' ? ['glow'] : ['versus'])] as ThumbStyle[]).filter((s) => !l.includes(s))] : l }

const WHAT: Record<ThumbStyle, string> = {
  moment: 'the hero huge in front feeling it, the event happening behind. words: none, or 2 to 5',
  face: 'one giant face on a loud plain colour. words: 1 to 4',
  statement: 'plain white, one person or thing in the middle. words: 2 to 4, a blunt sentence. Needs "object" (one thing that stands for the idea)',
  label: 'a quiet dark room, one person, a yellow label pointing at the head. words: 3 to 6 that say who this person is, like PEOPLE WHO GO QUIET',
  trouble: 'the person stuck in the worst moment, the bad fact beside them. words: 2 to 4, the fact itself, like STUCK FOR 42 DAYS',
  versus: 'two halves of the picture. Needs "labels": two labels of 1 or 2 words that clash, like DAY 1 and DAY 365, plus "feel" and "feel2"',
  number: 'a giant number over the face it hurts. words: the number and at most 1 more word, like $70,000 GONE. Only a number the script says',
  wanted: 'a pin board with the photo, eyes covered. words: 1 or 2, a verdict like NEVER FOUND. Needs "objects": 4 things from the case',
  evidence: 'a dark grainy still with one thing circled in red. words: 3 to 6, a teasing line like HE LEFT ONE THING BEHIND',
  rule: 'only when the story gives everybody a number (days left, money, a score): the hero in front with the terrible number over the head, two others behind with theirs. Needs "labels": the hero\'s number first, then the others, each 1 or 2 words like 1 DAY, 31 YEARS, 9 YEARS. No words',
  glow: 'one thing glowing against the dark. words: 2 to 4 like a film title. Needs "object" unless a person is the subject',
}
/** what the writer is asked for */
export const thumbHelp = (i: FilmInput, script = '') => isLongPhoto(i) ? docThumbHelp(i, script) : `- thumbs: 5 thumbnail ideas, each with a DIFFERENT layout, best first. Layouts that fit this video:\n${bestThumbs(i).map((s) => `  * ${s}: ${WHAT[s]}`).join('\n')}\n  Each: {"style":"<layout>","words":"...","hot":"the ONE word to colour","scene":<scene number that shows it best>,"who":"cast id","feel":"${FILM_FEELS.join('|')}","who2":"second cast id if two people","feel2":"...","object":"one plain noun","objects":["..."],"labels":["..",".."]}\n  Rules for the words: a stranger understands them in half a second and must know more. They ADD to the title, never repeat it. Concrete, not vague: never WOW, SHOCKING, THE TRUTH, YOU WON'T BELIEVE. Never give away the ending. Only claim what the script says.`

const clean = (s: unknown, n: number) => String(s ?? '').replace(/[*_#"“”<>{}]/g, '').replace(/\s+/g, ' ').trim().slice(0, n).trim()
const VAGUE = /^(wow|omg|shocking|insane|crazy|unbelievable|the truth|you won'?t believe( it| this)?|must watch|watch this|amazing|the story|true story)[.!?]*$/i
const HUE: Record<string, string> = { crying: '#3F6F8F', sad: '#3F6F8F', scared: '#7A5A8A', worried: '#8A6A3C', angry: '#8E3B32', shock: '#A8643A', happy: '#3C7D55' }
const GLOW: Record<NicheKind, string> = { story: '#FFB02E', advice: '#38C6FF', case: '#FF2D2D', facts: '#38C6FF' }
const MAXW: Record<ThumbStyle, number> = { moment: 5, face: 4, statement: 5, label: 7, trouble: 5, versus: 4, number: 3, wanted: 3, evidence: 7, glow: 5, rule: 0 }
const sameAs = (a: string, b: string) => { const A = new Set(wordsOf(a.toLowerCase().replace(/[^a-z0-9 ]/g, ''))), B = wordsOf(b.toLowerCase().replace(/[^a-z0-9 ]/g, '')); return B.length > 0 && B.filter((w) => A.has(w)).length / B.length > 0.85 && B.length > 3 }

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' '), BIG: Record<string, number> = { thousand: 1e3, million: 1e6, billion: 1e9 }
/** the numbers a script says in words ("thirty-four", "fifteen hundred", "nineteen thirty seven", "three point eight"), as the digits a thumbnail would show */
export function spokenNumbers(text: string): Set<string> {
  const out = new Set<string>(), W = text.toLowerCase().replace(/-/g, ' ').match(/[a-z]+|[^a-z\s]/g) ?? []; let run: string[] = []
  const small = (w: string) => { const a = ONES.indexOf(w); if (a >= 0) return a; const b = TENS.indexOf(w); return b >= 0 ? 20 + b * 10 : -1 }
  const read = (q: string[]) => { let tot = 0, cur = 0; for (const w of q) { const v = small(w); if (v >= 0) cur += v; else if (w === 'hundred') cur = (cur || 1) * 100; else if (BIG[w]) { tot += (cur || 1) * BIG[w]; cur = 0 } } return tot + cur }
  const flush = () => { while (run[run.length - 1] === 'and') run.pop(); if (!run.length) return; const dot = run.indexOf('point'); if (dot > 0) { out.add(`${read(run.slice(0, dot))}.${run.slice(dot + 1).map(small).filter((v) => v >= 0).join('')}`) } else { out.add(String(read(run))); const plain = run.filter((w) => w !== 'and'), big = plain.findIndex((w) => BIG[w]); if (big > 0) out.add(String(read(plain.slice(0, big)))); if (plain.every((w) => small(w) >= 0) && plain.length >= 2) for (const cut of [1, 2]) { const a = read(plain.slice(0, cut)), b = read(plain.slice(cut)); if (a >= 10 && a < 100 && b >= 1 && b < 100) out.add(`${a}${String(b).padStart(2, '0')}`) } } run = [] }
  for (const w of W) { if (small(w) >= 0 || w === 'hundred' || BIG[w] || (run.length && (w === 'and' || w === 'point'))) run.push(w); else flush() } flush(); return out
}

/** the person, place or thing a script names most */
const topName = (script: string) => { const names = new Map<string, number>(); for (const m of script.matchAll(/(?<![.!?]\s|^)\b[A-Z][a-z]{2,}(?: [A-Z][a-z]{2,})?/g)) names.set(m[0], (names.get(m[0]) ?? 0) + 1); return [...names].sort((a, b) => b[1] - a[1])[0]?.[0] }

export function normaliseThumbs(raw: unknown, story: Pick<FilmStory, 'lines' | 'cast' | 'hooks'>, input: FilmInput, scenes: FilmScene[], titles: string[], card?: { top: string; main: string }): FilmThumb[] {
  if (isLongPhoto(input)) return docThumbs(raw, story, input, scenes, titles)
  const kind = kindOfFilm(input), real = input.style === 'real' || input.style === 'body', script = story.lines.map((l) => l.text).join(' '), digits = new Set((script.match(/\d[\d,.]*/g) ?? []).map((n) => n.replace(/[,.]+$/, '').replace(/,/g, ''))), said = spokenNumbers(script), ids = new Set(story.cast.map((c) => c.id)), good = scenes.map((s, i) => ({ s, i })).filter((x) => !x.s.card && (real || x.s.people.length)), any = good.length ? good : scenes.map((s, i) => ({ s, i }))
  const seen = new Map<string, number>(); for (const x of good) for (const p of x.s.people) seen.set(p.who, (seen.get(p.who) ?? 0) + 1); const hero = [...seen].sort((a, b) => b[1] - a[1])[0]?.[0] ?? story.cast[0]?.id
  const feelOf = (who: string | undefined, i: number, want?: string) => want ?? scenes[i]?.people.find((p) => p.who === who)?.then?.feel ?? scenes[i]?.people.find((p) => p.who === who)?.feel ?? 'shock'
  const id = (v: unknown) => { const n = String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return ids.has(n) ? n : undefined }, feel = (v: unknown) => { const n = String(v ?? '').toLowerCase(); return (FILM_FEELS as readonly string[]).includes(n) && n !== 'calm' ? n : undefined }
  /** a number may only be one the script says (zero is allowed: "$0 left") */
  const honest = (w: string) => (w.match(/\d[\d,.]*/g) ?? []).every((n) => { const q = n.replace(/[,.]+$/, '').replace(/,/g, ''); return /^0+$/.test(n) || said.has(q) || digits.has(q) })
  const strongest = [...any].sort((a, b) => score(b.s) - score(a.s)); const out: FilmThumb[] = [], used = new Set<ThumbStyle>()
  function score(s: FilmScene) { return s.people.reduce((n, p) => n + ({ crying: 5, shock: 5, scared: 5, angry: 4, sad: 3, laughing: 3, worried: 2 }[p.then?.feel ?? p.feel] ?? 0), 0) + (s.camera === 'close' ? 1 : 0) + (s.place === 'stage' ? -4 : 0) }
  const add = (o: Record<string, any>, strict: boolean) => {
    const style = THUMB_STYLES.find((s) => s === String(o.style ?? '').toLowerCase()); if (!style || used.has(style) || out.length >= THUMBS_PER_FILM || (input.style === 'body' && style === 'versus')) return
    let words = clean(o.words ?? o.text, 60).replace(/[.,;:]+$/, '').toUpperCase(); if (wordsOf(words).length > MAXW[style] || VAGUE.test(words) || !honest(words) || titles.some((t) => sameAs(t, words))) { if (strict) return; words = '' }
    const labels = (Array.isArray(o.labels) ? o.labels : []).map((x: unknown) => clean(x, 14).toUpperCase()).filter((x: string) => x && honest(x)).slice(0, style === 'rule' ? 3 : 2); if (style === 'versus' && labels.length < 2) return; if (style === 'rule' && (real || input.format !== 'long' || labels.length < 2 || !labels.every((x: string) => /\d/.test(x)) || new Set(labels).size !== labels.length)) return; if (style === 'rule') words = ''; if (style !== 'versus' && style !== 'moment' && style !== 'rule' && !words) return; if (style === 'number' && !/\d/.test(words)) return
    const i = Number.isInteger(o.scene) && scenes[o.scene] && !scenes[o.scene].card ? o.scene : strongest[out.length % Math.max(1, strongest.length)]?.i ?? 0, s = scenes[i]; const who = real ? undefined : id(o.who) ?? s?.people.find((p) => p.who === hero)?.who ?? s?.people[0]?.who ?? hero, who2 = real ? undefined : id(o.who2)
    const objects = [...new Set((Array.isArray(o.objects) ? o.objects : []).map((x: unknown) => objectFor(x)).filter((x: string | undefined): x is string => !!x))].slice(0, 4) as string[], object = objectFor(o.object) ?? undefined; if ((style === 'statement' || style === 'glow') && !object && !who && !real) return
    const place = (FILM_PLACES as readonly string[]).includes(s?.place) && s.place !== 'stage' && s.place !== 'space' ? s.place : scenes.find((x) => x.place !== 'stage' && x.place !== 'space' && !x.card)?.place ?? 'living_room', f = feelOf(who, i, feel(o.feel)), hotRaw = clean(o.hot, 24).toUpperCase(), W = wordsOf(words), hot = W.includes(hotRaw) ? hotRaw : undefined
    const t: FilmThumb = { style, text: words || labels.join(' / '), words, scene: i, place, time: s?.time ?? 'day', feel: f === 'calm' ? 'worried' : f, ...(who ? { who } : {}), ...(hot && W.length > 1 ? { hot } : {}), ...(object ? { object } : {}), ...(objects.length ? { objects } : {}) }
    if (style === 'versus') { t.labels = labels; t.who2 = who2 && who2 !== who ? who2 : who; t.feel = feel(o.feel) ?? 'happy'; t.feel2 = feel(o.feel2) ?? 'crying'; t.scene2 = strongest.find((x) => x.i !== i && (!real || x.s.image?.search !== s?.image?.search))?.i ?? i; if (!who2) delete t.object }
    if (style === 'moment' && !real) { const rest = [...(s?.people ?? []), ...any.flatMap((x) => (x.s.place === s?.place ? x.s.people : []))].filter((p, k, a) => p.who !== who && a.findIndex((q) => q.who === p.who) === k).slice(0, 2); t.others = rest.map((p) => ({ who: p.who, feel: p.then?.feel ?? p.feel, pose: p.hold ? 'reach' : p.pose, ...(p.hold ? { hold: p.hold } : {}) })) }
    if (style === 'rule') { const rest = [...new Set([who2, ...story.cast.map((c) => c.id)])].filter((x): x is string => !!x && x !== who).slice(0, labels.length - 1); if (!who || !rest.length) return; t.badge = labels[0]; t.text = labels.slice(0, rest.length + 1).join(' / '); t.others = rest.map((w, k) => ({ who: w, feel: feelOf(w, i, k === 0 && !feel(o.feel2) ? 'shock' : feel(o.feel2)), pose: 'stand', badge: labels[k + 1] })) }
    if (style === 'wanted') { if (who2 && who2 !== who) t.who2 = who2; const more = [...objects, ...(object ? [object] : []), ...scenes.flatMap((x) => [...x.show.map((q) => q.name), ...x.people.map((p) => p.hold)]).map((n) => objectFor(n)).filter((n): n is string => !!n)]; t.objects = [...new Set(more)].slice(0, 4) }
    if (style === 'trouble') t.hue = real ? '#8E1813' : HUE[t.feel ?? ''] ?? '#8A6A3C'; if (style === 'glow') { t.hue = GLOW[kind]; if (object && o.who == null) delete t.who; if (kind === 'case') t.font = 'type'; if (kind === 'case' && t.object) t.time = 'night' } if (style === 'evidence') { t.time = 'night'; t.mark = out.some((x) => x.mark) || kind !== 'case' ? 'box' : 'circle' } if (style === 'number' && !t.object && /[$£€₦]/.test(words)) t.object = 'money-with-wings'
    used.add(style); out.push(t)
  }
  // inside the body: no drawn object on top of a real organ, and the picture is the one the words talk about
  const fit = (o: Record<string, any>) => { if (input.style !== 'body') return o; const { object: _o, objects: _s, ...q } = o, W = wordsOf(clean(q.words ?? q.text, 60).toLowerCase()).map((w) => w.replace(/[^a-z]/g, '').replace(/s$/, '')).filter((w) => w.length > 3 && !/^(your|this|that|with|from|first|only|what|when|where|feel)$/.test(w)), hit = good.map((x) => { const l = (story.lines[x.s.line]?.text ?? '').toLowerCase(); return { i: x.i, n: W.filter((w) => l.includes(w)).length + (x.s.acts?.some((a) => !a.now && a.do !== 'healthy') ? 0.5 : 0) } }), top = Math.max(0, ...hit.map((h) => h.n)), same = hit.find((h) => h.i === q.scene); return top >= 1 && (same?.n ?? 0) < top ? { ...q, scene: hit.find((h) => h.n === top)!.i } : q }
  for (const o of Array.isArray(raw) ? raw : []) if (o && typeof o === 'object') add(fit(o as Record<string, any>), true)
  // whatever the writer left open is filled from the story itself: its hook words, its strongest scenes
  const both = card?.main ? `${card.top} ${card.main}`.trim() : '', hot = card?.main?.split(' ').pop(), money = /[$£€₦]\s?\d[\d,.]*\d|\d[\d,.]*\s?(?:million|billion|years|days|hours)/i.exec(script)?.[0], thing = input.style === 'body' ? undefined : scenes.flatMap((x) => [...x.show.filter((q) => q.type === 'object').map((q) => q.name), ...x.people.map((p) => p.hold)]).map((n) => objectFor(n)).find(Boolean)
  const plan: Partial<Record<ThumbStyle, Record<string, unknown>>> = { moment: { words: real ? both || card?.main : '' }, face: { words: card?.main, hot }, statement: { words: both, hot, object: thing }, label: { words: both }, trouble: { words: both || card?.main, hot }, versus: { labels: ['BEFORE', 'AFTER'] }, number: { words: money }, wanted: { words: 'NEVER SOLVED' }, evidence: { words: both, hot }, glow: { words: both || card?.main, hot, object: kind === 'story' ? undefined : thing } }
  if (real || input.format === 'long') delete plan.versus // two unrelated photos called BEFORE and AFTER would be a lie
  if (!/\b(unsolved|never (found|solved|caught)|mystery)\b/i.test(script)) delete plan.wanted
  // on real pictures the words must sit on the picture they are about, and four copies of one line are not four ideas
  const about = (w: string, n: number) => { const own = spoken.find((x) => x.w.toUpperCase() === w), on = own && good.filter((x) => x.s.line === own.line); if (on?.length) return on[0].i; const q = wordsOf(w.toLowerCase()).filter((x) => x.length > 3), hit = good.map((x) => { const l = (story.lines[x.s.line]?.text ?? '').toLowerCase(); return { i: x.i, n: q.filter((y) => l.includes(y)).length } }), top = Math.max(0, ...hit.map((h) => h.n)), first = scenes[hit.find((h) => h.n === top)?.i ?? 0]?.line, L = top ? hit.filter((h) => h.n === top && scenes[h.i].line === first) : hit.slice(0, 2); return L[n % Math.max(1, L.length)]?.i }
  // short sentences the script really says, never from the ending, the ones that hit the viewer first
  const lines = story.lines.slice(0, Math.ceil(story.lines.length * 0.75)), HIT = /\b(you|your|never|nothing|no|not|wrong|dead|die[sd]?|dying|starving|blood|gone|alone|kill\w*|crack\w*|secret|lied?|missing|stop\w*|trapped)\b/gi, spoken = real ? lines.flatMap((l, line) => l.text.split(/[.!?]+/).map((q) => ({ line, w: clean(q, 60).replace(/^(and|but|so|then|now|because|or)\s+/i, '').replace(/[,;:]+$/, '') }))).filter((q) => { const n = wordsOf(q.w).length; return n >= 2 && n <= 5 && !/^(he|she|they|this|that|there|which|who)\b/i.test(q.w) }).map((q, k) => ({ ...q, n: (q.w.match(HIT) ?? []).length - k / 100 })).sort((a, b) => b.n - a.n) : []
  const alt = real ? [both, ...spoken.slice(0, 4).map((q) => q.w), card?.main ?? '', topName(script) ?? ''].map((w) => clean(w, 60).toUpperCase()).filter((w, k, a) => w && honest(w) && !VAGUE.test(w) && wordsOf(w).length <= 5 && !titles.some((t) => sameAs(t, w)) && a.indexOf(w) === k) : []
  for (const s of [...bestThumbs(input), ...THUMB_STYLES.filter((x) => !real || (x !== 'face' && x !== 'label'))]) { const P = plan[s]; if (!P) continue; const free = alt.filter((w) => !out.some((x) => x.words === w)), w = s === 'number' || s === 'wanted' ? String(P.words ?? '') : free[0] ?? alt[out.length % Math.max(1, alt.length)]; add({ style: s, scene: strongest[out.length % Math.max(1, strongest.length)]?.i, ...P, ...(real && w ? { words: w, hot: wordsOf(w).pop(), scene: about(w, out.length) } : {}) }, false) }
  if (out.length < 3) { // the words were not usable: the name the video is about always is
    const name = topName(script) ?? wordsOf(titles[0] ?? '').sort((a, b) => b.length - a.length)[0]
    if (name) for (const s of bestThumbs(input)) if (s !== 'versus' && s !== 'number' && s !== 'wanted' && s !== 'rule') add({ style: s, words: name, scene: strongest[out.length % Math.max(1, strongest.length)]?.i, object: thing }, false)
  }
  return out
}
