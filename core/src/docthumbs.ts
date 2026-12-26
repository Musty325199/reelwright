/**
 * Thumbnails for long videos made of real pictures (and for long videos inside the body).
 * What 117,000 winning covers have in common is one clear idea and very few words, not a trick. So there are four layouts, each showing one thing out of THIS story,
 * and every kind of video starts with the one that suits it. The best ideas come with the script, in the same square brackets as its pictures:
 *     [thumbnail: object | IT'S EMPTY | open bank vault door]
 * Without them the free AI proposes some, and whatever is missing is taken from the strongest words and pictures the script already has.
 */
import { wordsOf, type FilmInput, type FilmScene, type FilmStory } from './film'
import { amount, directionsIn, isVague, type Direction } from './doc'
import { spokenNumbers, type FilmThumb } from './thumbs'

export type DocNiche = 'money' | 'crime' | 'horror' | 'mystery' | 'mind' | 'history' | 'body' | 'facts'
export type DocThumbStyle = 'hero' | 'behind' | 'quiet' | 'proof'
const count = (t: string, re: RegExp) => (t.match(re) ?? []).length
/** what the video is about: his own topic counts most, then the script */
export function docNiche(idea: string, script = '', style = 'real'): DocNiche {
  if (style === 'body') return 'body'
  const T: [DocNiche, RegExp][] = [
    ['money', /\b(compan(?:y|ies)|business|start-?ups?|bankrupt\w*|collapse[ds]?|ceo|founder|investors?|bitcoin|crypto\w*|bank|billion\w*|million\w*|scam|ponzi|shares?|stock|app|website|brand)\b/gi],
    ['crime', /\b(murder\w*|killer|killed|detectives?|police|crime|suspects?|robbery|heist|prison|kidnap\w*|victims?|jury|dna)\b/gi],
    ['horror', /\b(horror|scary|haunted|creepy|ghosts?|nightmares?|demon\w*|night shift|cursed)\b/gi],
    ['mystery', /\b(myster\w+|unsolved|vanished|disappear\w*|missing|unexplained|without a trace)\b/gi],
    ['mind', /\b(psycholog\w*|relationships?|dating|texting|partner|anxiety|attachment|feelings|breakup|habits?|narcissis\w*|your brain|people who)\b/gi],
    ['history', /\b(histor\w+|ancient|medieval|empire|roman?s?|king|queen|centur(?:y|ies)|war|plague|victorian|pharaoh|viking\w*)\b/gi],
    ['facts', /\b(animals?|planets?|space|ocean|engineer\w*|machines?|bridges?|species|science|nature|jobs?|built)\b/gi],
  ]
  const n = T.map(([k, re]) => ({ k, n: count(idea, re) * 6 + Math.min(8, count(script, re)) })).sort((a, b) => b.n - a.n)[0]
  return n.n > 1 ? n.k : 'facts'
}
export const DOC_ORDER: Record<DocNiche, DocThumbStyle[]> = { money: ['hero', 'proof', 'behind', 'quiet'], crime: ['quiet', 'proof', 'hero', 'behind'], horror: ['quiet', 'hero', 'behind', 'proof'], mystery: ['behind', 'quiet', 'hero', 'proof'], mind: ['proof', 'hero', 'quiet', 'behind'], history: ['hero', 'behind', 'quiet', 'proof'], body: ['hero'], facts: ['hero', 'behind', 'quiet', 'proof'] }
const ADVICE: Record<DocNiche, string> = {
  money: 'business and money: the one object the story turns on (an open vault, a dead shop, a server room) with 1 or 2 words, or the fall from the big amount to the small one.',
  crime: 'true crime: a real, ordinary place where one thing is wrong, with a time or a date and no other words. Never blood, a body or a victim.',
  horror: 'horror: a dark place with one thing wrong, no words at all.',
  mystery: 'mystery: the place it happened with the one fact that makes no sense, 1 or 2 huge words behind it.',
  mind: 'psychology and relationships: a short message and the cold answer to it that every viewer has received.',
  history: 'history: the strangest object of that time, close, with a 2 or 3 word question about it.',
  body: 'the body: the organ in trouble, huge, with the 1 to 3 words for what is happening to it.',
  facts: 'facts: the strangest thing in the video, close and huge, with a 1 to 3 word question or claim.',
}
/** the part of the script prompt that asks Claude or ChatGPT for the thumbnails */
export const thumbPrompt = (topic = '') => `THUMBNAILS
At the very end, inside the same code block, write 4 thumbnail ideas, best first, each a different idea. Use these exactly:
[thumbnail: object | 1 TO 3 WORDS | photo search | second photo search]  one thing from the story, huge, with words beside it. Example: [thumbnail: object | IT'S EMPTY | open bank vault door | old bank vault]
[thumbnail: behind | 1 OR 2 WORDS | photo search | second photo search]  huge words standing behind a person or object. Example: [thumbnail: behind | NO FOOTPRINTS | cabin snow forest]
[thumbnail: place | TIME OR DATE, or - for nothing | photo search | second photo search]  a real place with one thing wrong. Example: [thumbnail: place | 3:07 AM | one lit window night building]
[thumbnail: drop | $190,000,000 | $0]  an amount that fell
[thumbnail: message | Are you okay? | Fine.]  a message and its answer; only for psychology and relationship videos, or when the real message is in the script
[thumbnail: password | BITCOIN VAULT | WRONG PASSWORD]
${topic.trim() ? `Best for this video: ${ADVICE[docNiche(topic)]}` : `What works best:\n${(Object.keys(ADVICE) as DocNiche[]).filter((k) => k !== 'body').map((k) => `- ${ADVICE[k]}`).join('\n')}`}
Rules: a stranger understands it in half a second at the size of a stamp. The words never repeat the title, they add the strangest part. Never SHOCKING, THE TRUTH, EXPOSED. No arrows, no circles, no shocked faces. Photo searches are 2 to 4 plain words for ONE clear thing that free photo sites have. Every number must be in the script.`

