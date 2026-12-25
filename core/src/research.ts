import { AllProvidersExhausted, NoProviderConfigured, type Router } from './router'
import { buildManualRequest, type ManualRequest } from './manual'
import { parseModelJson, SCHEMAS, type SchemaName } from './schemas'
import { resolvePeople } from './subjects'
import { mergeNearDuplicates } from './merge'
import { supports, includesLiteral, norm, numbersIn, overlap, registrableDomain, shingles } from './text'
import { parseAnchor, scanValues, sameValue, type Value } from './values'
import { documentName, classifySource, topicRelevance, pageFocus, pageKey, primaryQueries, isWikipediaCopy, wikipediaTitle, SOCIAL_DOMAINS, MAJOR_DOMAINS, PRIMARY_DOMAINS, MIN_USEFUL_CHARS, TIER_RANK, type Tier } from './sources'
import { edgarCik, filingCompany, sentenceAround, subjectCheck, classifyDoc, isMetadata, isAllegation, type DocKind } from './officialdoc'
import type { FetchOut, LlmIn, SearchHit } from './types'

/** primary_document: the literal quote is in ONE primary-tier page (FTC, DOJ, SEC, court record, company filing). Never "confirmed" (that needs two independent origins); never from a low-quality or unrated page. */
export type FactStatus = 'confirmed' | 'primary_document' | 'single_source' | 'disputed' | 'low_quality' | 'unverified'
export interface Source { id: string; url: string; title?: string; text: string; kind: 'page' | 'snippet'; domain: string; group: string; fixture?: boolean; thin?: boolean; /** a real page that only mentions the topic in passing: listed, never counted, no facts taken from it */ loose?: boolean; tier: Tier; tierReason: string; /** Wikipedia itself or a copy of it */ wiki?: boolean
  /** counts as an independent origin: a fetched page that is long enough and not low quality */ counts: boolean }
export interface Support { sourceId: string; url: string; domain: string; group: string; tier: Tier; counts: boolean }
export interface Fact {
  id: string; claim: string; topic?: string; anchors: string[]; quote: string
  sourceId: string; url: string; reportedBy: string; status: FactStatus
  support: Support[]; issues: string[]; fixture?: boolean
  /** best tier among the sources that count; own source's tier when none counts */ tier: Tier
  /** notes like "Contradicted by a low-quality source: X says A"; the fact stays usable */ contradictedBy?: string[]
  /** set when another source gives a different value for the same entity and metric */ dispute?: string
  /** for primary_document facts: how the script may name the document, e.g. "the FTC order" */ document?: string
  /** what kind of document: decides the spoken wording (see officialdoc.ts) */ docKind?: DocKind; docIssuer?: string; docIssuerShort?: string; docAgency?: string; docAllegation?: boolean; docDate?: string; pendingSentence?: boolean
  /** the exact wording rule stored with the fact, e.g. "according to Helios's own SEC filing" */ speakAs?: string
  /** why a fact on an official page did NOT get the status, e.g. "subject not in quote: Helios" */ notOfficial?: string
  /** only states when a document was issued, filed or published: not a claim about the story, never offered to the script */ metadata?: boolean
  /** the claim or quote is itself an allegation or charge */ allegation?: boolean
}
export type LegalStatus = 'convicted' | 'acquitted' | 'charged' | 'unconvicted' | 'unknown'
export interface Person { name: string; role: string; legalStatus: LegalStatus; quote: string; sourceId: string
  /** other forms of the name that were merged into this entry */ aliases?: string[]; /** the exact wording of the status, e.g. "pleaded guilty (…); no sentence stated on the pages read" */ statusText?: string; sourceUrl?: string; statusDate?: string
  /** every status sentence found, strongest first, each with its source, tier and date */ history?: { kind: string; sourceId: string; url: string; tier: string; date?: string; sentence: string }[] }
