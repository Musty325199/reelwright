/**
 * People in a facts table: one entry per real person who is a SUBJECT of the story, with a legal status taken only from sentences in the fetched pages.
 * Pure and offline. Rules (each has a labelled fixture in tests/people.test.ts):
 *  P1 name variants of one person merge (Theodore / Ted / Theodore J. Farnsworth; Mitchell / J. Mitchell / Mitch Lowe). Same surname AND a compatible given name; never on surname alone.
 *  P2 only subjects: authors and bylines, quoted analysts, regulators' staff, court officers and organisations are left out (and listed, with the reason).
 *  P3 the status comes from the SENTENCE about that person, never from a model's say-so. A sentence about someone else is never attached.
 *  P4 strongest source wins: an acquittal or a criminal plea / conviction / sentence on a primary page (DOJ, court) beats civil, "charged" and older pages; a major outlet's report ranks below a primary page.
 *  P5 mixed status keeps its exact wording ("pleaded guilty; no sentence stated on the pages read").

 *  P2b a subject is named in at least two sources, or in a fact, or in the title of a primary case page: a name seen once in one page (a headline link in its navigation) is left out.
 *  P6 every status shows its source, its tier and its date (the date in the sentence, else the year in the URL, else "date not stated").
 */
import type { Fact, LegalStatus, Person, Source } from './research'
import type { Tier } from './sources'
import { norm } from './text'

export interface PersonMention { name: string; role: string; quote: string; src: Source }
export interface Evidence { kind: 'sentenced' | 'pleaded' | 'convicted' | 'acquitted' | 'charged' | 'civil'; text: string; sourceId: string; url: string; tier: Tier; date?: string; sentence: string }
export interface PeopleResult { people: Person[]; excluded: { name: string; reason: string }[] }

const NICK: string[][] = [['theodore', 'ted', 'theo'], ['mitchell', 'mitch'], ['robert', 'rob', 'bob', 'bobby'], ['william', 'bill', 'will', 'billy'], ['richard', 'rick', 'dick', 'rich'], ['james', 'jim', 'jimmy'], ['michael', 'mike'], ['stacy', 'stacey'], ['jonathan', 'jon', 'john'], ['christopher', 'chris'], ['alexander', 'alex'], ['elizabeth', 'liz', 'beth'], ['katherine', 'kate', 'katie', 'kathy'], ['joseph', 'joe']]
const SUFFIX = /^(jr|sr|ii|iii|iv|phd|esq)$/
const TITLES = /^(mr|mrs|ms|dr|prof|defendant|respondent|ceo|chairman|former|ex)$/

export interface ParsedName { given: string[]; initials: string[]; last: string }
export function parseName(name: string): ParsedName | null {
  const t = name.replace(/[“”"’']/g, '').replace(/[^\p{L}.\s-]/gu, ' ').split(/\s+/).map((x) => x.replace(/\.$/, '')).filter(Boolean).filter((x) => !SUFFIX.test(x.toLowerCase()) && !TITLES.test(x.toLowerCase()))
  if (t.length < 2) return null
  const last = t[t.length - 1].toLowerCase(); const rest = t.slice(0, -1)
  return { given: rest.filter((x) => x.length > 1).map((x) => x.toLowerCase()), initials: rest.map((x) => x[0].toLowerCase()), last }
}
const nickSame = (a: string, b: string) => a === b || NICK.some((g) => g.includes(a) && g.includes(b)) || (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a)))
/** P1: same surname and at least one given name that matches (equal, nickname, or a bare initial of the other's given name). */
export function sameName(x: string, y: string): boolean {
  const a = parseName(x), b = parseName(y); if (!a || !b || a.last !== b.last) return false
  if (a.given.some((g) => b.given.some((h) => nickSame(g, h)))) return true
  if (!a.given.length && a.initials.some((i) => b.given.some((h) => h[0] === i))) return true
  if (!b.given.length && b.initials.some((i) => a.given.some((h) => h[0] === i))) return true
  return false
}

