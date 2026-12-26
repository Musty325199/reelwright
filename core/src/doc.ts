/**
 * Long videos with real pictures are cut like a documentary: real photos and clips, and graphics for everything a photo cannot show
 * (a date, an amount, a password, empty wallets, a flight, a court paper).
 *
 * The pictures can be written into the script itself. A line in square brackets belongs to the spoken line above it:
 *     He was the only person who knew the password.
 *     [password: QUADRIGA COLD WALLET | WRONG PASSWORD]
 * So a script from any good free AI carries its own pictures, and nothing here has to guess.
 */
import { thumbPrompt } from './docthumbs'
export const DOC_KINDS = ['photo', 'clip', 'date', 'number', 'words', 'password', 'boxes', 'people', 'bars', 'chart', 'timeline', 'map', 'message', 'document', 'news', 'quote', 'list', 'versus', 'flow', 'stamp', 'label', 'over', 'burst', 'split', 'music', 'same', 'thumbnail'] as const
export type SeeKind = (typeof DOC_KINDS)[number]
export type DocCard = { type: string; [k: string]: unknown }
export interface Direction { kind: SeeKind; parts: string[]; word?: string }

const SYN: Record<string, SeeKind> = { picture: 'photo', image: 'photo', pic: 'photo', photograph: 'photo', video: 'clip', footage: 'clip', broll: 'clip', calendar: 'date', year: 'date', amount: 'number', money: 'number', stat: 'number', text: 'words', big: 'words', title: 'words', login: 'password', wallets: 'boxes', vaults: 'boxes', safes: 'boxes', crowd: 'people', customers: 'people', bar: 'bars', compare: 'bars', graph: 'chart', line: 'chart', flight: 'map', route: 'map', website: 'message', notice: 'message', email: 'message', post: 'message', paper: 'document', court: 'document', report: 'document', headline: 'news', newspaper: 'news', vs: 'versus', arrows: 'flow', place: 'label', location: 'label', behind: 'over', overlay: 'over', montage: 'burst', photos: 'burst', side: 'split', comparephotos: 'split', keep: 'same', hold: 'same', thumb: 'thumbnail', cover: 'thumbnail' }
const kindOf = (v: string): SeeKind | undefined => { const n = v.toLowerCase().replace(/[^a-z]/g, ''); return (DOC_KINDS as readonly string[]).includes(n) ? (n as SeeKind) : SYN[n] ?? ((DOC_KINDS as readonly string[]).includes(n.replace(/s$/, '')) ? (n.replace(/s$/, '') as SeeKind) : undefined) }
const GROUP = /\[\s*([A-Za-z][A-Za-z -]{1,14}?)\s*(?::\s*([^\]]*))?\]/g
/** every direction in a piece of text; words in brackets that are not a direction are left alone */
export function directionsIn(t: string): Direction[] {
  const out: Direction[] = []
  for (const m of t.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").matchAll(GROUP)) { const kind = kindOf(m[1]); if (!kind) continue; let body = (m[2] ?? '').trim(), word: string | undefined; const w = /\s*@\s*"?([A-Za-z0-9$'-]+)"?\s*$/.exec(body); if (w) { word = w[1].toLowerCase(); body = body.slice(0, w.index).trim() } const parts = body.split('|').map((x) => x.trim()).filter(Boolean); if (!parts.length && kind !== 'same') continue; out.push({ kind, parts, ...(word ? { word } : {}) }) }
  return out
}
export const directionText = (d: Direction) => `[${d.kind}${d.parts.length ? `: ${d.parts.join(' | ')}` : ''}${d.word ? ` @${d.word}` : ''}]`
/** Splits a pasted script into spoken lines, each with the directions written under it (or inside it). */
export function readDirected(text: string): { text: string; see: string[] }[] {
  const out: { text: string; see: string[] }[] = []; let early: string[] = []
  for (const raw of text.split(/\n+/)) { const see = directionsIn(raw).map(directionText), said = raw.replace(GROUP, (all, k) => (kindOf(k) ? '' : all)).replace(/^[\s*_>\-–•]+(?=\s|$)/, '').trim(); const spoken = /[A-Za-z0-9]/.test(said.replace(GROUP, '')) ? said : ''; if (spoken) { out.push({ text: spoken, see: [...early, ...see] }); early = [] } else if (see.length) { if (out.length) out[out.length - 1].see.push(...see); else early.push(...see) } }
  return out
}
/** An answer copied whole from Claude or ChatGPT: only the script inside its code block is wanted, not the titles and sources around it. */
export const scriptIn = (text: string) => { const m = /```[a-z]*\s*\n([\s\S]*?)(?:\n```|$)/i.exec(text); return m && m[1].trim().split(/\s+/).length > 19 ? m[1].trim() : text.replace(/^```.*$/gm, '') }
/** how many pictures a script brings with it */
export const picturesIn = (text: string) => directionsIn(text).filter((d) => d.kind !== 'music' && d.kind !== 'same' && d.kind !== 'thumbnail').length
/** the spoken words alone, for counting and for the voice */
export const spokenOnly = (text: string) => readDirected(text).map((l) => l.text).join('\n')

const cut = (s: unknown, n: number) => { const t = String(s ?? '').replace(/[*_#]+/g, '').replace(/\s*[—–]\s*/g, ', ').replace(/\s+/g, ' ').trim(); return t.length <= n ? t : t.slice(0, n + 1).replace(/\s?\S*$/, '').trim() || t.slice(0, n) }
const int = (s: unknown) => { const m = /\d[\d,]*/.exec(String(s ?? '')); return m ? Number(m[0].replace(/,/g, '')) : NaN }
/** 1.2 million and $900 become numbers that can be compared */
export const amount = (s: unknown): number => { const m = /(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|m|mn|million|b|bn|billion|trillion)?\b/i.exec(String(s ?? '')); if (!m) return NaN; const u = (m[2] ?? '').toLowerCase()[0]; return parseFloat(m[1].replace(/,/g, '')) * ({ k: 1e3, t: 1e3, m: 1e6, b: 1e9 }[u] ?? 1) * (/trillion/i.test(m[2] ?? '') ? 1e9 : 1) }
const pair = (s: string) => { const i = s.search(/\s*[=:]\s*/); return i < 1 ? { label: s, value: '' } : { label: s.slice(0, i).trim(), value: s.slice(i).replace(/^\s*[=:]\s*/, '') } }
const route = (s: string[]) => s.flatMap((x) => x.split(/\s*(?:>|→|->|\bto\b)\s*/i)).map((x) => cut(x, 24)).filter(Boolean)
/** A direction that is a graphic, checked: too long, empty or impossible ones give nothing. */
export function cardOf(d: Direction): DocCard | undefined {
  const [a = '', b = '', c = ''] = d.parts, all = d.parts
  switch (d.kind) {
    case 'date': { const t = cut(a, 26); return /\d|[A-Z]{3}/i.test(t) ? { type: 'date', text: t, ...(b ? { label: cut(b, 26).toUpperCase() } : {}) } : undefined }
    case 'number': return /\d/.test(a) ? { type: 'number', value: cut(a, 18), ...(b ? { label: cut(b, 46) } : {}) } : a ? { type: 'words', a: cut(a, 40), ...(b ? { b: cut(b, 34) } : {}) } : undefined
    case 'words': return { type: 'words', a: cut(a, 40), ...(b ? { b: cut(b, 34) } : {}), ...(c ? { c: cut(c, 34) } : {}) }
    case 'password': return { type: 'password', label: cut(a, 34) || 'PASSWORD', ...(b ? { result: cut(b, 26) } : {}) }
    case 'boxes': { const n = int(a); if (!(n >= 1 && n <= 12)) return; const m = int(b); return { type: 'boxes', total: n, marked: m >= 0 ? Math.min(n, m) : 0, word: cut(b.replace(/[\d,]+/g, ''), 10).toUpperCase() || 'EMPTY', ...(c ? { label: cut(c, 46) } : {}) } }
    case 'people': { const n = int(a); if (!(n >= 1)) return; const m = int(b), k = Math.min(n, 100), textB = b && !(m >= 0) ? b : c; return { type: 'people', total: k, marked: m >= 0 ? Math.round(Math.min(n, m) * k / n) : 0, ...(textB ? { label: cut(textB, 34) } : {}) } }
    case 'bars': { const L = all.filter((x) => /[=:]/.test(x) && /\d/.test(x)).map(pair).map((q) => ({ label: cut(q.label, 22), value: cut(q.value, 16), n: amount(q.value) })).filter((q) => q.n >= 0).slice(0, 5), t = all.find((x) => !/[=:]/.test(x)); return L.length > 1 ? { type: 'bars', items: L, ...(t ? { title: cut(t, 46) } : {}) } : undefined }
    case 'chart': { const L = all.filter((x) => /[=:]/.test(x) && /\d/.test(x)).map(pair).map((q) => ({ label: cut(q.label, 14), value: cut(q.value, 14), n: amount(q.value) })).filter((q) => q.n >= 0).slice(0, 8), t = all.find((x) => !/[=:]/.test(x)); return L.length > 1 ? { type: 'chart', points: L, ...(t ? { title: cut(t, 46) } : {}), ...(L.length === 2 && Math.max(L[0].n, L[1].n) > 8 * Math.min(L[0].n, L[1].n) ? { steep: true } : {}) } : undefined }
    case 'timeline': { const L = all.filter((x) => /[=:]/.test(x)).map(pair).map((q) => ({ label: cut(q.label, 14), value: cut(q.value, 40) })).slice(0, 7), t = all.find((x) => !/[=:]/.test(x)); return L.length > 1 ? { type: 'timeline', items: L, ...(t ? { title: cut(t, 46) } : {}) } : undefined }
    case 'map': { const p = route(all).slice(0, 4); return p.length ? { type: 'map', places: p } : undefined }
    case 'message': return { type: 'message', ...(b ? { title: cut(a, 40), text: cut(b, 190) } : { text: cut(a, 190) }), ...(c ? { site: cut(c, 40) } : {}) }
    case 'document': { const L = all.slice(1).map((x) => ({ text: cut(x.replace(/^\*+|\*+$/g, ''), 90), mark: /^\*.*\*$/.test(x) })).filter((x) => x.text).slice(0, 5); if (!L.length) return; if (!L.some((x) => x.mark)) L[L.length - 1].mark = true; return { type: 'document', title: cut(a, 34), lines: L } }
    case 'news': return a ? { type: 'news', text: cut(a, 70) } : undefined
    case 'quote': return a ? { type: 'quote', text: cut(a, 150), ...(b ? { who: cut(b, 46) } : {}) } : undefined
    case 'list': { const L = all.slice(1).map((x) => cut(x, 44)).slice(0, 5); return L.length > 1 ? { type: 'list', label: cut(a, 40), items: L } : undefined }
    case 'versus': { const q = (x: string) => { const p = pair(x); return p.value ? { big: cut(p.label, 14), label: cut(p.value, 34) } : { big: cut(x, 14) } }; return a && b ? { type: 'versus', left: q(a), right: q(b) } : undefined }
    case 'flow': { const p = route(all).slice(0, 4); return p.length > 1 ? { type: 'flow', items: p } : undefined }
    default: return
  }
}
/** the same graphics as JSON from a planning model: every field is put through the check above */
export function cardFromModel(o: Record<string, any>): DocCard | undefined {
  const s = (v: unknown) => (v == null ? '' : String(v)), L = (v: unknown): any[] => (Array.isArray(v) ? v : []), kv = (v: unknown) => L(v).map((x) => (x && typeof x === 'object' ? `${s(x.label ?? x.name ?? x.year ?? x.when)} = ${s(x.value ?? x.text ?? x.what)}` : s(x))), kind = kindOf(s(o.type)); if (!kind) return
  const P: Partial<Record<SeeKind, unknown[]>> = { date: [o.text ?? o.value ?? o.date, o.label], number: [o.value ?? o.text, o.label], words: [o.a ?? o.text ?? o.value, o.b, o.c], password: [o.label ?? o.text, o.result], boxes: [o.total, `${s(o.marked ?? 0)} ${s(o.word)}`, o.label], people: [o.total, s(o.marked ?? 0), o.label], bars: [o.title ?? o.label, ...kv(o.items)], chart: [o.title ?? o.label, ...kv(o.points ?? o.items)], timeline: [o.title ?? o.label, ...kv(o.items)], map: L(o.places ?? o.items), message: o.title ? [o.title, o.text, o.site] : [o.text], document: [o.title, ...L(o.lines).map((x) => (x && typeof x === 'object' ? (x.mark ? `*${s(x.text)}*` : s(x.text)) : s(x)))], news: [o.text ?? o.headline ?? o.title], quote: [o.text, o.who], list: [o.label ?? o.title, ...L(o.items)], versus: [o.left, o.right].map((x) => (x && typeof x === 'object' ? `${s(x.big)}${x.label ? ` = ${s(x.label)}` : ''}` : s(x))), flow: L(o.items ?? o.places) }
  return cardOf({ kind, parts: (P[kind] ?? []).map((x) => s(x).replace(/\|/g, '/').trim()).filter(Boolean) })
}

const MON = 'January|February|March|April|May|June|July|August|September|October|November|December'
/** What a line says that a photo cannot show, found without any AI: a date, an amount, a count. */
export function ruleCard(t: string): { card: DocCard; word?: string } | undefined {
  const w = (s: string) => s.toLowerCase().replace(/[^a-z0-9$'-].*$/, ''), d = new RegExp(`\\b(${MON})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(1[5-9]\\d\\d|20\\d\\d))?\\b|\\b(${MON}),?\\s+(1[5-9]\\d\\d|20\\d\\d)\\b`, 'i').exec(t); if (d) return { card: { type: 'date', text: d[0].toUpperCase().replace(',', '') }, word: w(d[0]) }
  const m = /([$£€₦]\s?\d[\d,.]*\d?(?:\s?(?:thousand|million|billion|trillion))?|\b\d[\d,.]*\s?(?:%|percent)|\b\d[\d,]*(?:\.\d+)?\s(?:thousand|million|billion|trillion)?\s?(?:dollars|pounds|euros|naira|bitcoins?)\b)/i.exec(t)
  if (m) { const money = /dollars/i.test(m[0]) ? '$' : /pounds/i.test(m[0]) ? '£' : /euros/i.test(m[0]) ? '€' : /naira/i.test(m[0]) ? '₦' : '', v = `${money}${m[0].replace(/\s?(dollars|pounds|euros|naira)\b/i, '').replace(/\s?percent/i, '%')}`.trim().toUpperCase(); if ((amount(v) >= 10 || /%/.test(v)) && v.length <= 18) return { card: { type: 'number', value: v }, word: w(m[0].trim()) } }
  const y = /^(?:Then came|In|By|It was)\s+(1[5-9]\d\d|20\d\d)\b/i.exec(t); if (y) return { card: { type: 'date', text: y[1] }, word: y[1] }
  return
}
/** Searches that only bring a picture that has nothing to do with the story. */
const EMPTY_WORDS = new Set('beach beautiful sunset sunrise tropical nature sky cloud landscape question mark exclamation clock wall calendar page portrait painting houseplant plant withered running shoe playhouse idea light bulb lightbulb puzzle maze background texture sign arrow number thinking success failure time truth lie secret mystery story people man woman person hand face world globe earth red warning empty icon symbol photo picture image concept abstract old young dark sad happy big small'.split(' '))
export const isVague = (q: string) => q.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean).every((w) => EMPTY_WORDS.has(w) || EMPTY_WORDS.has(w.replace(/s$/, '')))

/** What he gives to free Claude or ChatGPT: it writes the script and says what is on screen. */
export function writerPrompt(o: { topic?: string; minutes?: number; channel?: string }): string {
  const min = Math.min(12, Math.max(3, Math.round(o.minutes ?? 8))), words = Math.round(min * 165 / 10) * 10
  return `Write a YouTube documentary script of about ${words} words (${min} minutes)${o.channel ? ` for my channel ${o.channel}` : ''}.
TOPIC: ${o.topic?.trim() || '(write the topic here)'}

FACTS
Search the web first. Use only facts you found in reliable sources (court papers, official reports, big news sites). If sources disagree, say so in the script. Never invent a quote, a date or a number. After the script, list your sources.

HOW TO WRITE
- One voice reads everything. No names before lines, no "Narrator:", no chapter titles.
- One sentence per line. Most sentences under 14 words. Words a 12 year old knows. Explain any hard word in the same breath.
- First 15 seconds: the strangest true thing, what was at stake, and a question that is only answered near the end.
- Every 45 to 60 seconds something new must happen: a twist, a wrong belief that breaks, a new danger. End each part with a reason to stay.
- No "in this video", no "let's dive in", no empty sentences. The end answers the first question and says why it matters.

PICTURES
Under almost every sentence write what is on screen, in square brackets, on its own line. Use these exactly:
[photo: 2 to 4 words]  a real thing or place that photo sites have, from THIS story: a country, a building, an object, a machine. Add a second choice after |. Example: [photo: jaipur palace india | luxury hotel india]
[clip: 2 to 4 words]  the same, moving. Example: [clip: typing laptop dark]
[label: PLACE OR DATE]  small words in the corner of the photo above it
[stamp: ONE OR TWO WORDS]  slammed over the photo above it
[over: ONE TO THREE WORDS]  huge words in the photo above it, behind the person or object
[burst: luxury house | sports car | small plane | motor boat]  2 to 5 fast photos when the sentence lists things, in the same order
[split: poor street india | luxury yacht]  two photos side by side when the sentence compares two things
[date: APRIL 2018]
[number: $190 MILLION | what it is]
[words: FIRST PART | LAST PART IN RED]  the strongest words of the sentence, 2 to 6 words
[password: LABEL | WRONG PASSWORD]
[boxes: 6 | 5 EMPTY | what they are]  wallets, vaults, accounts; up to 12
[people: 100 | 40 | label]  how many out of how many
[bars: title | name = value | name = value]
[chart: title | JAN = $900 | DEC = $19,783]
[timeline: title | 2013 = what happened | 2016 = what happened]
[map: Canada > India]
[message: title | words of a notice, email or post]
[document: title | a line | *the line to mark*]
[news: HEADLINE]
[quote: exact real words | who said it]
[list: title | item | item | item]
[versus: $190M = what people were owed | $0 = what was in the vault]
[flow: Customers > Company > Him]
[same]  keep the last picture
[music: dark]  only where the feeling changes, 5 to 8 times in the whole video: dark, tense, curious, sad, hopeful or silence

RULES FOR PICTURES
- About half photos and clips, half graphics. Never more than 2 graphics of the same kind in a row.
- The picture shows what the sentence is about, never a pun on one of its words. "Ran like a Ponzi scheme" is [flow: New customers > Him > Old customers], not running shoes.
- Never search for a real person's name. Show the place, the object or the paper instead.
- Do not use the same photo search twice. No vague searches such as clock, question mark, sunset, idea, globe.
- A long sentence may have two pictures. Then add the word where the second one starts: [photo: court building canada @court]
- Numbers on screen must be the numbers in the sentence.

${thumbPrompt(o.topic)}

Reply with the script, its pictures and the 4 thumbnails in one code block, then 5 titles under 60 characters, then the sources.`
}

// ---------- from directions to scenes
export interface DocScene { line: number; word?: string; card?: DocCard; image?: { search: string; alt: string[]; kind: 'photo' | 'clip' }; show: { type: 'label' | 'big' | 'stamp' | 'over'; text: string; word?: string }[]; cut: string; edit?: 'burst' | 'split'; sound: { word?: string; sound: string }[]; move: string }
const HIT: Record<string, string> = { date: 'hit', number: 'boom', password: 'click', boxes: 'hit', people: 'whoosh', bars: 'whoosh', chart: 'riser', timeline: 'whoosh', map: 'whoosh', message: 'ping', document: 'paper', news: 'shutter', quote: 'whoosh', list: 'click', versus: 'hit', flow: 'whoosh', words: 'hit' }
const MOVE = ['push_in', 'pan_right', 'pull_out', 'pan_left']
const MOOD: Record<string, string> = { dark: 'dread', dread: 'dread', horror: 'dread', scary: 'dread', tense: 'tension', tension: 'tension', suspense: 'tension', chase: 'tension', curious: 'think', mystery: 'think', think: 'think', calm: 'think', neutral: 'think', investigation: 'think', sad: 'warm', emotional: 'warm', grief: 'warm', warm: 'warm', hopeful: 'upbeat', rise: 'upbeat', rising: 'upbeat', success: 'upbeat', upbeat: 'upbeat', happy: 'upbeat', silence: 'silence', none: 'silence', quiet: 'silence' }
const key = (q: string) => [...new Set(q.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !/^(the|and|with|old|new|big|close|photo|real)$/.test(w)).map((w) => w.replace(/s$/, '')))].sort().join(' ')
const spoken = (t: string) => t.trim().split(/\s+/).filter(Boolean)
const wordAt = (w: string | undefined, t: string) => { if (!w) return; const n = w.toLowerCase().replace(/[^a-z0-9']/g, ''), hit = spoken(t).map((x) => x.toLowerCase().replace(/[^a-z0-9']/g, '')).findIndex((x) => x && n && x.startsWith(n)); return hit > 0 ? { word: n, at: hit } : undefined }
/** the strongest few words of a line, for a moment that has no picture */
export function strongWords(t: string): DocCard { const L = t.replace(/["“”]/g, '').split(/(?<=[.,!?;:])\s+/).map((x) => x.replace(/[.,!;:]+$/, '')).filter(Boolean), best = [...L].sort((a, b) => Math.abs(spoken(a).length - 4) - Math.abs(spoken(b).length - 4))[0] ?? t, w = spoken(best), q = w.length > 7 ? w.slice(-6) : w; return q.length < 3 ? { type: 'words', a: q.join(' ') } : { type: 'words', a: q.slice(0, Math.ceil(q.length / 2)).join(' '), b: q.slice(Math.ceil(q.length / 2)).join(' ') } }
/**
 * Every line's directions become scenes, and what would look bad is taken out: a search that says nothing, the same photo a third time,
 * three graphics of one kind in a row, a picture that stays too long. A line without a direction keeps the picture before it.
 */
export function docScenes(lines: { text: string }[], see: (string[] | undefined)[], own = false): { scenes: DocScene[]; music: { line: number; mood: string }[]; filled: number } {
  const out: DocScene[] = [], music: { line: number; mood: string }[] = [], used = new Map<string, number>(); let filled = 0, held = 0, shot = 0
  const last = () => out[out.length - 1], add = (s: Omit<DocScene, 'cut' | 'move' | 'show' | 'sound'> & Partial<DocScene>) => { const n = out.length, p = last(), q: DocScene = { show: [], sound: [], cut: !n || s.edit ? 'cut' : s.card ? (!p?.card && n % 3 === 0 ? 'zoom' : 'cut') : ['cut', 'whip', 'cut', 'zoom'][shot % 4], move: MOVE[shot % 4], ...s }; if (!s.card) shot++; if (s.card && HIT[s.card.type]) q.sound = [{ sound: HIT[s.card.type] }]; out.push(q); held = 0 }
  const tooMany = (t: string, asked = false) => !(own && asked) && out.length > 1 && out.slice(-2).every((q) => q.card?.type === t)
  lines.forEach((l, i) => {
    const OVER = new Set(['label', 'stamp', 'over']), over = (d: Direction) => +OVER.has(d.kind), D = (see[i] ?? []).flatMap(directionsIn).filter((d) => d.kind !== 'thumbnail').sort((a, b) => over(a) - over(b)), before = out.length; let at = -1, asked = false
    for (const d of D) {
      if (d.kind === 'music') { const m = MOOD[(d.parts[0] ?? '').toLowerCase().split(/[^a-z]+/).find((w) => MOOD[w]) ?? '']; if (m) music.push({ line: i, mood: m }); continue } if (d.kind === 'same') { asked = true; continue }
      const here = wordAt(d.word, l.text)
      if (d.kind === 'label' || d.kind === 'stamp' || d.kind === 'over') { const s = last(), text = cut(d.parts[0], d.kind === 'label' ? 36 : 22).toUpperCase(); if (!s || !text) continue; if (s.card) { if (d.kind !== 'label' && !tooMany('words', true)) { const w = here ?? wordAt(spoken(l.text)[Math.floor(spoken(l.text).length / 2)], l.text); if (w && (s.line !== i || w.at > at + 1)) { add({ line: i, word: w.word, card: { type: 'words', a: text } }); at = w.at } } continue } if (s.show.length < 2 && !(d.kind !== 'label' && s.show.some((q) => q.type !== 'label'))) { s.show.push({ type: d.kind, text, ...(here ? { word: here.word } : s.line !== i ? { word: spoken(l.text)[0].toLowerCase().replace(/[^a-z0-9']/g, '') } : {}) }); if (d.kind === 'stamp') s.sound.push({ sound: 'slam', ...(here ? { word: here.word } : {}) }) } continue }
      const first = out.length === before; if (!first && (!here || here.at <= at + 1)) { /* a second picture without a word starts in the middle of the line */ const W = spoken(l.text), mid = Math.max(at + 2, Math.round(W.length * (out.length - before) / (D.filter((x) => !OVER.has(x.kind) && !['music', 'same'].includes(x.kind)).length || 1))), w = W[mid] && wordAt(W[mid], l.text); if (!w || w.at <= at + 1 || W.length - w.at < 2) continue; d.word = w.word; at = w.at } else at = first ? 0 : here!.at
      const word = first ? (here && here.at > 2 && last() ? here.word : undefined) : (here?.word && here.at === at ? here.word : d.word); if (first && word) at = here!.at
      const fresh = (q: string) => { const k = key(q); if (!k || isVague(q) || (used.get(k) ?? 0) > 1) return false; used.set(k, (used.get(k) ?? 0) + 1); return true }
      if (d.kind === 'burst' || d.kind === 'split') {
        const Q = d.parts.map((x) => x.replace(/["']/g, '').slice(0, 60)).filter(fresh).slice(0, d.kind === 'split' ? 2 : 5), W = spoken(l.text), N = W.map((x) => x.toLowerCase().replace(/[^a-z0-9']/g, '').replace(/s$/, '')); if (Q.length < 2) { if (Q[0]) add({ line: i, word, image: { search: Q[0], alt: [], kind: 'photo' } }); continue }
        // each photo starts on its own word when the line says it, otherwise they share what is left of the line
        let p = at; Q.forEach((q, k) => { const own = q.toLowerCase().split(/\s+/).map((w) => w.replace(/s$/, '')).filter((w) => w.length > 2), hit = N.findIndex((x, j) => j > p && own.some((w) => x === w || (w.length > 4 && x.startsWith(w.slice(0, 5))))), even = Math.round(at + ((W.length - at) * k) / Q.length); let j = k === 0 ? at : hit > 0 ? hit : Math.max(p + 1, even); if (k && (j <= p || j >= W.length)) return; let w = word; if (k) { for (; j < W.length; j++) { const f = wordAt(W[j], l.text); if (f && f.at > p) { w = f.word; j = f.at; break } } if (j >= W.length) return } add({ line: i, word: w, image: { search: q, alt: own.length > 1 ? [own[own.length - 1]] : [], kind: 'photo' }, ...(k || d.kind === 'burst' ? { edit: d.kind as 'burst' | 'split' } : {}) }); if (k || d.kind === 'burst') last().sound = [{ sound: d.kind === 'burst' ? 'shutter' : 'whoosh' }]; p = j }); at = p; continue
      }
      if (d.kind === 'photo' || d.kind === 'clip') { const Q = d.parts.map((x) => x.replace(/["']/g, '').slice(0, 60)).filter((x) => x && !isVague(x)), k = Q[0] && key(Q[0]); if (!k) continue; if ((used.get(k) ?? 0) > 1) continue; used.set(k, (used.get(k) ?? 0) + 1); if (last()?.image && key(last()!.image!.search) === k) continue; add({ line: i, word, image: { search: Q[0], alt: Q.slice(1, 3), kind: d.kind } }); continue }
      const card = cardOf(d); if (!card || tooMany(card.type, true)) continue; add({ line: i, word, card })
    }
    const secs = spoken(l.text).length / 2.75 + 0.15
    if (out.length === before) { if (!out.length || (held + secs > (asked ? 11 : 7.5))) { const rc = ruleCard(l.text); filled++; if (rc && !tooMany(rc.card.type)) add({ line: i, card: rc.card }); else if (!tooMany('words') || held + secs > 10) add({ line: i, card: strongWords(l.text) }); else { held += secs; return } held = secs } else held += secs } else held = secs * (1 - Math.max(0, at) / Math.max(1, spoken(l.text).length))
  })
  return { scenes: out, music, filled }
}
/** The words of a moment decide the music when nobody chose it. One mood stays for at least half a minute. */
export function docMusic(lines: { text: string }[], asked: { line: number; mood: string }[] = []): { line: number; mood: string }[] {
  if (asked.length > 2) { const m = asked.filter((x, i, a) => !i || x.mood !== a[i - 1].mood); if (m[0].line > 0) m.unshift({ line: 0, mood: 'tension' }); return m }
  const n = lines.length, out = [{ line: 0, mood: 'tension' }]; let from = 0, secs = 0
  const mood = (t: string, f: number) => { const c = (re: RegExp) => (t.match(re) ?? []).length, sad = c(/\b(dead|died|death|funeral|grave|coffin|buried|widow|cried|savings|lost everything|suicide|hospital|goodbye)\b/gi), tense = c(/\b(secret|police|court|arrest\w*|fraud|fake|stole\w*|missing|empty|nobody|investigat\w*|hack\w*|lied|lies|truth|gone|moved|vanish\w*|warning|froze\w*|scam)\b/gi), rise = c(/\b(biggest|grew|growing|boom\w*|million users|success|famous|rich|exploded|record|launched)\b/gi); return f > 0.93 ? 'warm' : sad > tense && sad > rise ? 'warm' : tense >= 2 && tense >= rise ? 'tension' : rise > 1 ? 'upbeat' : 'think' }
  for (let i = 0; i < n; i++) { secs += spoken(lines[i].text).length / 2.75; if (secs < 38 && i < n - 1) continue; const m = mood(lines.slice(from, i + 1).map((l) => l.text).join(' '), i / n); if (from && m !== out[out.length - 1].mood) out.push({ line: from, mood: m }); from = i + 1; secs = 0 }
  return out
}
export const DOC_DIRECTOR = `You are the picture director of a serious YouTube documentary channel. For each spoken line you say what is on screen: real photos and clips of this story's places and things, and graphics for what a photo cannot show. Reply with ONE JSON object only.
Write each picture as one string, exactly like these:
[photo: jaipur palace india | luxury hotel india]  (2 to 4 plain words that photo sites have, then a second choice)
[clip: typing laptop dark]
[label: JAIPUR, INDIA]  small words over the photo of the same line
[stamp: EMPTY]  slammed over the photo of the same line
[over: ONE MAN]  huge words in the photo of the same line, behind the person or object
[burst: luxury house | sports car | small plane | motor boat]  2 to 5 fast photos when the line lists things, in the same order
[split: poor street india | luxury yacht]  two photos side by side when the line compares two things
[date: APRIL 2018]
[number: $190 MILLION | owed to customers]
[words: HE WAS THE ONLY ONE | WITH THE PASSWORD]
[password: COLD WALLET | WRONG PASSWORD]
[boxes: 6 | 5 EMPTY | the six old wallets]
[people: 100 | 40 | label]
[bars: title | name = value | name = value]
[chart: title | JAN = $900 | DEC = $19,783]
[timeline: title | 2013 = what happened | 2016 = what happened]
[map: Canada > India]
[message: title | words of the notice]
[document: LAST WILL | a line | *the line to mark*]
[news: HEADLINE]
[quote: exact words from the line | who said it]
[list: title | item | item]
[versus: $190M = owed | $0 = in the vault]
[flow: Customers > Company > Him]
[same]  keep the last picture (good for a very short line)
Rules:
- About half photos and clips, half graphics. Choose the graphic whenever the line has a date, an amount, a count, a password, a message, a paper, a route or a comparison.
- Show what the line MEANS in this story, never a pun on a word. "Ran like a Ponzi scheme" is [flow: New customers > Him > Old customers], never running shoes. "Bitcoin was scary to buy" is [photo: bitcoin coin laptop], never something scary.
- Every photo must clearly belong to this story and its country and time. Never a sunset, clock, calendar, question mark, globe, plant or painting to fill a gap. If no real thing fits, use [words: ...].
- Never search for a named person. Show his place, his object or a paper instead.
- Never the same photo search twice, and never more than 2 graphics of one kind in a row.
- Numbers and names on screen must come from the line.`
