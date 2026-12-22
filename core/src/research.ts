import { AllProvidersExhausted, NoProviderConfigured, type Router } from './router'
import { buildManualRequest, type ManualRequest } from './manual'
import { parseModelJson, SCHEMAS, type SchemaName } from './schemas'
import { supports, includesLiteral, norm, numbersIn, overlap, registrableDomain, shingles } from './text'
import { parseAnchor, scanValues, sameValue, type Value } from './values'
import { classifySource, primaryQueries, MIN_USEFUL_CHARS, TIER_RANK, type Tier } from './sources'
import type { FetchOut, LlmIn, SearchHit } from './types'

export type FactStatus = 'confirmed' | 'single_source' | 'disputed' | 'low_quality' | 'unverified'
export interface Source { id: string; url: string; title?: string; text: string; kind: 'page' | 'snippet'; domain: string; group: string; fixture?: boolean; thin?: boolean; tier: Tier; tierReason: string
  /** counts as an independent origin: a fetched page that is long enough and not low quality */ counts: boolean }
export interface Support { sourceId: string; url: string; domain: string; group: string; tier: Tier; counts: boolean }
export interface Fact {
  id: string; claim: string; topic?: string; anchors: string[]; quote: string
  sourceId: string; url: string; reportedBy: string; status: FactStatus
  support: Support[]; issues: string[]; fixture?: boolean
  /** best tier among the sources that count; own source's tier when none counts */ tier: Tier
  /** set when another source gives a different value for the same entity and metric */ dispute?: string
}
export type LegalStatus = 'convicted' | 'acquitted' | 'charged' | 'unconvicted' | 'unknown'
export interface Person { name: string; role: string; legalStatus: LegalStatus; quote: string; sourceId: string }
export interface Rejected { claim: string; sourceId: string; reason: string }
export interface Risk { kind: 'disputed' | 'low_quality' | 'missing_source' | 'unverified' | 'single_source' | 'syndicated' | 'thin_page' | 'rejected_claims' | 'fixture'; message: string; refs?: string[] }
export interface FactsTable { topic: string; fixture: boolean; sources: Source[]; facts: Fact[]; people: Person[]; rejected: Rejected[]; fetchFailures: { url: string; reason: string }[]; disputes: Dispute[]; risks: Risk[] }
export interface DisputeSide { display: string; anchors: string[]; url: string; quote: string; sources: { id: string; url: string; domain: string; tier: Tier }[] }
/** Same entity + metric (+ period), different values, from different sources. `topic` is built from the entity and the metric the PROGRAM found, never the model's wording. */
export interface Dispute { topic: string; metric: string; entity: string; period: string; values: DisputeSide[] }

export class ManualInputRequired extends Error {
  constructor(public request: ManualRequest, public key: string, public reason: string) { super(`Manual model reply needed (${reason})`); this.name = 'ManualInputRequired' }
}
/** Mutated in place so a paused/resumed run never repeats searches, fetches or model calls already done. */
export interface ResearchCache { hits?: SearchHit[]; pages: Record<string, FetchOut | { error: string }>; answers: Record<string, unknown> }
/** Hosts the studio never reads. */
export const BLOCKED_HOSTS = /^(youtube\.com|youtu\.be|youtube-nocookie\.com)$/i
export const newCache = (): ResearchCache => ({ pages: {}, answers: {} })

export type Ask = <T>(key: string, schema: SchemaName, input: LlmIn) => Promise<T>