export interface Rejected { claim: string; sourceId: string; reason: string }
export interface Risk { kind: 'disputed' | 'low_quality' | 'missing_source' | 'unverified' | 'single_source' | 'syndicated' | 'thin_page' | 'rejected_claims' | 'fixture'; message: string; refs?: string[] }
export interface FactsTable { topic: string; fixture: boolean; sources: Source[]; facts: Fact[]; people: Person[]; rejected: Rejected[]; fetchFailures: { url: string; reason: string }[]; disputes: Dispute[]; risks: Risk[] }
export interface DisputeSide { /** how a viewer-facing sentence may name this side: a primary source, major outlet or Wikipedia; otherwise undefined (say "one report") */ name?: string; display: string; anchors: string[]; url: string; quote: string; sources: { id: string; url: string; domain: string; tier: Tier }[] }
/** Same entity + metric (+ period), different values, from different sources. `topic` is built from the entity and the metric the PROGRAM found, never the model's wording. */
export interface Dispute { /** false when a low-quality source is the only thing contradicting a better one: shown, never blocks */ blocking?: boolean; topic: string; metric: string; entity: string; period: string; values: DisputeSide[] }

/** What a spoken sentence may call a source: the publisher name for primary sources, major outlets and Wikipedia; "reports" for everything else (blogs, mirrors, unrated sites). Labelled fixtures keep their invented publisher names. */
export const NEUTRAL_SOURCE = 'reports'
export function nameFor(s: Source, publishers?: Record<string, string>): string {
  if (publishers?.[s.domain]) return publishers[s.domain]
  if (s.fixture) return s.domain
  if (s.wiki || /(^|\.)wikipedia\.org$/.test(s.domain)) return 'Wikipedia'
  return s.tier === 'primary' || s.tier === 'major' || s.tier === 'reference' ? s.domain : NEUTRAL_SOURCE
}
/** The two sides a "sources differ" sentence must give: only sides with a counted (not low-quality) source, best-supported first. Others stay in the table. */
export function disputeSides(d: Dispute): { side: DisputeSide; name: string }[] {
  const counted = d.values.filter((v) => v.sources.some((x) => x.tier !== 'low'))
  const sorted = counted.map((v, i) => ({ v, i, n: new Set(v.sources.filter((x) => x.tier !== 'low').map((x) => x.domain)).size, r: Math.min(...v.sources.map((x) => TIER_RANK[x.tier])) })).sort((a, b) => a.r - b.r || b.n - a.n || a.i - b.i).slice(0, 2)
  return sorted.map(({ v }, k) => ({ side: v, name: v.name && v.name !== NEUTRAL_SOURCE ? v.name : k === 0 ? 'one report' : 'another report' }))
}

export class ManualInputRequired extends Error {
  constructor(public request: ManualRequest, public key: string, public reason: string) { super(`Manual model reply needed (${reason})`); this.name = 'ManualInputRequired' }
}
/** Mutated in place so a paused/resumed run never repeats searches, fetches or model calls already done. */
export interface ResearchCache { hits?: SearchHit[]; pages: Record<string, FetchOut | { error: string }>; answers: Record<string, unknown> }
/** Hosts the studio never reads. */
export const BLOCKED_HOSTS = new RegExp(`^(youtube\\.com|youtu\\.be|youtube-nocookie\\.com|${SOCIAL_DOMAINS.map((d) => d.replace(/\./g, '\\.')).join('|')})$`, 'i')
export const newCache = (): ResearchCache => ({ pages: {}, answers: {} })

export type Ask = <T>(key: string, schema: SchemaName, input: LlmIn, opts?: { prefer?: string[]; tries?: number; only?: string[] }) => Promise<T>
/** every raw model reply, kept so a run can be replayed exactly */
export interface RawReply { key: string; attempt: number; provider: string; text: string; ok: boolean; errors?: string[] }