const ORG = /\b(inc|llc|corp|corporation|ltd|labs?|brands?|holdings?|group|capital|fund|company|bank|entertainment|analytics|commission|department|court|bureau|agency|ventures?)\b/i
const NOT_SUBJECT_ROLE = /\b(author|reporter|journalist|editor|correspondent|columnist|writer|analyst|commentator|critic|photographer|managing director|professor|consultant|expert|economist|strategist)\b/i
const REGULATOR_ROLE = /\b(commissioner|attorney general|judge|justice|magistrate|trustee|prosecutor|assistant u\.?s\.? attorney|special agent|spokesperson|director of the bureau)\b/i
const REGULATOR_CHAIR = /\bchair(?:man|woman|person)?\b/i, REGULATOR_BODY = /\b(commissioners?|commission|ftc|sec\b|federal|court|department|agency|committee)\b/i
export function notSubject(m: { name: string; role: string; quote: string }): string | undefined {
  if (!parseName(m.name)) return 'not a full personal name'
  if (/^\s*(by|written by)\s/i.test(m.quote) || /@\w/.test(m.quote)) return 'a byline'
  if (NOT_SUBJECT_ROLE.test(m.role)) return `${m.role}: an author or commentator, not a subject`
  if (ORG.test(m.name) || /^\s*(company|organisation|organization|firm|platform)\s*$/i.test(m.role)) return 'an organisation, not a person'
  if (REGULATOR_ROLE.test(m.role) || (REGULATOR_CHAIR.test(m.role) && !/\b(ex|former)\b|ex-/i.test(m.role) && REGULATOR_BODY.test(`${m.role} ${m.quote}`))) return `${m.role}: regulator or court staff, not a subject`
  return undefined
}

const MONTH = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)'
const DATE_RE = new RegExp(`\\b${MONTH}\\.? \\d{1,2}, \\d{4}\\b|\\b${MONTH}\\.? \\d{4}\\b`)
export const dateOf = (sentence: string, url: string): string | undefined => DATE_RE.exec(sentence)?.[0] ?? (/\/((?:19|20)\d{2})\/(?:\d{2}\/)?/.exec(url)?.[1] ? `${/\/((?:19|20)\d{2})\//.exec(url)![1]} (from the page address)` : undefined)

const KINDS: [Evidence['kind'], RegExp][] = [
  ['acquitted', /\b(acquitted|found not guilty|cleared of all|conviction (?:was )?(?:vacated|overturned))\b/i],
  ['sentenced', /\bsentenced (?:to|him|her)\b|\bwas sentenced\b/i],
  ['pleaded', /\b(?:pleaded|pled) guilty\b/i],
  ['convicted', /\b(?:convicted|found guilty)\b/i],
  ['charged', /\b(?:was|were|been|is|are|being) (?:charged|indicted|arrested)\b|\bindicted\b|\barrested\b|\bcharged with\b|\bcriminal complaint\b/i],
  ['civil', /\b(?:consent judgment|consented to the entry|permanently enjoin\w*|officer and director bar|civil (?:penalty|complaint|action)|settle(?:ment|d)? with the (?:FTC|SEC))\b/i],
]
const rankKind: Record<Evidence['kind'], number> = { acquitted: 6, sentenced: 5, pleaded: 5, convicted: 5, charged: 2, civil: 1 }
const rankTier = (t: Tier) => ({ primary: 3, major: 2, reference: 1 } as Record<string, number>)[t] ?? 0