/** Model call with schema validation. One automatic repair attempt; then (or when every provider is exhausted, or manual mode is on) it hands over to manual mode. */
export function makeAsk(router: Router, cache: ResearchCache, o: { manual?: boolean; jobId?: string } = {}): Ask {
  return async <T,>(key: string, schema: SchemaName, input: LlmIn): Promise<T> => {
    if (key in cache.answers) return cache.answers[key] as T
    const manualReq = (why: string) => new ManualInputRequired(buildManualRequest(key, input, schema, Date.now()), key, why)
    if (o.manual) throw manualReq('manual mode is on')
    let prompt = input.prompt; let lastErrors = ''
    for (let attempt = 0; attempt < 2; attempt++) {
      let text: string
      try { text = (await router.run<LlmIn, { text: string }>('llm', { ...input, prompt }, { jobId: o.jobId })).output.text }
      catch (e) { if (e instanceof AllProvidersExhausted || e instanceof NoProviderConfigured) throw manualReq('every model provider is exhausted or has no key'); throw e }
      const r = parseModelJson<T>(text, schema)
      if (r.ok) { cache.answers[key] = r.value; return r.value as T }
      lastErrors = r.errors.join('; ')
      prompt = `${input.prompt}\n\nYour previous reply was rejected: ${r.errors.join('; ')}. Reply again with ONE valid JSON object only.`
    }
    throw manualReq(`the model did not return valid JSON twice (${lastErrors.slice(0, 300)})`)
  }
}

export interface ResearchOptions { topic: string; tiers?: Record<string, Tier>; primaryQueries?: boolean; urls?: string[]; maxSources?: number; fixture?: boolean; publishers?: Record<string, string>; jobId?: string; maxChars?: number }

const EXTRACT_SYSTEM = 'You extract checkable claims from ONE web page. Copy quotes exactly. Never add facts, numbers, names or sources that are not in the page text. If unsure, omit the claim.'
const claimPrompt = (src: Source, topic: string, max: number) => `Topic: ${topic}\nsourceId: ${src.id}\nURL: ${src.url}\n\nExtract up to 8 specific factual claims relevant to the topic from the PAGE TEXT below. For each claim give:\n- claim: one plain sentence\n- topic: a short key naming what the number/date is about (e.g. "sale price")\n- anchors: the exact strings (numbers, dates, key names) that appear in your quote\n- quote: ONE sentence copied word for word from the page\n- sourceId: "${src.id}"\nKeep every string short. Also list in "people" (at most 6) every named person with their role and legal status as stated on the page (convicted only if the page says convicted/found guilty/sentenced), each with the quote.\n\nPAGE TEXT\n"""\n${src.text.slice(0, max)}\n"""`

function mkSource(n: number, url: string, title: string | undefined, text: string, kind: 'page' | 'snippet', o: ResearchOptions): Source {
  const { tier, reason } = classifySource(url, o.tiers); const thin = kind === 'page' && text.length < MIN_USEFUL_CHARS
  return { id: `S${n + 1}`, url, title, text, kind, domain: registrableDomain(url), group: '', fixture: o.fixture, thin: kind === 'page' ? thin : undefined, tier, tierReason: reason, counts: kind === 'page' && !thin && tier !== 'low' }
}

