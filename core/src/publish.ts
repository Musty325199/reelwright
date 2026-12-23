/**
 * The publish package, built from the FINAL timeline of a rendered video. Pure and rule-based: no model is called here, so nothing in it can be
 * invented. Every title is one the script step already checked (confirmed facts or court outcomes only, never an allegation) and is checked again here.
 * Chapter times come from the real scene timings. Anything that cannot be made honestly is left out and said in `notes`.
 *
 * Not claimed: that any title, tag or thumbnail will get views. The tags and hashtags are rule-based from the topic and the facts, not from search data.
 */
import type { FactsTable, Fact } from './research'
import type { ScriptSentence } from './scriptcheck'
import { titleBlock, thumbnailProblems } from './script'
import { strongestMoments, verified } from './hook'

export interface PkgOption { text: string; factIds: string[]; ok?: boolean; promise?: string }
export interface PackageInput {
  topic: string; channel?: string; format: 'long' | 'short'
  titles: PkgOption[]; outline?: { promise: string; chapters: { title: string; factIds: string[]; rehook?: string }[]; payoff?: string }
  sentences: ScriptSentence[]; table: FactsTable
  /** seconds at which each sentence starts in the final video, from the scene timings; and the video length */
  sentenceStarts: number[]; durationSeconds: number
  /** one entry per scene of the final video: is the picture real imagery (stock or the user's upload), not a drawn card */
  scenes: { sentence: number; start: number; end: number; real: boolean }[]
  credits?: string; nicheTags?: string[]
}
export interface PublishPackage {
  titles: { text: string; factIds: string[]; basis: 'checked title' | 'topic only' }[]
  description: string; tags: string[]; tagsLine: string; hashtags: string[]; pinnedComment: string
  chapters: { seconds: number; time: string; title: string; fromOutline: boolean }[]
  thumbnail: { text: string; textBasis: string; sentence: number; seconds: number; reason: string } | null
  notes: string[]
}

