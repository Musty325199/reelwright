import { AllProvidersExhausted, NoProviderConfigured, type Router } from './router'
import { buildManualRequest, type ManualRequest } from './manual'
import { parseModelJson, SCHEMAS, type SchemaName } from './schemas'
import { supports, includesLiteral, norm, numbersIn, overlap, registrableDomain, shingles } from './text'
import type { FetchOut, LlmIn, SearchHit } from './types'

export type FactStatus = 'confirmed' | 'single_source' | 'unverified'
export interface Source { id: string; url: string; title?: string; text: string; kind: 'page' | 'snippet'; domain: string; group: string; fixture?: boolean; thin?: boolean }
export interface Support { sourceId: string; url: string; domain: string; group: string }
export interface Fact {
  id: string; claim: string; topic?: string; anchors: string[]; quote: string
  sourceId: string; url: string; reportedBy: string; status: FactStatus
  support: Support[]; issues: string[]; fixture?: boolean
}
export type LegalStatus = 'convicted' | 'acquitted' | 'charged' | 'unconvicted' | 'unknown'
export interface Person { name: string; role: string; legalStatus: LegalStatus; quote: string; sourceId: string }
export interface Rejected { claim: string; sourceId: string; reason: string }
export interface Risk { kind: 'disputed' | 'missing_source' | 'unverified' | 'single_source' | 'syndicated' | 'thin_page' | 'rejected_claims' | 'fixture'; message: string; refs?: string[] }
export interface FactsTable { topic: string; fixture: boolean; sources: Source[]; facts: Fact[]; people: Person[]; rejected: Rejected[]; fetchFailures: { url: string; reason: string }[]; disputes: { topic: string; values: { anchors: string[]; url: string; quote: string }[] }[]; risks: Risk[] }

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

export interface ResearchOptions { topic: string; urls?: string[]; maxSources?: number; fixture?: boolean; publishers?: Record<string, string>; jobId?: string; maxChars?: number }

const EXTRACT_SYSTEM = 'You extract checkable claims from ONE web page. Copy quotes exactly. Never add facts, numbers, names or sources that are not in the page text. If unsure, omit the claim.'
const claimPrompt = (src: Source, topic: string, max: number) => `Topic: ${topic}\nsourceId: ${src.id}\nURL: ${src.url}\n\nExtract up to 8 specific factual claims relevant to the topic from the PAGE TEXT below. For each claim give:\n- claim: one plain sentence\n- topic: a short key naming what the number/date is about (e.g. "sale price")\n- anchors: the exact strings (numbers, dates, key names) that appear in your quote\n- quote: ONE sentence copied word for word from the page\n- sourceId: "${src.id}"\nKeep every string short. Also list in "people" (at most 6) every named person with their role and legal status as stated on the page (convicted only if the page says convicted/found guilty/sentenced), each with the quote.\n\nPAGE TEXT\n"""\n${src.text.slice(0, max)}\n"""`