export async function runResearch(router: Router, ask: Ask, cache: ResearchCache, o: ResearchOptions): Promise<FactsTable> {
  const maxSources = o.maxSources ?? 6; const jobId = o.jobId
  // 1 search: the topic, plus queries that look for primary sources (filings, court records, official releases)
  if (!cache.hits) {
    const qs = [o.topic, ...((o.primaryQueries ?? !o.fixture) ? primaryQueries(o.topic) : [])]; const all: SearchHit[] = []
    for (let i = 0; i < qs.length; i++) {
      try { all.push(...(await router.run<unknown, SearchHit[]>('search', { query: qs[i], urls: i === 0 ? o.urls : undefined, max: maxSources + 2 }, { jobId })).output) }
      catch (e) { if (i === 0) throw e } // a failed extra query never stops the run
    }
    cache.hits = all
  }
  // Studio rule: never read YouTube pages (no scraping YouTube). Dropped before any fetch. Then primary sources first, low quality last.
  const rank = (h: SearchHit) => TIER_RANK[classifySource(h.url, o.tiers).tier]
  const uniq = [...new Map(cache.hits.filter((h) => !BLOCKED_HOSTS.test(registrableDomain(h.url))).map((h) => [h.url, h])).values()]
  const hits = uniq.map((h, i) => ({ h, i })).sort((a, b) => rank(a.h) - rank(b.h) || a.i - b.i).map((x) => x.h).slice(0, maxSources)
  // 2 fetch real pages
  const sources: Source[] = []; const fetchFailures: { url: string; reason: string }[] = []
  for (const h of hits) {
    if (!(h.url in cache.pages)) {
      try { cache.pages[h.url] = (await router.run<unknown, FetchOut>('fetch', { url: h.url }, { jobId })).output }
      catch (e) { cache.pages[h.url] = { error: e instanceof AllProvidersExhausted ? `every fetch provider failed: ${e.attempts.map((a) => a.reason).join(' | ')}` : (e as Error).message } }
    }
    const p = cache.pages[h.url]
    if ('error' in p) {
      fetchFailures.push({ url: h.url, reason: p.error })
      if (h.snippet && h.snippet.length >= 40) sources.push(mkSource(sources.length, h.url, h.title, h.snippet, 'snippet', o))
    } else sources.push(mkSource(sources.length, h.url, p.title ?? h.title, p.text, 'page', o))
  }
  groupOrigins(sources)
  // 3 extract claims with quotes, per source
  type RawClaims = { claims: { claim: string; topic?: string; anchors: string[]; quote: string; sourceId: string }[]; people?: { name: string; role: string; legalStatus: LegalStatus; quote: string }[] }
  const raw: { src: Source; claims: RawClaims['claims']; people: NonNullable<RawClaims['people']> }[] = []
  for (const src of sources) {
    const out = await ask<RawClaims>(`claims:${src.url}`, 'claims', { system: EXTRACT_SYSTEM, prompt: claimPrompt(src, o.topic, o.maxChars ?? 12000), maxTokens: 4000, jsonSchema: SCHEMAS.claims })
    raw.push({ src, claims: out.claims ?? [], people: out.people ?? [] })
  }
  // 4 programmatic verification: nothing the model says is trusted
  const rejected: Rejected[] = []; type Cand = { src: Source; c: RawClaims['claims'][number] }; const cands: Cand[] = []
  for (const { src, claims } of raw) for (const c of claims) {
    if (!includesLiteral(src.text, c.quote)) { rejected.push({ claim: c.claim, sourceId: src.id, reason: 'quote does not appear in the fetched page text' }); continue }
    const missing = c.anchors.filter((a) => !includesLiteral(c.quote, a))
    if (missing.length) { rejected.push({ claim: c.claim, sourceId: src.id, reason: `anchor(s) not in the quote: ${missing.join(', ')}` }); continue }
    cands.push({ src, c })
  }
  const label = (s: Source) => o.publishers?.[s.domain] ?? s.domain
  const facts: Fact[] = []; const candFact = new Map<number, Fact>()
  const sameAnchors = (x: string[], y: string[]) => {
    if (x.length !== y.length) return false; const used = new Set<number>()
    return x.every((a) => { const pa = parseAnchor(a); const j = y.findIndex((b, k) => { if (used.has(k)) return false; const pb = parseAnchor(b); return pa && pb ? sameValue(pa, pb) : norm(a) === norm(b) }); if (j < 0) return false; used.add(j); return true })
  }
  cands.forEach(({ src, c }, ci) => {
    const support: Support[] = sources.filter((s) => s.id === src.id || (s.kind === 'page' && supports(s.text, c.claim, c.anchors))).map((s) => ({ sourceId: s.id, url: s.url, domain: s.domain, group: s.group, tier: s.tier, counts: s.counts }))
    // merge when the anchors agree as VALUES (within rounding), not only as strings
    const existing = facts.find((f) => sameAnchors(f.anchors, c.anchors))
    if (existing) { for (const sp of support) if (!existing.support.some((x) => x.sourceId === sp.sourceId)) existing.support.push(sp); candFact.set(ci, existing); return }
    const f: Fact = { id: `F${facts.length + 1}`, claim: c.claim, topic: c.topic, anchors: c.anchors, quote: c.quote, sourceId: src.id, url: src.url, reportedBy: label(src), status: 'unverified', support, issues: [], fixture: o.fixture, tier: src.tier }
    facts.push(f); candFact.set(ci, f)
  })
  for (const f of facts) {
    const src = sources.find((s) => s.id === f.sourceId)!
    const counted = f.support.filter((s) => s.counts); const groups = new Set(counted.map((s) => s.group))
    const best = counted.length ? counted.reduce((a, b) => (TIER_RANK[b.tier] < TIER_RANK[a.tier] ? b : a)) : null
    f.tier = best ? best.tier : src.tier
    if (src.kind === 'snippet') { f.status = 'unverified'; f.issues.push('Only a search snippet: the page could not be fetched.') }
    else if (groups.size >= 2) f.status = 'confirmed'
    else if (groups.size === 1) {
      f.status = 'single_source'
      const only = sources.find((s) => s.id === counted[0].sourceId)!; if (only.id !== src.id) f.reportedBy = label(only)
    } else if (f.support.some((s) => s.tier === 'low' && !sources.find((x) => x.id === s.sourceId)!.thin)) { f.status = 'low_quality'; f.issues.push('Rests only on low-quality sources. They never confirm a fact alone, so it is left out of the script.') }
    else { f.status = 'unverified'; f.issues.push('The only page behind this is very short (paywall or partial page), so it is not counted as a source.') }
    for (const s of f.support) { const x = sources.find((z) => z.id === s.sourceId)!; if (x.thin && x.kind === 'page') { if (!f.issues.some((i) => i.includes('very short'))) f.issues.push(`${x.domain}: page text is very short, not counted as a source.`) } }
  }
  // 5 people with conservative legal status: "convicted" must be stated in the quote
  const people: Person[] = []
  for (const { src, people: ps } of raw) for (const p of ps) {
    if (!includesLiteral(src.text, p.quote) || !includesLiteral(p.quote, p.name)) continue
    const stated = /\b(convicted|found guilty|sentenced|pleaded guilty|pled guilty)\b/i.test(p.quote)
    const status: LegalStatus = p.legalStatus === 'convicted' && !stated ? 'unconvicted' : p.legalStatus
    const ex = people.find((x) => norm(x.name) === norm(p.name))
    if (ex) { if (ex.legalStatus === 'convicted' && status !== 'convicted') ex.legalStatus = status; continue } // stricter status wins
    people.push({ name: p.name, role: p.role, legalStatus: status, quote: p.quote, sourceId: src.id })
  }
  // 6 disputes + "what could be wrong"
  const disputes = [...findMeasureDisputes(cands, sources, candFact), ...findDisputes(cands, sources)]
    .filter((d, i, all) => { const k = (x: Dispute) => x.values.flatMap((v) => v.sources.map((z) => z.id)).sort().join(','); return all.findIndex((x) => k(x) === k(d)) === i })
  for (const d of disputes) {
    const text = d.values.map((v) => `${v.display} (${[...new Set(v.sources.map((x) => x.domain))].join(', ')})`).join(' vs ')
    for (const v of d.values) for (const f of facts) if (f.sourceId && v.sources.some((x) => x.id === f.sourceId) && f.anchors.some((a) => { const pa = parseAnchor(a), pb = parseAnchor(v.display); return pa && pb ? sameValue(pa, pb) : norm(a) === norm(v.display) }) ) { f.status = 'disputed'; f.dispute = d.topic; if (!f.issues.some((i) => i.startsWith('Sources disagree'))) f.issues.push(`Sources disagree on ${d.topic}: ${text}. Do not state either as fact.`) }
  }
  const risks: Risk[] = []
  if (o.fixture) risks.push({ kind: 'fixture', message: 'FIXTURE DATA: recorded fictional pages used to test the pipeline. Nothing here is a real fact.' })
  for (const d of disputes) risks.push({ kind: 'disputed', message: `Sources disagree on "${d.topic}": ${d.values.map((v) => `${v.display} (${[...new Set(v.sources.map((x) => x.domain))].join(', ')})`).join(' vs ')}`, refs: d.values.map((v) => v.url) })
  for (const f of fetchFailures) risks.push({ kind: 'missing_source', message: `Could not fetch ${f.url}: ${f.reason}`, refs: [f.url] })
  for (const s of sources.filter((x) => x.thin && x.kind === 'page')) risks.push({ kind: 'thin_page', message: `${s.url} returned very little text (${s.text.length} characters); it is not counted as a source.`, refs: [s.url] })
  for (const s of sources.filter((x) => x.tier === 'low')) risks.push({ kind: 'low_quality', message: `${s.domain} is rated low quality (${s.tierReason}). It stays visible but never counts as an independent source and never confirms a fact alone.`, refs: [s.url] })
  const groups = new Map<string, Source[]>(); for (const s of sources) groups.set(s.group, [...(groups.get(s.group) ?? []), s])
  for (const g of groups.values()) if (g.length > 1) risks.push({ kind: 'syndicated', message: `These pages share one origin (same site or syndicated copy) and count as ONE source: ${g.map((s) => s.url).join(', ')}`, refs: g.map((s) => s.url) })
  for (const f of facts) {
    if (f.status === 'single_source') risks.push({ kind: 'single_source', message: `${f.id} rests on one source (${f.reportedBy}); the script must say "reported by".`, refs: [f.id] })
    if (f.status === 'low_quality') risks.push({ kind: 'low_quality', message: `${f.id} rests only on low-quality sources and will be left out of the script.`, refs: [f.id] })
    if (f.status === 'unverified') risks.push({ kind: 'unverified', message: `${f.id} is unverified and will be left out of the script.`, refs: [f.id] })
  }
  if (rejected.length) risks.push({ kind: 'rejected_claims', message: `${rejected.length} model-extracted claim(s) were rejected because their quote or numbers were not in the page text.`, refs: rejected.map((r) => r.claim) })
  return { topic: o.topic, fixture: !!o.fixture, sources, facts, people, rejected, fetchFailures, disputes, risks }
}