export const stamp = (sec: number) => { const s = Math.max(0, Math.floor(sec)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}` }
const beatKind = (b?: string) => (b ?? '').split(':')[0]
const words = (t: string) => t.trim().split(/\s+/).filter(Boolean)
/** The subject of the topic: what comes before a colon or a dash, at most 4 words. */
export const topicHead = (topic: string) => {
  let part = topic.split(/\s*[:\u2013\u2014]\s*|\s+-\s+/)[0]; for (let k = 0; k < 3; k++) part = part.replace(/^\s*(why|how|what|when|inside|behind|the (?:rise and fall|story|collapse|downfall) of|rise and fall of|the|a|an)\s+/i, '')
  const w = words(part); if (w.length <= 3 && w.length) return w.join(' ')
  const caps: string[] = []; for (const x of w) { if (/^\p{Lu}/u.test(x)) caps.push(x); else if (caps.length) break } // the first run of capitalised words is the name
  return (caps.length ? caps : w.slice(0, 2)).slice(0, 3).join(' ')
}
const firstSentence = (t: string) => (/^.*?[.!?](?=\s|$)/.exec(t.trim())?.[0] ?? t.trim())
const clip = (t: string, n: number) => (t.length <= n ? t : t.slice(0, n - 1).replace(/\s+\S*$/, '') + '\u2026')
const host = (u: string) => { try { return new URL(u).host.replace(/^www\./, '') } catch { return u } }

/** Only what the checks and the package need from the facts table (keeps a stored copy small). */
export function compactTable(t: FactsTable): FactsTable {
  return { ...t, facts: t.facts.map((f) => ({ id: f.id, claim: f.claim, anchors: f.anchors, quote: f.quote.slice(0, 240), sourceId: f.sourceId, url: f.url, reportedBy: f.reportedBy, status: f.status, support: [], issues: [], tier: f.tier, docKind: f.docKind, allegation: f.allegation, docAllegation: f.docAllegation, metadata: f.metadata, document: f.document, speakAs: f.speakAs, dispute: f.dispute } as Fact)), disputes: t.disputes ?? [], people: t.people ?? [] } as FactsTable
}

export function buildPackage(i: PackageInput): PublishPackage {
  const notes: string[] = []; const t = i.table; const byId = new Map(t.facts.map((f) => [f.id, f]))
  // 1. titles: only options the script step passed, re-checked against the title rules here. At most 3; short of 3, a plain topic-only title fills in, labelled.
  const good = i.titles.filter((o) => o.ok !== false && o.text.length <= 100 && o.factIds.length && o.factIds.every((id) => { const f = byId.get(id); return !!f && titleBlock(f) === null }) && thumbnailProblems(o.text, o.factIds, t).length === 0)
  const titles: PublishPackage['titles'] = good.slice(0, 3).map((o) => ({ text: o.text, factIds: o.factIds, basis: 'checked title' as const }))
  const head = topicHead(i.topic)
  for (const f of [`${head}: what the record shows`, `${head}: the story from the sources`]) if (titles.length < 3 && head && !titles.some((x) => x.text === f)) titles.push({ text: f, factIds: [], basis: 'topic only' })
  if (good.length < 3) notes.push(`${good.length} of the script's title options passed the title rules (confirmed facts or court outcomes only). The rest are plain titles built from the topic name alone, so they say nothing a source has not said.`)

  // 2. chapters from the real timeline
  const first = (pred: (s: ScriptSentence) => boolean) => i.sentences.findIndex(pred)
  const raw: { sentence: number; title: string; fromOutline: boolean }[] = [{ sentence: 0, title: 'Intro', fromOutline: false }]
  const chapterIds = [...new Set(i.sentences.map((s) => /^ch:(\d+)/.exec(s.beat ?? '')?.[1]).filter((x): x is string => !!x))]
  chapterIds.forEach((n, k) => {
    const at = first((s) => (s.beat ?? '').startsWith(`ch:${n}`)); const o = i.outline?.chapters[+n - 1]
    const ok = !!o && o.title.length <= 60 && thumbnailProblems(o.title, o.factIds, t).length === 0
    raw.push({ sentence: at, title: ok ? o!.title : `Part ${k + 1}`, fromOutline: ok })
  })
  const pay = first((s) => beatKind(s.beat) === 'payoff'); if (pay > 0) raw.push({ sentence: pay, title: 'Wrap-up', fromOutline: false })
  const chapters: PublishPackage['chapters'] = []
  for (const c of raw.filter((c) => c.sentence >= 0 && c.sentence < i.sentenceStarts.length).sort((a, b) => a.sentence - b.sentence)) {
    const sec = c.sentence === 0 ? 0 : i.sentenceStarts[c.sentence]; const prev = chapters.at(-1)
    if (prev && sec - prev.seconds < 10) continue // YouTube needs every chapter to run at least 10 seconds
    if (!prev || c.sentence > 0) chapters.push({ seconds: sec, time: stamp(sec), title: c.title, fromOutline: c.fromOutline })
  }
  if (i.durationSeconds - (chapters.at(-1)?.seconds ?? 0) < 10 && chapters.length > 1) chapters.pop()
  const useChapters = i.format === 'long' && chapters.length >= 3
  if (!useChapters) notes.push(i.format === 'short' ? 'A Short has no chapters.' : `Only ${chapters.length} chapter(s) of at least 10 seconds were found; YouTube needs 3, so none are listed.`)
  if (useChapters && chapters.some((c) => !c.fromOutline && /^Part /.test(c.title))) notes.push('A chapter named "Part N" is one whose planned title mentioned a number, name or claim the title rules could not confirm; rename it in YouTube Studio if you like.')

  // 3. description: the first two lines carry the verified opening and the promise
  const hook = i.sentences.find((s) => beatKind(s.beat) === 'hook') ?? i.sentences[0]; const promise = i.sentences.find((s) => beatKind(s.beat) === 'promise')?.text ?? i.outline?.promise ?? ''
  const used = [...new Set(i.sentences.flatMap((s) => s.factIds))].map((id) => byId.get(id)).filter((f): f is Fact => !!f)
  const sources = [...new Map(used.map((f) => [host(f.url), f.url])).entries()].slice(0, 15)
  const credits = (i.credits ?? '').trim()
  const tagWords = [...new Set([head, ...i.nicheTags ?? [], ...(titles[0] ? properNouns(titles[0].text) : []), ...properNouns(i.topic)])].filter(Boolean)
  const hashtags = [...new Set([head, ...(i.nicheTags ?? []).slice(0, 2)].map((x) => '#' + x.replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('')).filter((h) => h.length > 2))].slice(0, 3)
  const lines = [clip(firstSentence(hook?.text ?? ''), 140), clip(firstSentence(promise), 140), '']
  if (useChapters) lines.push('Chapters', ...chapters.map((c) => `${c.time} ${c.title}`), '')
  if (sources.length) lines.push('Sources', ...sources.map(([h, u]) => `${h}: ${u}`), '')
  if (credits) lines.push('Picture credits', credits, '')
  lines.push('Every figure and date in this video comes from the sources above and is worded the way the source states it.', '', hashtags.join(' '))
  const description = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()

  // 4. tags and the pinned comment
  const tags: string[] = []; let len = 0; for (const w of tagWords.concat(tagWords.length ? [`${head} explained`] : [])) { const x = w.trim(); if (!x || tags.some((y) => y.toLowerCase() === x.toLowerCase())) continue; if (len + x.length + 1 > 450) break; tags.push(x); len += x.length + 1 }
  const pinnedComment = `Every figure and date in this video is from the sources listed in the description. If you see something that looks wrong, reply with a link and I will check it against the source.\n\nWhich part of this story would you like covered in more detail?`

  // 5. thumbnail: the strongest REAL frame, with wording that follows the title rules
  const rank = new Map(strongestMoments(t, 1000).map((m) => [m.factId, m.score]))
  let best: { sentence: number; score: number; start: number; end: number } | null = null
  for (const sc of i.scenes) {
    if (!sc.real) continue; const s = i.sentences[sc.sentence]; const score = Math.max(0, ...(s?.factIds ?? []).filter((id) => { const f = byId.get(id); return !!f && verified(f) }).map((id) => rank.get(id) ?? 0)) + (beatKind(s?.beat) === 'hook' ? 5 : 0)
    if (score > 0 && (!best || score > best.score)) best = { sentence: sc.sentence, score, start: sc.start, end: sc.end }
  }
  let thumbnail: PublishPackage['thumbnail'] = null
  if (!best) notes.push('No scene with real imagery rests on a verified fact, so no thumbnail frame was picked. Choose a frame yourself, or upload your own picture and re-run.')
  else {
    const short = good.map((o) => ({ ...o, w: words(o.text).length })).filter((o) => o.w <= 6 && o.text.length <= 40).sort((a, b) => a.w - b.w)[0]
    const text = short?.text ?? head
    thumbnail = { text: text.toUpperCase(), textBasis: short ? 'a checked title (confirmed facts or a court outcome only)' : 'the topic name only; no checked title was short enough for a thumbnail', sentence: best.sentence, seconds: +((best.start + best.end) / 2).toFixed(2), reason: `the scene for sentence ${best.sentence + 1} shows real imagery and rests on the verified moment that ranked highest there` }
  }
  return { titles, description, tags, tagsLine: tags.join(', '), hashtags, pinnedComment, chapters: useChapters ? chapters : [], thumbnail, notes }
}

function properNouns(t: string): string[] {
  const out: string[] = []; const re = /\b([A-Z][\p{L}'.-]+(?:\s+[A-Z][\p{L}'.-]+){0,2})\b/gu; let m: RegExpExecArray | null
  const stop = new Set(['The', 'In', 'A', 'An', 'It', 'This', 'That', 'Why', 'How', 'What', 'When', 'Sources', 'Reported', 'According'])
  while ((m = re.exec(t))) { const x = m[1].replace(/\.$/, '').split(/\s+/).filter((w, k, a) => !(k === 0 && stop.has(w) && a.length > 1)).join(' '); if (!stop.has(x) && x.length > 2) out.push(x) }
  return out
}