export async function runResearch(router: Router, ask: Ask, cache: ResearchCache, o: ResearchOptions): Promise<FactsTable> {
  const maxSources = o.maxSources ?? 6; const jobId = o.jobId
  // 1 search
  if (!cache.hits) { const r = await router.run<unknown, SearchHit[]>('search', { query: o.topic, urls: o.urls, max: maxSources + 2 }, { jobId }); cache.hits = r.output }
  // Studio rule: never read YouTube pages (no scraping YouTube). Dropped before any fetch.
  const hits = [...new Map(cache.hits.filter((h) => !BLOCKED_HOSTS.test(registrableDomain(h.url))).map((h) => [h.url, h])).values()].slice(0, maxSources)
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
      if (h.snippet && h.snippet.length >= 40) sources.push({ id: `S${sources.length + 1}`, url: h.url, title: h.title, text: h.snippet, kind: 'snippet', domain: registrableDomain(h.url), group: '', fixture: o.fixture })
    } else sources.push({ id: `S${sources.length + 1}`, url: h.url, title: p.title ?? h.title, text: p.text, kind: 'page', domain: registrableDomain(h.url), group: '', fixture: o.fixture, thin: p.text.length < 500 })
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
  const byKey = new Map<string, Fact>(); const facts: Fact[] = []
  for (const { src, c } of cands) {
    const key = [...c.anchors].map(norm).sort().join('|'); const existing = byKey.get(key)
    const support = sources.filter((s) => s.id === src.id || (s.kind === 'page' && supports(s.text, c.claim, c.anchors))).map((s) => ({ sourceId: s.id, url: s.url, domain: s.domain, group: s.group }))
    if (existing) { for (const sp of support) if (!existing.support.some((x) => x.sourceId === sp.sourceId)) existing.support.push(sp); continue }
    const f: Fact = { id: `F${facts.length + 1}`, claim: c.claim, topic: c.topic, anchors: c.anchors, quote: c.quote, sourceId: src.id, url: src.url, reportedBy: label(src), status: 'unverified', support, issues: [], fixture: o.fixture }
    byKey.set(key, f); facts.push(f)
  }
  for (const f of facts) {
    const src = sources.find((s) => s.id === f.sourceId)!; const groups = new Set(f.support.map((s) => s.group))
    if (src.kind === 'snippet') { f.status = 'unverified'; f.issues.push('Only a search snippet: the page could not be fetched.') }
    else if (groups.size >= 2) f.status = 'confirmed'
    else { f.status = 'single_source'; if (src.thin) f.issues.push('Source page text is very short (paywall or partial page).') }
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
  const disputes = findDisputes(cands, sources)
  const risks: Risk[] = []
  if (o.fixture) risks.push({ kind: 'fixture', message: 'FIXTURE DATA: recorded fictional pages used to test the pipeline. Nothing here is a real fact.' })
  for (const d of disputes) risks.push({ kind: 'disputed', message: `Sources disagree on "${d.topic}": ${d.values.map((v) => v.anchors.join(' / ')).join(' vs ')}`, refs: d.values.map((v) => v.url) })
  for (const f of fetchFailures) risks.push({ kind: 'missing_source', message: `Could not fetch ${f.url}: ${f.reason}`, refs: [f.url] })
  for (const s of sources.filter((x) => x.thin && x.kind === 'page')) risks.push({ kind: 'thin_page', message: `${s.url} returned very little text; claims from it are weak.`, refs: [s.url] })
  const groups = new Map<string, Source[]>(); for (const s of sources) groups.set(s.group, [...(groups.get(s.group) ?? []), s])
  for (const g of groups.values()) if (g.length > 1) risks.push({ kind: 'syndicated', message: `These pages share one origin (same site or syndicated copy) and count as ONE source: ${g.map((s) => s.url).join(', ')}`, refs: g.map((s) => s.url) })
  for (const f of facts) {
    if (f.status === 'single_source') risks.push({ kind: 'single_source', message: `${f.id} rests on one source (${f.reportedBy}); the script must say "reported by".`, refs: [f.id] })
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
function findDisputes(cands: { src: Source; c: { topic?: string; anchors: string[]; quote: string } }[], sources: Source[]) {
  const by = new Map<string, typeof cands>(); for (const x of cands) if (x.c.topic) by.set(norm(x.c.topic), [...(by.get(norm(x.c.topic)) ?? []), x])
  const out: FactsTable['disputes'] = []
  for (const [topic, list] of by) {
    const groups = [...new Set(list.map((x) => x.src.group))]; if (groups.length < 2) continue
    const text = (g: string) => sources.filter((s) => s.group === g && s.kind === 'page').map((s) => s.text).join(' ')
    const tok = (g: string) => [...new Set(list.filter((x) => x.src.group === g).flatMap((x) => x.c.anchors.flatMap((a) => numbersIn(a))))]
    let disputed = false
    for (let i = 0; i < groups.length && !disputed; i++) for (let j = i + 1; j < groups.length && !disputed; j++) {
      const onlyI = tok(groups[i]).filter((t) => !includesLiteral(text(groups[j]), t)); const onlyJ = tok(groups[j]).filter((t) => !includesLiteral(text(groups[i]), t))
      if (onlyI.length && onlyJ.length) disputed = true
    }
    if (disputed) out.push({ topic, values: list.map((x) => ({ anchors: x.c.anchors, url: x.src.url, quote: x.c.quote })) })
  }
  return out
}
