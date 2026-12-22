/**
 * OFFLINE replay of a saved live run (core/runs/live1.json): rebuilds the research cache (pages + the model's extracted claims) and runs the CURRENT
 * verification code on it. No provider is called (the fetch below throws and counts), so no quota is spent. Run: npm run replay
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createRouter, MemoryStore, makeAsk, newCache, runResearch, TIER_LABEL, type FactsTable } from '../src/index'

const saved = JSON.parse(readFileSync(resolve(process.cwd(), 'runs', process.argv[2] ?? 'live1.json'), 'utf8')) as { topic: string; table: FactsTable; cache?: { hits: any[]; pages: Record<string, any>; answers: Record<string, unknown> } }
let calls = 0
const router = createRouter({ store: new MemoryStore(), ctx: { fetch: (async () => { calls++; throw new Error('offline replay: no network allowed') }) as unknown as typeof fetch, env: {}, now: () => Date.now() } })
const cache = newCache()
cache.hits = saved.table.sources.map((s) => ({ title: s.title ?? '', url: s.url, snippet: '' }))
for (const s of saved.table.sources) if (s.kind === 'page') cache.pages[s.url] = { url: s.url, title: s.title, text: s.text }
for (const s of saved.table.sources) cache.answers[`claims:${s.url}`] = { claims: saved.table.facts.filter((f) => f.sourceId === s.id).map((f) => ({ claim: f.claim, topic: f.topic, anchors: f.anchors, quote: f.quote, sourceId: s.id })), people: [] }

if (saved.cache) { cache.hits = saved.cache.hits; cache.pages = saved.cache.pages; cache.answers = saved.cache.answers as typeof cache.answers } // newer runs keep the raw model answers: replay those exactly
for (const u of [...Object.keys(cache.pages), ...cache.hits.map((h) => h.url)]) if (!(`claims:${u}` in cache.answers)) cache.answers[`claims:${u}`] = { claims: [], people: [] } as never // pages the live run never extracted from: nothing to replay
const t = await runResearch(router, makeAsk(router, cache, { manual: false }), cache, { topic: saved.topic, primaryQueries: false, maxSources: Number(process.env.MAXSRC ?? 20) })
const by = (st: string) => t.facts.filter((f) => f.status === st).length
console.log(`provider calls made: ${calls}`)
console.log(`sources: ${t.sources.length}  (${t.sources.map((s) => `${s.id} ${s.domain} [${TIER_LABEL[s.tier]}${s.thin ? ', thin ' + s.text.length + ' chars' : ''}${s.counts ? '' : ', NOT counted'}]`).join('; ')})`)
const tiers: Record<string, number> = {}; for (const x of t.sources.filter((z) => z.counts)) tiers[TIER_LABEL[x.tier]] = (tiers[TIER_LABEL[x.tier]] ?? 0) + 1
console.log(`counted pages by tier: ${JSON.stringify(tiers)}; origins: ${new Set(t.sources.filter((z) => z.counts).map((z) => z.group)).size}`)
console.log(`facts: ${t.facts.length}  confirmed ${by('confirmed')}  disputed ${by('disputed')}  single-source ${by('single_source')}  low-quality-only ${by('low_quality')}  unverified ${by('unverified')}`)
console.log(`\nDISPUTES (${t.disputes.length})`)
for (const d of t.disputes) { console.log(`  ${d.topic}${d.period ? ' [' + d.period + ']' : ''}`); for (const v of d.values) console.log(`    ${v.display}  <- ${v.sources.map((s) => `${s.domain} (${TIER_LABEL[s.tier]})`).join(', ')}`) }
console.log('\nFACTS')
for (const f of t.facts) console.log(`${f.id} ${f.status.toUpperCase().padEnd(13)} ${TIER_LABEL[f.tier].padEnd(14)} ${f.claim.slice(0, 80)}  | ${f.anchors.join(' / ').slice(0, 50)}  <- ${f.support.filter((s) => s.counts).map((s) => s.domain).join(', ') || 'no counted source'}`)
console.log('\nRISKS (non-single-source)'); for (const r of t.risks.filter((x) => x.kind !== 'single_source')) console.log(`  [${r.kind}] ${r.message.slice(0, 170)}`)