/** sentences of a page: split on . ! ? followed by a space and a capital, keeping the page's own wording */
export const sentencesOf = (text: string) => text.replace(/\s+/g, ' ').split(/(?<=[a-z0-9”")][.!?])\s+(?=[A-Z“"(])/).map((s) => s.trim()).filter((s) => s.length > 25 && s.length < 700)

/** the words between two surnames are only a list of names ("Farnsworth, J. Mitchell Lowe, and Khalid Itum"): joiners, initials and at most a few given names, no verb */
const VERBS = /^(pled|pleaded|denied|faces|face|was|were|is|are|has|have|had|said|says|convicted|charged|sentenced|guilty|not|while|but|who|which|that|after|before)$/
const joinedNames = (gap: string) => { const t = gap.split(/[\s,&:]+/).filter(Boolean).filter((w) => w !== 'and'); return t.length <= 6 && !t.some((w) => VERBS.test(w)) }
/** P3: the status in `sentence` is about `surname` only when no other known person sits between the name and the status words, unless they are joined ("Farnsworth and Lowe were convicted"). */
export function aboutPerson(sentence: string, surname: string, others: string[], statusIndex: number): boolean {
  const s = sentence.toLowerCase(); const at = [...s.matchAll(new RegExp(`\\b${surname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g'))].map((m) => m.index!)
  if (!at.length) return false
  // "a consent judgment against Farnsworth": the status words point at the person named after "against", not at the names listed before them
  const tail = s.slice(statusIndex, statusIndex + 110); const ag = /\bagainst\s+(.{0,60})/.exec(tail)
  if (ag && !new RegExp(`\\b${surname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(ag[1]) && others.some((o) => ag[1].toLowerCase().includes(o))) return false
  return at.some((p) => {
    if (p > statusIndex) return false // the person is named AFTER the status words: that clause is about someone else
    const between = s.slice(p, statusIndex)
    for (const o of others) { const q = between.indexOf(o); if (q > 0) { const gap = between.slice(surname.length, q); if (!joinedNames(gap)) return false } }
    return true
  })
}

const tierOf = (s: Source): Tier => s.tier
const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function resolvePeople(mentions: PersonMention[], sources: Source[], facts: Fact[] = []): PeopleResult {
  const excluded: { name: string; reason: string }[] = []; const group: { names: string[]; roles: { role: string; tier: Tier }[]; src: Source[]; quotes: string[] }[] = []
  const add = (name: string, role: string, src: Source, quote = '') => { const g = group.find((x) => x.names.some((n) => sameName(n, name))); if (g) { if (!g.names.includes(name)) g.names.push(name); g.roles.push({ role, tier: tierOf(src) }); g.src.push(src); g.quotes.push(quote) } else group.push({ names: [name], roles: [{ role, tier: tierOf(src) }], src: [src], quotes: [quote] }) }
  const seenEx = new Set<string>()
  for (const m of mentions) {
    const why = notSubject(m); if (why) { if (!seenEx.has(m.name)) { seenEx.add(m.name); excluded.push({ name: m.name, reason: why }) } continue }
    add(m.name, m.role, m.src, m.quote)
  }
  // case pages name their defendants in the title ("SEC.gov | A, B, and C"): those are subjects even when no model listed them
  for (const s of sources) if (s.tier === 'primary' && s.title) {
    const t = s.title.replace(/^[^|]*\|\s*/, '').replace(/\s*\|.*$/, ''); const parts = t.split(/,\s*(?:and\s+)?|\s+and\s+/).map((x) => x.trim()).filter(Boolean)
    if (parts.length >= 2 && parts.every((p) => /^[A-Z][\p{L}.'-]*(?:\s+[A-Z][\p{L}.'-]*){1,3}$/u.test(p) && !ORG.test(p))) for (const p of parts) add(p, 'named in the title of a primary-source case page', s, s.title)
  }
  const people: Person[] = []
  const mentionsIn = (last: string) => sources.filter((x) => !x.loose && x.kind === 'page' && new RegExp(`\\b${esc(last)}\\b`, 'i').test(x.text)).length
  for (let gi = group.length - 1; gi >= 0; gi--) { const g = group[gi]; const last = parseName(g.names[0])!.last; const titled = g.roles.some((r) => /named in the title/.test(r.role)); const inFact = facts.some((f) => new RegExp(`\\b${esc(last)}\\b`, 'i').test(f.claim)); if (!titled && !inFact && mentionsIn(last) < 2) { excluded.push({ name: g.names[0], reason: 'incidental mention: one page, no fact about them' }); group.splice(gi, 1) } }
  const allLast = group.map((g) => parseName(g.names[0])!.last)
  for (const [gi, g] of group.entries()) {
    const last = parseName(g.names[0])!.last; const others = allLast.filter((_, i) => i !== gi)
    const ev: Evidence[] = []
    const consider = (sentence: string, src: Source) => {
      for (const [kind, re] of KINDS) { const m = re.exec(sentence); if (!m) continue; if (!aboutPerson(sentence, last, others, m.index)) continue
        if (/\bnot guilty\b/i.test(sentence) && (kind === 'pleaded' || kind === 'convicted')) continue
        ev.push({ kind, text: m[0], sourceId: src.id, url: src.url, tier: tierOf(src), date: dateOf(sentence, src.url), sentence }); break }
    }
    for (const s of sources) if (!s.loose && s.kind === 'page') for (const sn of sentencesOf(s.text)) if (new RegExp(`\\b${esc(last)}\\b`, 'i').test(sn)) consider(sn, s)
    for (const f of facts) if (new RegExp(`\\b${esc(last)}\\b`, 'i').test(f.quote)) { const src = sources.find((s) => s.id === f.sourceId); if (src) consider(f.quote, src) }
    // P4 strongest first; P3 only evidence whose sentence names the person
    const dedupe = new Map<string, Evidence>(); for (const e of ev) dedupe.set(`${e.kind}|${e.sourceId}|${e.sentence}`, e)
    const all = [...dedupe.values()].sort((a, b) => rankKind[b.kind] - rankKind[a.kind] || rankTier(b.tier) - rankTier(a.tier))
    const criminal = all.filter((e) => ['sentenced', 'pleaded', 'convicted'].includes(e.kind)); const primaryCrim = criminal.filter((e) => e.tier === 'primary')
    const acquitted = all.find((e) => e.kind === 'acquitted' && e.tier === 'primary')
    let legalStatus: LegalStatus = 'unknown'; let statusText = 'no status stated on the pages read'; let win: Evidence | undefined; let shown: Evidence[] = []
    const dated = (e: Evidence) => `${e.date ?? 'date not stated'}`
    if (acquitted) { legalStatus = 'acquitted'; win = acquitted; statusText = `acquitted (${dated(acquitted)})`; shown = [acquitted] }
    else if (criminal.some((e) => e.tier !== 'low')) {
      const pool = primaryCrim.length ? primaryCrim : criminal.filter((e) => e.tier !== 'low'); const kinds = new Set(pool.map((e) => e.kind))
      const pick = (k: string) => pool.filter((e) => e.kind === k).sort((a, b) => Number(!!b.date && !b.date.includes('page address')) - Number(!!a.date && !a.date.includes('page address')))[0]
      const plea = pick('pleaded'); const sent = pick('sentenced'); const conv = pick('convicted')
      legalStatus = 'convicted'; win = sent ?? plea ?? conv!
      statusText = kinds.has('sentenced') ? `sentenced (${dated(sent!)})` : kinds.has('pleaded') ? `pleaded guilty (${dated(plea!)}); no sentence stated on the pages read` : `convicted (${dated(conv!)}); no sentence stated on the pages read`
      if (!primaryCrim.length) statusText += ' [not on a primary (court, DOJ) page: confirm there before stating as fact]'
      shown = pool
    } else if (all.some((e) => e.kind === 'charged')) { legalStatus = 'charged'; win = all.find((e) => e.kind === 'charged'); statusText = `charged (${dated(win!)}); no plea or verdict stated on the pages read`; shown = all.filter((e) => e.kind === 'charged') }
    else if (all.some((e) => e.kind === 'civil')) { legalStatus = 'unconvicted'; win = all.find((e) => e.kind === 'civil'); statusText = `civil matter only (${win!.text}; ${dated(win!)}); no criminal status stated on the pages read`; shown = all.filter((e) => e.kind === 'civil') }
    // the civil and older lines are kept for the reviewer, below the winning status
    const history = [...shown, ...all.filter((e) => !shown.includes(e))].map((e) => ({ kind: e.kind, sourceId: e.sourceId, url: e.url, tier: e.tier, date: e.date, sentence: e.sentence }))
    const name = [...g.names].sort((a, b) => (parseName(b)?.given.length ?? 0) - (parseName(a)?.given.length ?? 0) || b.length - a.length)[0]
    const best = [...g.roles].sort((a, b) => rankTier(b.tier) - rankTier(a.tier))[0]
    const lastRe = new RegExp(`\\b${esc(last)}\\b`, 'i'); const first = win ? win.sentence : ([...g.quotes].filter((q) => q && lastRe.test(q)).sort((x, y) => y.length - x.length)[0] ?? g.src[0].title ?? g.names[0])
    people.push({ name, aliases: g.names.filter((n) => n !== name), role: best.role, legalStatus, statusText, quote: first, sourceId: win?.sourceId ?? g.src[0].id, sourceUrl: win?.url ?? g.src[0].url, statusDate: win?.date, history })
  }
  const order = { convicted: 0, acquitted: 1, charged: 2, unconvicted: 3, unknown: 4 } as Record<string, number>
  people.sort((a, b) => order[a.legalStatus] - order[b.legalStatus])
  return { people, excluded }
}
export { norm as _norm }