/** Model call with schema validation. One automatic repair attempt; then (or when every provider is exhausted, or manual mode is on) it hands over to manual mode. */
export function makeAsk(router: Router, cache: ResearchCache, o: { manual?: boolean; jobId?: string; onRaw?: (r: RawReply) => void } = {}): Ask {
  return async <T,>(key: string, schema: SchemaName, input: LlmIn, ao: { prefer?: string[]; tries?: number; only?: string[] } = {}): Promise<T> => {
    if (key in cache.answers) return cache.answers[key] as T
    const manualReq = (why: string) => new ManualInputRequired(buildManualRequest(key, input, schema, Date.now()), key, why)
    if (o.manual) throw manualReq('manual mode is on')
    let prompt = input.prompt; let lastErrors = ''; const used: string[] = []
    for (let attempt = 0; attempt < (ao.tries ?? 2); attempt++) {
      let text: string
      let provider = ''; const avoid = attempt > 0 ? used : undefined
      try { const res = await router.run<LlmIn, { text: string }>('llm', { ...input, prompt }, { jobId: o.jobId, prefer: ao.prefer, avoid, only: ao.only }); text = res.output.text; provider = res.provider; used.push(provider) }
      catch (e) { if (ao.only && e instanceof AllProvidersExhausted) throw e; if (e instanceof AllProvidersExhausted || e instanceof NoProviderConfigured) throw manualReq('every model provider is exhausted or has no key'); throw e }
      const r = parseModelJson<T>(text, schema)
      o.onRaw?.({ key, attempt, provider, text, ok: r.ok, errors: r.ok ? undefined : r.errors })
      if (r.ok) { cache.answers[key] = r.value; return r.value as T }
      lastErrors = r.errors.join('; ')
      prompt = `${input.prompt}\n\nYour previous reply was rejected: ${r.errors.join('; ')}. Reply again with ONE valid JSON object only.`
    }
    throw manualReq(`the model did not return valid JSON twice (${lastErrors.slice(0, 300)})`)
  }
}

/** Spread extraction calls over several model providers at once. `gapMs` is the minimum time between two calls to the same provider (Groq: 8,000 tokens per minute). */
export interface Spread { providers: string[]; weights?: Record<string, number>; gapMs?: Record<string, number>; workers?: Record<string, number>; charsFor?: Record<string, number> }
export interface ResearchOptions { topic: string; spread?: Spread; tiers?: Record<string, Tier>; primaryQueries?: boolean; urls?: string[]; maxSources?: number; fixture?: boolean; publishers?: Record<string, string>; jobId?: string; maxChars?: number }

const EXTRACT_SYSTEM = 'Reply with ONE JSON object only, no markdown. You extract checkable claims from ONE web page. Copy quotes exactly. Never add facts, numbers, names or sources that are not in the page text. If unsure, omit the claim.'
/** The part of a long page the model reads: the start for short pages; for long filings and orders the stretch richest in the topic's own words (a 10-K opens with a cover page and contents, not the story). */
export function windowFor(text: string, topic: string, n: number): string {
  if (text.length <= n * 1.5) return text.slice(0, n)
  const words = [...new Set(norm(topic).split(/[^a-z0-9]+/).filter((w) => w.length >= 5 && !['collapse', 'company', 'parent', 'story'].includes(w)))].map((w) => w.slice(0, Math.max(5, w.length - 2)))
  const low = norm(text); let best = 0, at = 0; const step = Math.max(500, Math.floor(n / 3))
  for (let i = 0; i + n <= low.length + step; i += step) { const w = low.slice(i, i + n); const sc = words.reduce((a, x) => a + Math.min(12, w.split(x).length - 1), 0) + (/(net loss|subscri|restat|going concern|bankruptcy|chapter 7|complaint|order)/.test(w) ? 2 : 0); if (sc > best) { best = sc; at = i } }
  return text.slice(at, at + n)
}
const claimPrompt = (src: Source, topic: string, max: number, n = 8) => `Topic: ${topic}\nsourceId: ${src.id}\nURL: ${src.url}\n\nExtract up to ${n} specific factual claims relevant to the topic from the PAGE TEXT below. For each claim give:\n- claim: one plain sentence\n- topic: a short key naming what the number/date is about (e.g. "sale price")\n- anchors: the exact strings (numbers, dates, key names) that appear in your quote\n- quote: the SHORTEST stretch of one sentence (a single clause, under 200 characters) copied word for word from the page, containing every anchor. Never join two pieces with \"...\", never reorder, never leave out words in the middle\n- sourceId: "${src.id}"\nKeep every string short. Also list in "people" (at most 6) every named person with their role and legal status as stated on the page (convicted only if the page says convicted/found guilty/sentenced), each with the quote.\n\nPAGE TEXT\n"""\n${windowFor(src.text, topic, max)}\n"""`