function groupOrigins(sources: Source[]) {
  const parent = sources.map((_, i) => i); const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  const sh = sources.map((s) => shingles(s.text))
  for (let i = 0; i < sources.length; i++) for (let j = i + 1; j < sources.length; j++) {
    if (sources[i].domain === sources[j].domain || overlap(sh[i], sh[j]) >= 0.4) parent[find(j)] = find(i)
  }
  sources.forEach((s, i) => { s.group = `G${find(i) + 1}` })
}

/** Two origin groups dispute a topic when each states a number the OTHER group's pages do not contain. */
function findDisputes(cands: { src: Source; c: { topic?: string; anchors: string[]; quote: string } }[], sources: Source[]): Dispute[] {
  const by = new Map<string, typeof cands>(); for (const x of cands) if (x.c.topic) by.set(norm(x.c.topic), [...(by.get(norm(x.c.topic)) ?? []), x])
  const out: Dispute[] = []
  for (const [topic, list] of by) {
    const groups = [...new Set(list.map((x) => x.src.group))]; if (groups.length < 2) continue
    const text = (g: string) => sources.filter((s) => s.group === g && s.kind === 'page').map((s) => s.text).join(' ')
    const tok = (g: string) => [...new Set(list.filter((x) => x.src.group === g).flatMap((x) => x.c.anchors.flatMap((a) => numbersIn(a))))]
    let disputed = false
    for (let i = 0; i < groups.length && !disputed; i++) for (let j = i + 1; j < groups.length && !disputed; j++) {
      const onlyI = tok(groups[i]).filter((t) => !includesLiteral(text(groups[j]), t)); const onlyJ = tok(groups[j]).filter((t) => !includesLiteral(text(groups[i]), t))
      if (onlyI.length && onlyJ.length) disputed = true
    }
    if (disputed) out.push({ topic, metric: 'topic', entity: '', period: '', values: list.map((x) => ({ display: x.c.anchors.join(' / '), anchors: x.c.anchors, url: x.src.url, quote: x.c.quote, sources: [{ id: x.src.id, url: x.src.url, domain: x.src.domain, tier: x.src.tier }] })) })
  }
  return out
}