/** what the free AI is asked for when the script brings no thumbnails */
export const docThumbHelp = (i: Pick<FilmInput, 'idea' | 'style'>, script = '') => { const k = docNiche(i.idea, script, i.style), body = k === 'body'; return `- thumbs: 4 thumbnail ideas, best first, each a different idea. ${body ? '' : `This is a video about ${ADVICE[k]}\n`}  Each is one of:\n  {"style":"hero","words":"1 to 3 words"${body ? ',"scene":<number of the scene where it is happening>' : ',"photo":"2 to 4 plain words for ONE clear object from this story"'}}  the thing itself, huge${body ? '' : `\n  {"style":"behind","words":"1 or 2 words","photo":"..."}  huge words standing behind a person or object\n  {"style":"quiet","stamp":"a time or date from the script, or empty","photo":"..."}  a real place with one thing wrong, no other words\n  {"style":"proof","from":"$190,000,000","to":"$0"}  an amount that fell\n  {"style":"proof","first":"the message","second":"the short answer"}  only for psychology and relationships`}\n  Rules: understood in half a second at the size of a stamp. The words never repeat a title. Never SHOCKING, THE TRUTH, EXPOSED. Every number must be in the script. Never give away the ending.` }

const clean = (s: unknown, n: number) => String(s ?? '').replace(/[*_#"“”<>{}[\]]/g, '').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim().slice(0, n).trim()
const EMPTY = /^(-|none|nothing|no words?|n\/a)$/i
const VAGUE = /\b(wow|omg|shocking|insane|unbelievable|the truth|exposed|you won'?t believe|must watch|watch this|amazing|the story|true story|the end)\b/i
const KIND: Record<string, DocThumbStyle | 'drop' | 'message' | 'password' | 'date'> = { object: 'hero', hero: 'hero', thing: 'hero', behind: 'behind', over: 'behind', place: 'quiet', quiet: 'quiet', scene: 'quiet', drop: 'drop', fall: 'drop', message: 'message', text: 'message', chat: 'message', password: 'password', login: 'password', date: 'date' }

/** one idea as the script writes it; undefined when it is not one of ours */
export function readThumb(d: Direction): Record<string, unknown> | undefined {
  const [a = '', b = '', c = '', e = ''] = d.parts, k = KIND[a.toLowerCase().replace(/[^a-z]/g, '')], none = (s: string) => (EMPTY.test(s) ? '' : s); if (!k) return
  if (k === 'drop') return { style: 'proof', from: b, to: c }; if (k === 'message') return { style: 'proof', first: b, second: c }; if (k === 'password') return { style: 'proof', label: b, result: c || 'WRONG PASSWORD' }; if (k === 'date') return { style: 'proof', date: b }
  return k === 'quiet' ? { style: k, stamp: none(b), photo: c, photo2: e } : { style: k, words: none(b), photo: c, photo2: e }
}
export const thumbsIn = (lines: { see?: string[] }[]) => lines.flatMap((l) => (l.see ?? []).flatMap(directionsIn)).filter((d) => d.kind === 'thumbnail').map(readThumb).filter((x): x is Record<string, unknown> => !!x)

const PER_FILM = 4
export function docThumbs(raw: unknown, story: Pick<FilmStory, 'lines'>, input: Pick<FilmInput, 'idea' | 'style' | 'truth'>, scenes: FilmScene[], titles: string[]): FilmThumb[] {
  const body = input.style === 'body', script = story.lines.map((l) => l.text).join(' '), niche = docNiche(input.idea, script, input.style), low = script.toLowerCase()
  const said = spokenNumbers(script), sums = new Set<number>(); for (const m of script.matchAll(/\d[\d,]*(?:\.\d+)?(?:\s*(?:thousand|million|billion|trillion)\b)?/gi)) { const n = amount(m[0]); if (n >= 0) sums.add(n) } for (const s of said) sums.add(Number(s))
  /** a number on a cover must be one the script says, written long or short; a fall to zero is allowed when the script says it is gone */
  const honest = (w: string) => [...w.matchAll(/\d[\d,]*(?:\.\d+)?(?:\s*(?:k|m|b|thousand|million|billion|trillion)\b)?/gi)].every((m) => { const n = amount(m[0]); return sums.has(n) || (n === 0 && /\b(0|zero|empty|nothing|gone|worthless|bankrupt\w*|lost)\b/i.test(script)) })
  const stem = (w: string) => w.toLowerCase().replace(/[^a-z0-9$]/g, '').replace(/(ing|ed|es|s)$/, ''), SMALL = new Set('the a an is it was were to of in on at and or for with he she they you your his her their'.split(' '))
  const repeats = (w: string) => { const W = wordsOf(w).filter((x) => !SMALL.has(x.toLowerCase().replace(/[^a-z]/g, ''))).map(stem).filter(Boolean); return W.length > 0 && titles.slice(0, 5).some((t) => { const S = new Set(wordsOf(t).map(stem)); return W.filter((x) => S.has(x)).length / W.length > 0.6 }) }
  const inScript = (t: string) => { const W = wordsOf(t.toLowerCase().replace(/[^a-z0-9' ]/g, ' ')); return W.length > 0 && W.filter((w) => low.includes(w)).length / W.length > 0.7 }
  const pics = scenes.map((s, i) => ({ s, i })).filter((x) => !x.s.card && (body || x.s.image?.search)), at = (i: number) => (pics.length ? pics.reduce((a, b) => (Math.abs(b.i - i) < Math.abs(a.i - i) ? b : a)).i : 0)
  const out: FilmThumb[] = [], keys = new Set<string>(), used = new Set<string>(), MAX: Record<DocThumbStyle, number> = { hero: body ? 4 : 2, behind: 1, quiet: 1, proof: 2 }
  const check = (o: Record<string, any>, spare: boolean): FilmThumb | undefined => {
    const style = (['hero', 'behind', 'quiet', 'proof'] as const).find((s) => s === KIND[String(o.style ?? '').toLowerCase()] || s === String(o.style ?? '').toLowerCase()); if (!style || (body && style !== 'hero')) return
    if (out.filter((t) => t.style === style).length >= MAX[style] + (spare ? 1 : 0)) return
    let scene = Number.isInteger(o.scene) && scenes[o.scene] && !scenes[o.scene].card ? (o.scene as number) : -1
    let words = clean(o.words, 40).replace(/[.,;:]+$/, '').toUpperCase(); if (body) words = words.replace(/^(IT'S|IT IS|IS) (?=\S)/, ''); if (words && (wordsOf(words).length > (style === 'behind' ? 2 : 4) || words.length > 26 || VAGUE.test(words) || !honest(words) || repeats(words))) return
    if ((style === 'hero' || style === 'behind') && !words) return; if (style === 'quiet' || style === 'proof') words = ''
    if (scene < 0) { const W = wordsOf(`${words} ${o.photo ?? ''}`.toLowerCase()).filter((w) => w.length > 3), hit = pics.map((x) => { const t = `${story.lines[x.s.line]?.text ?? ''} ${x.s.image?.search ?? ''}`.toLowerCase(); return { i: x.i, n: W.filter((w) => t.includes(w)).length } }).sort((a, b) => b.n - a.n)[0]; scene = hit?.i ?? 0 } scene = at(scene)
    const search = clean(o.photo, 50).toLowerCase().replace(/[^a-z0-9' -]/g, ' ').trim(), other = clean(o.photo2, 50).toLowerCase().replace(/[^a-z0-9' -]/g, ' ').trim(), image = !body && search && !isVague(search) ? { search, alt: other && !isVague(other) ? [other] : [], kind: 'photo' as const } : undefined
    const t: FilmThumb = { style, text: words, words, scene, ...(image ? { image } : {}), ...(body ? { focus: [0.28, 0.12, 0.44, 0.72] } : {}) }
    if (style === 'quiet') { const st = clean(o.stamp, 16).toUpperCase(); if (st && /\d/.test(st) && honest(st)) t.stamp = st; t.text = t.stamp ?? 'no words' }
    if (style === 'proof') {
      const s = (v: unknown, n: number) => clean(v, n)
      if (o.from && o.to) { const a = amount(o.from), b = amount(o.to); if (!(a > b) || !honest(String(o.from)) || !honest(String(o.to))) return; t.proof = { type: 'drop', from: s(o.from, 14).toUpperCase(), to: s(o.to, 14).toUpperCase() }; t.text = `${t.proof.from} to ${t.proof.to}` }
      else if (o.first && o.second) { const a = s(o.first, 28), b = s(o.second, 18); if (wordsOf(b).length > 4 || (niche !== 'mind' && !(inScript(a) && inScript(b)))) return; t.proof = { type: 'message', first: a, second: b }; t.text = `${a} / ${b}` }
      else if (o.label) { if (!/\b(password|passcode|locked|keys?|log ?in)\b/i.test(script)) return; t.proof = { type: 'password', label: s(o.label, 22).toUpperCase(), result: s(o.result || 'WRONG PASSWORD', 18).toUpperCase() }; t.text = String(t.proof.label) }
      else if (o.date) { const v = s(o.date, 18).toUpperCase(); if (!/\d/.test(v) || !honest(v)) return; t.proof = { type: 'date', text: v }; t.text = v }
      else return
    }
    const key = `${style}:${t.text}:${style === 'quiet' ? t.image?.search ?? scene : ''}`, pic = style === 'proof' ? '' : t.image?.search ?? `s${scene}`; if (keys.has(key) || (pic && used.has(pic)) || (words && out.some((x) => x.words === words))) return; return t
  }
  const take = (o: Record<string, any>, spare = false) => { if (out.length >= PER_FILM) return false; const t = check(o, spare); if (!t) return false; keys.add(`${t.style}:${t.text}:${t.style === 'quiet' ? t.image?.search ?? t.scene : ''}`); if (t.style !== 'proof') used.add(t.image?.search ?? `s${t.scene}`); out.push(t); return true }

  for (const o of thumbsIn(story.lines)) take(o, true)
  if (Array.isArray(raw)) for (const o of raw) if (o && typeof o === 'object') take(o as Record<string, any>)
  // the rest comes from what the script already shows: its stamps, its proof, its places
  const part = Math.ceil(story.lines.length * 0.8), early = pics.filter((x) => x.s.line < part), all = early.length ? early : pics, last = (l: number) => at(scenes.findIndex((s) => s.line >= l))
  const HIT = /\b(never|nothing|no|not|wrong|dead|dying|starving|blood|gone|alone|empty|crack\w*|secret|lied?|missing|stop\w*|trapped|locked|fake|burning|broken)\b/gi
  const short = story.lines.slice(0, part).flatMap((l, line) => l.text.split(/[.!?]+/).map((q) => ({ line, w: clean(q, 60).replace(/^(and|but|so|then|now|because|or)\s+/i, '').replace(/[,;:]+$/, '') }))).filter((q) => { const n = wordsOf(q.w).length; return n >= 1 && n <= 4 && !/^(he|she|they|this|that|there|which|who|in|on|by|at|yes|no)\b/i.test(q.w) }).map((q, k) => ({ ...q, n: count(q.w, HIT) - k / 200 })).filter((q) => q.n > 0.2 || body).sort((a, b) => b.n - a.n)
  /** the strongest words first: a stamp or a short sentence that hits, never a loose adjective */
  const strong = (w: string) => count(w, HIT) * 2 + (/\d/.test(w) ? 1 : 0) + (wordsOf(w).length > 1 ? 0.6 : 0)
  const marks = all.flatMap((x) => x.s.show.filter((q) => ['stamp', 'over', 'big'].includes(q.type)).map((q) => ({ scene: x.i, words: String(q.text ?? q.name ?? '') }))).filter((m) => strong(m.words) >= 1).sort((a, b) => strong(b.words) - strong(a.words)), cards = scenes.filter((s) => s.card && s.line < part).map((s) => s.card as Record<string, any>)
  const amounts = [...script.matchAll(/[$£€₦]\s?\d[\d,]*(?:\.\d+)?(?:\s*(?:thousand|million|billion|trillion)\b)?/gi)].map((m) => ({ t: m[0].replace(/\s+/g, ' '), n: amount(m[0]) })).sort((a, b) => b.n - a.n)[0]
  const IDEAS: Record<DocThumbStyle, Record<string, unknown>[]> = {
    hero: [...marks.map((m) => ({ ...m, style: 'hero' })), ...cards.filter((c) => c.type === 'words' && c.b && strong(String(c.b)) >= 2).map((c) => ({ style: 'hero', words: c.b })), ...short.map((q) => ({ style: 'hero', words: q.w, scene: last(q.line) }))],
    behind: [...marks.map((m) => ({ ...m, style: 'behind' })), ...short.map((q) => ({ style: 'behind', words: q.w, scene: last(q.line) }))],
    quiet: [...all.filter((x) => x.s.show.some((q) => q.type === 'label')).map((x) => ({ style: 'quiet', scene: x.i, stamp: x.s.show.find((q) => q.type === 'label')?.text })), ...all.map((x) => ({ style: 'quiet', scene: x.i }))],
    proof: [...cards.flatMap((c): Record<string, unknown>[] => (c.type === 'versus' ? [{ style: 'proof', from: c.left?.big, to: c.right?.big }] : c.type === 'password' ? [{ style: 'proof', label: c.label, result: c.result }] : [])), ...(amounts && /\b(empty|nothing|worthless|bankrupt\w*|zero)\b/i.test(script) ? [{ style: 'proof', from: amounts.t, to: '$0' }] : []), ...cards.filter((c) => c.type === 'message' && c.title && c.text).map((c) => ({ style: 'proof', first: c.title, second: c.text })), ...cards.filter((c) => c.type === 'date').map((c) => ({ style: 'proof', date: c.text }))],
  }
  for (const s of DOC_ORDER[niche]) if (!out.some((t) => t.style === s)) for (const o of IDEAS[s]) if (take(o)) break
  for (const s of [...DOC_ORDER[niche], 'hero' as const, 'quiet' as const]) for (const o of IDEAS[s]) { if (out.length >= PER_FILM) break; take(o, true) }
  if (body) for (const x of pics) { if (out.length >= 3) break; const w = (x.s.acts?.[0]?.do ?? '').replace(/_/g, ' '); take({ style: 'hero', words: w && !/healthy/.test(w) ? w : String(x.s.place).replace(/_/g, ' '), scene: x.i }, true) }
  return out.map((t, slot) => (t.image ? { ...t, slot } : t))
}