function mkSource(n: number, url: string, title: string | undefined, text: string, kind: 'page' | 'snippet', o: ResearchOptions): Source {
  const c = classifySource(url, o.tiers); const thin = kind === 'page' && text.length < MIN_USEFUL_CHARS
  const wiki = kind === 'page' && !o.fixture && isWikipediaCopy(url, text) // Wikipedia and its mirrors: reference tier, one origin
  const tier: Tier = wiki && (c.tier === 'unrated' || c.tier === 'low') ? 'reference' : c.tier; const reason = wiki && tier === 'reference' && c.tier !== 'reference' ? 'a copy of Wikipedia: prefer the sources it cites' : c.reason
  const vouched = (o.urls ?? []).some((u) => pageKey(u) === pageKey(url)) // a URL the user supplied is the user's own choice of source: it skips the focus gate
  const loose = kind === 'page' && !thin && !o.fixture && !vouched && !pageFocus(o.topic, title, text).about
  return { id: `S${n + 1}`, url, title, text, kind, domain: registrableDomain(url), group: '', fixture: o.fixture, thin: kind === 'page' ? thin : undefined, loose: loose || undefined, wiki: wiki || undefined, tier, tierReason: loose ? 'loosely related: only mentions the topic in passing' : reason, counts: kind === 'page' && !thin && tier !== 'low' && !loose }
}

/**
 * The status of a fact from where its quote was found and how many independent origins state it.
 *  - snippet only -> unverified
 *  - 2+ independent origins -> confirmed (the only way to be "confirmed")
 *  - 1 origin and the quote is literal in a counted PRIMARY-tier page -> primary_document (never from a low or unrated page)
 *  - 1 origin otherwise -> single_source
 *  - no counted origin: only low-quality pages -> low_quality; else unverified (short or paywalled page)
 * Disagreement from another page is applied afterwards and overrides all of these (disputed).
 */