// ---------- disputes by entity + metric (found by the program, not by the model's wording of the topic) ----------
const MONEY_METRICS: [string, RegExp][] = [
  ['assets', /\b(?:total )?assets?\b/g], ['liabilities', /\bliabilit(?:y|ies)\b/g], ['debt', /\b(?:total |net )?debt\b|\bborrowings\b/g],
  ['revenue', /\brevenues?\b|\bturnover\b/g], ['net loss', /\b(?:net )?loss(?:es)?\b|\blost\b/g], ['net income', /\b(?:net )?(?:income|profit|earnings)\b/g],
  ['sale price', /\b(?:(?:buy|buys|bought|acquire[sd]?|purchase[sd]?)\b[^.$]{0,60}?\bfor|sold for|sale price|purchase price|price of|price|priced at|bought for|acquired for|sale of)\b/g], ['market value', /\bmarket (?:value|cap(?:italization|italisation)?)\b|\bvalued at\b|\bvaluation\b/g],
  ['cash', /\bcash\b/g], ['funding raised', /\braised\b|\bfunding\b/g],
]
const DATE_METRICS: [string, RegExp][] = [
  ['filing date', /\b(?:filed|filing)\b/g], ['founding date', /\b(?:founded|established|incorporated)\b/g], ['announcement date', /\bannounced\b/g], ['sentencing date', /\bsentenced\b/g],
  ['conviction date', /\bconvicted\b|\bfound guilty\b/g], ['arrest date', /\barrested\b/g], ['death date', /\bdied\b|\bdeath\b/g], ['birth date', /\bborn\b/g], ['launch date', /\blaunched\b|\breleased\b/g],
  ['approval date', /\bapproved\b/g], ['sale date', /\bsold\b|\bacquired\b/g],
]
const ENTITY_STOP = new Set(['The', 'This', 'That', 'These', 'Its', 'His', 'Her', 'Their', 'And', 'But', 'For', 'With', 'After', 'Before', 'During', 'According', 'Chapter', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'Inc', 'Corp', 'Ltd', 'LLC', 'Company'])
const entitiesIn = (t: string) => new Set([...t.matchAll(/\b[A-Z][A-Za-z&'.-]{2,}\b/g)].map((m) => m[0].replace(/['\u2019]s$/, '').replace(/[.'-]+$/, '')).filter((w) => w.length > 2 && !ENTITY_STOP.has(w)))
const yearsIn = (t: string) => new Set([...t.matchAll(/\b(1[5-9]\d\d|20\d\d)s?\b/g)].map((m) => +m[1]))
interface Measure { ci: number; src: Source; metric: string; value: Value; entities: Set<string>; years: Set<number>; quote: string; gap: number }

/** "unfunded pension liabilities", "current assets", "senior debt" are different measures from the plain metric. */
const QUALIFIED = new Set(['assets', 'liabilities', 'debt', 'cash', 'revenue'])
const QUALIFIER = /\b(pension|unfunded|environmental|legal|contingent|lease|current|long-term|short-term|deferred|accrued|intangible|fixed|other|senior|secured|unsecured|foreign|domestic)\s+(?:\w+\s+)?$/
/** The metric whose keyword sits closest to the value inside the quote (max 70 characters away), else null. */
function metricFor(quote: string, at: { pos: number; end: number }, list: [string, RegExp][]): { m: string; gap: number } | null {
  let best: { m: string; gap: number } | null = null
  for (const [m, re] of list) { re.lastIndex = 0; let x: RegExpExecArray | null; const q = quote.toLowerCase()
    while ((x = re.exec(q))) { const a = x.index, b = a + x[0].length; if (QUALIFIED.has(m) && QUALIFIER.test(q.slice(Math.max(0, a - 32), a))) continue; const gap = b <= at.pos ? at.pos - b : a >= at.end ? a - at.end : 0; if (gap <= 40 && (!best || gap < best.gap)) best = { m, gap } } }
  return best
}
function measuresOf(ci: number, src: Source, c: { claim: string; anchors: string[]; quote: string }): Measure[] {
  const av = c.anchors.map(parseAnchor).filter((x): x is Value => !!x); const out: Measure[] = []
  const entities = entitiesIn(c.claim); const years = yearsIn(`${c.claim} ${c.quote}`)
  for (const f of scanValues(c.quote)) {
    if (f.value.t !== 'money' && f.value.t !== 'date') continue
    if (!av.some((a) => sameValue(a, f.value))) continue // only the values the claim is actually about
    const hit = metricFor(c.quote, f, f.value.t === 'money' ? MONEY_METRICS : DATE_METRICS); if (!hit) continue
    out.push({ ci, src, metric: hit.m, value: f.value, entities, years: f.value.t === 'money' ? years : new Set(), quote: c.quote, gap: hit.gap })
  }
  // A list in one sentence ("$2.21 billion in total debt, including $1.24 billion in notes ...") must not hand the same metric to every amount:
  // per metric, keep the amount that sits clearly closest to the keyword (less than half the next one's distance), otherwise none.
  return out.filter((m) => { const rivals = out.filter((x) => x !== m && x.metric === m.metric && !sameValue(x.value, m.value)); return rivals.every((x) => m.gap * 2 <= x.gap) })
}
const compatible = (a: Measure, b: Measure) => {
  const ent = !a.entities.size || !b.entities.size || [...a.entities].some((e) => b.entities.has(e))
  const per = !a.years.size || !b.years.size || [...a.years].some((y) => b.years.has(y))
  return ent && per
}
export function findMeasureDisputes(cands: { src: Source; c: { claim: string; anchors: string[]; quote: string } }[], _sources: Source[], _candFact?: Map<number, Fact>): Dispute[] {
  const ms = cands.flatMap(({ src, c }, ci) => measuresOf(ci, src, c)); const out: Dispute[] = []
  for (const metric of new Set(ms.map((m) => m.metric))) {
    const list = ms.filter((m) => m.metric === metric); const parent = list.map((_, i) => i); const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])))
    const edge = new Set<number>()
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j]
      if (a.src.id === b.src.id || !compatible(a, b) || sameValue(a.value, b.value)) continue
      parent[find(j)] = find(i); edge.add(i); edge.add(j)
    }
    const comps = new Map<number, number[]>(); for (const i of edge) comps.set(find(i), [...(comps.get(find(i)) ?? []), i])
    // measures that agree with a member of a conflicting component belong to that component too (so every side is shown with all its sources)
    for (const idxs of comps.values()) {
      const members = new Set(idxs); list.forEach((m, k) => { if (!members.has(k) && idxs.some((i) => compatible(list[i], m) && sameValue(list[i].value, m.value))) members.add(k) })
      const clusters: Measure[][] = []; for (const k of members) { const m = list[k]; const c = clusters.find((cl) => sameValue(cl[0].value, m.value)); if (c) c.push(m); else clusters.push([m]) }
      if (clusters.length < 2) continue
      const ent = [...(list[idxs[0]].entities)][0] ?? ''; const years = [...new Set([...members].flatMap((k) => [...list[k].years]))].sort()
      out.push({ topic: `${ent ? ent + ' ' : ''}${metric}`, metric, entity: ent, period: years.join(', '),
        values: clusters.map((cl) => ({ display: cl[0].value.raw, anchors: [cl[0].value.raw], url: cl[0].src.url, quote: cl[0].quote, sources: [...new Map(cl.map((m) => [m.src.id, { id: m.src.id, url: m.src.url, domain: m.src.domain, tier: m.src.tier }])).values()] })) })
    }
  }
  return out
}