export function judgeStatus(src: Pick<Source, 'kind' | 'tier' | 'counts' | 'thin' | 'loose'>, origins: number, lowOnly: boolean): FactStatus {
  if (src.kind === 'snippet') return 'unverified'
  if (origins >= 2) return 'confirmed'
  if (origins === 1) return src.tier === 'primary' && src.counts && !src.thin && !src.loose ? 'primary_document' : 'single_source'
  return lowOnly ? 'low_quality' : 'unverified'
}
export async function runResearch(router: Router, ask: Ask, cache: ResearchCache, o: ResearchOptions): Promise<FactsTable> {
  const maxSources = o.maxSources ?? 12; const jobId = o.jobId
  // 1 search: the topic, plus queries that look for primary sources (filings, court records, official releases)
  if (!cache.hits) {
    const extra = (o.primaryQueries ?? !o.fixture)
    type Q = { query: string; includeDomains?: string[] }
    // social sites are excluded at the search (Tavily exclude_domains); one query is restricted to named major outlets and official domains (include_domains, docs checked 2026-12-22: max 300 entries)
    const qs: Q[] = [{ query: o.topic }, ...(extra ? primaryQueries(o.topic).map((query) => ({ query })) : []), ...(extra ? [{ query: o.topic, includeDomains: [...PRIMARY_DOMAINS, ...MAJOR_DOMAINS].slice(0, 300) }] : [])]
    const all: SearchHit[] = []
    for (let i = 0; i < qs.length; i++) {
      try { all.push(...(await router.run<unknown, SearchHit[]>('search', { query: qs[i].query, urls: i === 0 ? o.urls : undefined, max: Math.min(20, maxSources + 8), ...(extra ? { excludeDomains: SOCIAL_DOMAINS } : {}), ...(qs[i].includeDomains ? { includeDomains: qs[i].includeDomains } : {}) }, { jobId })).output) }
      catch (e) { if (i === 0) throw e } // a failed extra query never stops the run
    }
    // If a Wikipedia article (or a copy) is among the hits, add the pages that article itself cites (its external links), so they are read instead of its copies.
    if (extra) {
      const title = all.map((h) => wikipediaTitle(h.url)).find(Boolean)
      if (title) {
        try {
          const api = `https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(title)}&prop=externallinks&format=json&formatversion=2`
          const out = (await router.run<unknown, FetchOut>('fetch', { url: api }, { jobId })).output; const j = JSON.parse(out.text.slice(out.text.indexOf('{'))) as { parse?: { externallinks?: string[] } }
          const links = (j.parse?.externallinks ?? []).filter((u) => /^https?:/.test(u) && !/(wikipedia|wikimedia|wikidata|archive\.org|doi\.org|worldcat|google\.|amazon\.)/i.test(u) && !BLOCKED_HOSTS.test(registrableDomain(u)))
          const cited = links.map((u) => ({ u, t: TIER_RANK[classifySource(u, o.tiers).tier] })).sort((a, b) => a.t - b.t).slice(0, 8)
          all.unshift(...cited.map(({ u }) => ({ title: 'Cited by Wikipedia', url: u, snippet: '' })))
        } catch { /* optional step: the topic search already has its results */ }
      }
    }
    cache.hits = all
  }
  // URLs the user supplied are always candidates, whichever search provider answered (the direct-fetch adapter is only a last resort); also on a replay
  if (o.urls?.length) { const hits = cache.hits ?? []; const have = new Set(hits.map((h) => pageKey(h.url))); const add = o.urls.filter((u) => /^https?:\/\//.test(u) && !have.has(pageKey(u))).map((u) => ({ title: 'Supplied by you', url: u, snippet: '' })); cache.hits = [...add, ...hits] }
  // Studio rule: never read YouTube pages (no scraping YouTube). Dropped before any fetch. Then primary sources first, low quality last.
  const rank = (h: SearchHit) => TIER_RANK[classifySource(h.url, o.tiers).tier]
  const uniq = [...new Map(cache.hits.filter((h) => !BLOCKED_HOSTS.test(registrableDomain(h.url)) && !/\/(audio|video|podcasts?)\//i.test(h.url)).map((h) => [pageKey(h.url), h])).values()]
  // on-topic pages first (a page about some other heist must not take a place), then primary sources, major outlets, reference, the rest
  const supplied = new Set((o.urls ?? []).map(pageKey)); const off = (h: SearchHit) => (o.fixture || supplied.has(pageKey(h.url)) ? 0 : topicRelevance(o.topic, h) ? 0 : 1)
  const ranked = uniq.map((h, i) => ({ h, i })).sort((a, b) => off(a.h) - off(b.h) || rank(a.h) - rank(b.h) || a.i - b.i).map((x) => x.h)
  // 2 fetch real pages: keep going down the ranked list until `maxSources` USEFUL pages (long enough, not low quality) or twice as many attempts
  const sources: Source[] = []; const fetchFailures: { url: string; reason: string }[] = []; let attempts = 0
  for (const h of ranked) {
    if (sources.filter((x) => x.counts).length >= maxSources || attempts >= maxSources * 2) break
    attempts++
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
  const extractionFailures: { url: string; reason: string }[] = []
  const raw: { src: Source; claims: RawClaims['claims']; people: NonNullable<RawClaims['people']> }[] = []
  const extract = async (src: Source, prefer?: string[]) => {
    const chars = (prefer && o.spread?.charsFor?.[prefer[0]]) || o.maxChars || 12000; const n = chars < 9000 ? 6 : 8
    const out = await ask<RawClaims>(`claims:${src.url}`, 'claims', { system: EXTRACT_SYSTEM, prompt: claimPrompt(src, o.topic, chars, n), maxTokens: 4000, jsonSchema: SCHEMAS.claims }, { prefer })
    return { src, claims: out.claims ?? [], people: out.people ?? [] }
  }
  const forFacts = sources.filter((s) => !s.loose)
  if (!o.spread) for (const src of forFacts) raw.push(await extract(src))
  else { const r = await extractSpread(forFacts, extract, o.spread); raw.push(...r.done); for (const f of r.failed) extractionFailures.push({ url: f.src.url, reason: `the models could not return usable JSON (${f.why})` }) }
  // 4 programmatic verification: nothing the model says is trusted
  const rejected: Rejected[] = []; type Cand = { src: Source; c: RawClaims['claims'][number] }; const cands: Cand[] = []
  for (const { src, claims } of raw) for (const c of claims) {
    if (!includesLiteral(src.text, c.quote)) { rejected.push({ claim: c.claim, sourceId: src.id, reason: 'quote does not appear in the fetched page text' }); continue }
    const missing = c.anchors.filter((a) => !includesLiteral(c.quote, a))
    if (missing.length) { rejected.push({ claim: c.claim, sourceId: src.id, reason: `anchor(s) not in the quote: ${missing.join(', ')}` }); continue }
    cands.push({ src, c })
  }
  const label = (s: Source) => nameFor(s, o.publishers)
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
  // near-duplicate claims (same values, entity and metric in different words) become one fact backed by every page that states it
  { const { remap } = mergeNearDuplicates(facts); for (const [ci, f] of candFact) candFact.set(ci, remap.get(f) ?? f); facts.forEach((f, i) => { f.id = `F${i + 1}` }) }
  const issuerByCik: Record<string, string> = {} // a filing with no readable cover page takes the company name from its other filings (same CIK number)
  for (const s of sources) { const k = edgarCik(s.url); const n = k && s.kind === 'page' ? filingCompany(s.text) : undefined; if (k && n) issuerByCik[k] = n }
  for (const f of facts) {
    const src = sources.find((s) => s.id === f.sourceId)!
    const counted = f.support.filter((s) => s.counts); const groups = new Set(counted.map((s) => s.group))
    const best = counted.length ? counted.reduce((a, b) => (TIER_RANK[b.tier] < TIER_RANK[a.tier] ? b : a)) : null
    f.tier = best ? best.tier : src.tier
    const lowOnly = f.support.some((s) => s.tier === 'low' && !sources.find((x) => x.id === s.sourceId)!.thin)
    f.status = judgeStatus(src, groups.size, lowOnly)
    f.metadata = isMetadata(f.claim) || undefined; f.allegation = isAllegation(f.claim, f.quote) || undefined
    if (f.status === 'primary_document') { // the claim's own subject must be in the literal quote or the same page sentence, else it is only one source
      const sentence = sentenceAround(src.text, f.quote); const sc = subjectCheck(f.claim, f.anchors, f.quote, sentence, src.text)
      if (!sc.ok) { f.status = 'single_source'; f.notOfficial = `subject not in quote: ${sc.missing.join(', ')}`; f.issues.push(`Not marked as an official document: ${f.notOfficial}.`) }
      else { const di = classifyDoc(src, f.claim, f.quote, sentence, f.anchors, issuerByCik)!; f.docKind = di.kind; f.docIssuer = di.issuer; f.docIssuerShort = di.issuerShort; f.docAgency = di.agency; f.docAllegation = di.allegation || undefined; f.docDate = di.date; f.pendingSentence = di.pendingSentence; f.speakAs = di.speakAs }
    }
    if (f.status === 'unverified') f.issues.push(src.kind === 'snippet' ? 'Only a search snippet: the page could not be fetched.' : 'The only page behind this is very short (paywall or partial page), so it is not counted as a source.')
    else if (f.status === 'low_quality') f.issues.push('Rests only on low-quality sources. They never confirm a fact alone, so it is left out of the script.')
    else if (f.status === 'primary_document') { f.document = documentName(src); f.reportedBy = f.document } // the quote was verified literal in this primary page
    else if (f.status === 'single_source') { const only = sources.find((s) => s.id === counted[0].sourceId)!; if (only.id !== src.id) f.reportedBy = label(only) }
    for (const s of f.support) { const x = sources.find((z) => z.id === s.sourceId)!; if (x.thin && x.kind === 'page') { if (!f.issues.some((i) => i.includes('very short'))) f.issues.push(`${x.domain}: page text is very short, not counted as a source.`) } }
  }
  // 5 people: merged, subjects only, status from the sentence about that person (see people.ts)
  const resolved = resolvePeople(raw.flatMap(({ src, people: ps }) => ps.filter((p) => includesLiteral(src.text, p.quote)).map((p) => ({ name: p.name, role: p.role, quote: p.quote, src }))), sources.filter((x) => !x.loose), facts)
  const people: Person[] = resolved.people
  // 6 disputes + "what could be wrong"
  const disputes = [...findMeasureDisputes(cands, sources, candFact), ...findDisputes(cands, sources)]
    .filter((d, i, all) => { const k = (x: Dispute) => x.values.flatMap((v) => v.sources.map((z) => z.id)).sort().join(','); return all.findIndex((x) => k(x) === k(d)) === i })
  const matches = (f: Fact, v: DisputeSide) => f.anchors.some((a) => { const pa = parseAnchor(a), pb = parseAnchor(v.display); return pa && pb ? sameValue(pa, pb) : norm(a) === norm(v.display) }) && v.sources.some((x) => x.id === f.sourceId)
  for (const d of disputes) {
    // A dispute blocks only when at least two sides each have a source that is not low quality. A low-quality source cannot block a better one.
    d.blocking = d.values.filter((v) => v.sources.some((x) => x.tier !== 'low')).length >= 2
    for (const v of d.values) { const best = v.sources.map((x) => sources.find((z) => z.id === x.id)!).filter((z) => z && z.counts).sort((a, b) => TIER_RANK[a.tier] - TIER_RANK[b.tier])[0]; v.name = best ? nameFor(best, o.publishers) : undefined }
    const text = d.values.map((v) => `${v.display} (${[...new Set(v.sources.map((x) => x.domain))].join(', ')})`).join(' vs ')
    if (d.blocking) { for (const v of d.values) for (const f of facts) if (matches(f, v)) { f.status = 'disputed'; f.dispute = d.topic; if (!f.issues.some((i) => i.startsWith('Sources disagree'))) f.issues.push(`Sources disagree on ${d.topic}: ${text}. Do not state either as fact.`) } }
    else {
      const low = d.values.filter((v) => v.sources.every((x) => x.tier === 'low'))
      for (const v of d.values.filter((x) => !low.includes(x))) for (const f of facts) if (matches(f, v) && f.status !== 'low_quality') {
        const note = `Contradicted by a low-quality source: ${low.map((l) => `${[...new Set(l.sources.map((x) => x.domain))].join(', ')} says ${l.display}`).join('; ')}.`
        f.contradictedBy = [...(f.contradictedBy ?? []), note]; f.issues.push(note)
      }
    }
  }
  const risks: Risk[] = []
  if (o.fixture) risks.push({ kind: 'fixture', message: 'FIXTURE DATA: recorded fictional pages used to test the pipeline. Nothing here is a real fact.' })
  for (const d of disputes.filter((x) => x.blocking)) risks.push({ kind: 'disputed', message: `Sources disagree on "${d.topic}": ${d.values.map((v) => `${v.display} (${[...new Set(v.sources.map((x) => x.domain))].join(', ')})`).join(' vs ')}`, refs: d.values.map((v) => v.url) })
  for (const f of extractionFailures) risks.push({ kind: 'missing_source', message: `Claims could not be extracted from ${f.url}: ${f.reason}. Its facts are missing from this table.`, refs: [f.url] })
  for (const f of fetchFailures) risks.push({ kind: 'missing_source', message: `Could not fetch ${f.url}: ${f.reason}`, refs: [f.url] })
  for (const s of sources.filter((x) => x.loose)) risks.push({ kind: 'thin_page', message: `${s.url} is only loosely related to the topic (it mentions it in passing), so no facts were taken from it.`, refs: [s.id] })
  for (const s of sources.filter((x) => x.thin && x.kind === 'page')) risks.push({ kind: 'thin_page', message: `${s.url} returned very little text (${s.text.length} characters); it is not counted as a source.`, refs: [s.url] })
  for (const d of disputes.filter((x) => !x.blocking)) risks.push({ kind: 'low_quality', message: `A low-quality source disagrees on "${d.topic}" (${d.values.map((v) => `${[...new Set(v.sources.map((x) => x.domain))].join(', ')}: ${v.display}`).join(' vs ')}). It does not block the better source, which stays usable.`, refs: d.values.map((v) => v.url) })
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

/** Runs extraction on several providers at once. Each provider has its own queue, its own worker count and its own minimum gap between calls. A failing provider is covered by the router's normal failover. */
async function extractSpread<R extends { src: Source }>(sources: Source[], extract: (s: Source, prefer: string[]) => Promise<R>, sp: Spread): Promise<{ done: R[]; failed: { src: Source; why: string; err: ManualInputRequired }[] }> {
  const order: string[] = []; for (const p of sp.providers) for (let i = 0; i < (sp.weights?.[p] ?? 1); i++) order.push(p)
  const queues = new Map<string, Source[]>(sp.providers.map((p) => [p, []])); sources.forEach((s, i) => queues.get(order[i % order.length])!.push(s))
  const results = new Map<string, R>(); const errors: unknown[] = []; const last = new Map<string, number>(); const failed: { src: Source; why: string; err: ManualInputRequired }[] = []
  const worker = async (p: string) => {
    const q = queues.get(p)!
    while (q.length && !errors.length) {
      const s = q.shift()!; const gap = sp.gapMs?.[p] ?? 0; const wait = (last.get(p) ?? 0) + gap - Date.now(); last.set(p, Math.max(Date.now(), (last.get(p) ?? 0) + gap))
      if (wait > 0) await new Promise((r) => setTimeout(r, wait))
      try { results.set(s.id, await extract(s, [p])) } catch (e) { if (e instanceof ManualInputRequired) { failed.push({ src: s, why: e.reason, err: e }); continue } errors.push(e); return }
    }
  }
  await Promise.all(sp.providers.flatMap((p) => Array.from({ length: sp.workers?.[p] ?? 1 }, () => worker(p))))
  if (errors.length) throw errors[0]
  // One page the models could not read must not end the whole run; if NO page could be read, hand over to manual mode.
  if (!results.size && failed.length) throw failed[0].err
  return { done: sources.filter((s) => results.has(s.id)).map((s) => results.get(s.id)!), failed }
}

/** Domains of one publisher count as one origin. */
const DOMAIN_ALIAS: Record<string, string> = { 'bbc.co.uk': 'bbc.com', 'bbci.co.uk': 'bbc.com', 'theguardian.com': 'guardian.co.uk', 'nyt.com': 'nytimes.com', 'wikiwand.com': 'wikipedia.org' }
const canonDomain = (d: string) => DOMAIN_ALIAS[d] ?? d
function groupOrigins(sources: Source[]) {
  const parent = sources.map((_, i) => i); const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  const sh = sources.map((s) => shingles(s.text))
  for (let i = 0; i < sources.length; i++) for (let j = i + 1; j < sources.length; j++) {
    if (canonDomain(sources[i].domain) === canonDomain(sources[j].domain) || (sources[i].wiki && sources[j].wiki) || overlap(sh[i], sh[j]) >= 0.4) parent[find(j)] = find(i)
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
      if (onlyI.length && onlyJ.length) { disputed = true }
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
// counts of things: "109 of the 189 safe deposit boxes" vs "123 of the 160 boxes" is a conflict even though neither is money or a date
const COUNT_METRICS: [string, RegExp][] = [
  ['boxes', /\b(?:safe[- ]?deposit |lock |deposit |safety[- ]deposit )?boxes\b/g], ['employees', /\b(?:employees|staff|workers|employed)\b/g], ['victims', /\bvictims\b/g],
  ['stores', /\b(?:stores|shops|branches|locations)\b/g], ['members', /\bmembers\b/g], ['suspects', /\bsuspects\b/g],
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
    if (f.value.t !== 'money' && f.value.t !== 'date' && !(f.value.t === 'num' && f.value.v >= 10 && f.value.v < 1e7)) continue
    if (!av.some((a) => sameValue(a, f.value))) continue // only the values the claim is actually about
    const hit = metricFor(c.quote, f, f.value.t === 'money' ? MONEY_METRICS : f.value.t === 'num' ? COUNT_METRICS : DATE_METRICS); if (!hit) continue
    // "109 of the 189 boxes": the first number is how many were opened, the second how many there were. They are different measures and never compete.
    if (f.value.t === 'num' && hit.m === 'boxes') { const before = c.quote.slice(Math.max(0, f.pos - 40), f.pos).toLowerCase(); const after = c.quote.slice(f.end, f.end + 12).toLowerCase(); hit.m = /^\s*(?:of|out of)\b/.test(after) || /\b(opened|open|forced|cracked|emptied|removed|broke|tore|looted|rifled|stole|raided)\b[^.\d]{0,30}$/.test(before) ? 'boxes opened' : 'boxes in the vault' }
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
