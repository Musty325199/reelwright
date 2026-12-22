// LABELLED FIXTURES for the fact-engine rules. Every company, page and number below is FICTIONAL test data (Brindle Optics does not exist).
// Each describe block pins one rule that a live run showed was missing (Kodak run, 2026-12-22).
import { describe, expect, it } from 'vitest'
import { MemoryStore, Router, checkScript, classifySource, newCache, makeAsk, primaryQueries, runResearch, type Adapter, type FactsTable, type SearchHit } from '../src'

/** unique filler per page (identical filler would make the pages look like copies of one origin, which is itself a rule) */
const padFor = (seed: string) => { let x = [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7); const w: string[] = []; for (let i = 0; i < 140; i++) { x = (x * 1664525 + 1013904223) >>> 0; w.push(x.toString(36).slice(0, 6)) } return ' ' + w.join(' ') }
interface P { url: string; quote: string; claim?: string; anchors: string[]; topic?: string; extra?: string }
const ctx = { fetch: (async () => { throw new Error('offline fixture') }) as unknown as typeof fetch, env: {}, now: () => 0 }

/** Runs the real research code on pre-filled pages and pre-filled model answers (no provider is called). */
async function run(pages: P[], o: { maxSources?: number; search?: Adapter; primaryQueries?: boolean; hits?: string[] } = {}): Promise<FactsTable> {
  const router = new Router(o.search ? { search: [o.search] } : {}, { store: new MemoryStore(), ctx }); const cache = newCache()
  cache.hits = (o.hits ?? pages.map((p) => p.url)).map((url) => ({ title: url, url, snippet: '' }))
  for (const p of pages) {
    cache.pages[p.url] = { url: p.url, text: p.quote + (p.extra ?? '') + padFor(p.url) }
    cache.answers[`claims:${p.url}`] = { claims: [{ claim: p.claim ?? p.quote, topic: p.topic, anchors: p.anchors, quote: p.quote, sourceId: 'x' }], people: [] }
  }
  if (o.search) cache.hits = undefined
  return runResearch(router, makeAsk(router, cache), cache, { topic: 'Brindle Optics collapse', fixture: true, primaryQueries: o.primaryQueries, maxSources: o.maxSources ?? 8 })
}
const q = (assets: string, who = 'Brindle Optics') => `${who} filed for protection on March 3, 2021 with ${assets} in assets.`

describe('RULE 1: disputes by entity + metric, not by the model\'s wording of the topic', () => {
  const pages: P[] = [
    { url: 'https://www.reuters.com/a', quote: q('$6.24 billion'), anchors: ['$6.24 billion'], topic: 'balance sheet' },
    { url: 'https://www.bbc.com/b', quote: q('$5.1 billion'), anchors: ['$5.1 billion'], topic: 'size of total holdings' },
  ]
  it('different values for the same entity and metric are DISPUTED even though the model named the topic differently', async () => {
    const t = await run(pages); expect(t.disputes).toHaveLength(1)
    const d = t.disputes[0]; expect(d.metric).toBe('assets'); expect(d.entity).toBe('Brindle'); expect(d.values.map((v) => v.display).sort()).toEqual(['$5.1 billion', '$6.24 billion'])
    expect(d.values.flatMap((v) => v.sources.map((s) => s.domain)).sort()).toEqual(['bbc.com', 'reuters.com'])
    expect(t.facts.map((f) => f.status)).toEqual(['disputed', 'disputed']); expect(t.risks.some((r) => r.kind === 'disputed' && r.message.includes('$6.24 billion') && r.message.includes('$5.1 billion'))).toBe(true)
  })
  it('the script check blocks stating either value as fact, and allows "sources differ: X says A, Y says B"', async () => {
    const t = await run(pages); const ids = t.facts.map((f) => f.id)
    const bad = checkScript([{ text: 'Brindle Optics had $6.24 billion in assets.', factIds: [ids[0]], kind: 'claim' }], t)
    expect(bad.errors.map((e) => e.rule)).toContain('disputed_fact')
    const ok = checkScript([{ text: 'Sources differ: reuters.com says $6.24 billion in assets, bbc.com says $5.1 billion.', factIds: ids, kind: 'claim' }], t)
    expect(ok.errors.filter((e) => e.rule === 'disputed_fact')).toEqual([])
    const oneSided = checkScript([{ text: 'Sources differ, and reuters.com says $6.24 billion in assets.', factIds: ids, kind: 'claim' }], t)
    expect(oneSided.errors.map((e) => e.rule)).toContain('disputed_fact') // both values are required
  })
  it('a different entity is not a dispute', async () => {
    const t = await run([pages[0], { url: 'https://www.bbc.com/b', quote: q('$5.1 billion', 'Marlow Lenses'), anchors: ['$5.1 billion'] }]); expect(t.disputes).toHaveLength(0)
  })
  it('a different period is not a dispute', async () => {
    const t = await run([pages[0], { url: 'https://www.bbc.com/b', quote: 'In 2015 Brindle Optics reported $5.1 billion in assets.', anchors: ['$5.1 billion'] }]); expect(t.disputes).toHaveLength(0)
  })
  it('a list of amounts in one sentence does not invent a dispute (unfunded pension liabilities are not total liabilities)', async () => {
    const t = await run([
      { url: 'https://www.reuters.com/a', quote: 'Brindle Optics had $6.75 billion in total liabilities in 2021.', anchors: ['$6.75 billion'] },
      { url: 'https://www.bbc.com/b', quote: 'Brindle Optics entered 2021 with $2.2 billion in total debt, including $1.1 billion in notes and $650 million in unfunded pension liabilities.', anchors: ['$2.2 billion', '$1.1 billion', '$650 million'] },
    ]); expect(t.disputes).toHaveLength(0)
  })
  it('dates: same day in two notations agree, different days dispute', async () => {
    const same = await run([{ url: 'https://www.reuters.com/a', quote: 'Brindle Optics filed on January 19, 2012.', anchors: ['January 19, 2012'] }, { url: 'https://www.bbc.com/b', quote: 'Brindle Optics filed on 19 January 2012.', anchors: ['19 January 2012'] }])
    expect(same.disputes).toHaveLength(0)
    const diff = await run([{ url: 'https://www.reuters.com/a', quote: 'Brindle Optics filed on January 19, 2012.', anchors: ['January 19, 2012'] }, { url: 'https://www.bbc.com/b', quote: 'Brindle Optics filed on 18 January 2012.', anchors: ['18 January 2012'] }])
    expect(diff.disputes).toHaveLength(1); expect(diff.disputes[0].metric).toBe('filing date')
  })
})

describe('RULE 1b: a low-quality source never creates a blocking dispute against a better source', () => {
  const good: P = { url: 'https://www.reuters.com/a', quote: q('$6.24 billion'), anchors: ['$6.24 billion'] }
  const low: P = { url: 'https://frameandfocal.com/b', quote: q('$5.1 billion'), anchors: ['$5.1 billion'] }
  it('the better fact stays usable and carries "contradicted by a low-quality source: X says A"', async () => {
    const t = await run([good, low]); const f = t.facts.find((x) => x.anchors[0] === '$6.24 billion')!
    expect(f.status).toBe('single_source'); expect(f.contradictedBy?.[0]).toBe('Contradicted by a low-quality source: frameandfocal.com says $5.1 billion.')
    expect(t.disputes).toHaveLength(1); expect(t.disputes[0].blocking).toBe(false); expect(t.risks.some((r) => r.kind === 'disputed')).toBe(false)
    expect(t.facts.find((x) => x.anchors[0] === '$5.1 billion')!.status).toBe('low_quality')
    const r = checkScript([{ text: 'Brindle Optics had $6.24 billion in assets, reported by reuters.com.', factIds: [f.id], kind: 'claim' }], t); expect(r.errors.filter((e) => e.rule === 'disputed_fact')).toEqual([])
  })
  it('two sources that are NOT low quality still block', async () => {
    const t = await run([good, { url: 'https://www.bbc.com/b', quote: q('$5.1 billion'), anchors: ['$5.1 billion'] }]); expect(t.disputes[0].blocking).toBe(true); expect(t.facts.every((f) => f.status === 'disputed')).toBe(true)
  })
})

describe('RULE 2: numbers, dates and percentages are normalised before merging and confirming', () => {
  const sources: P[] = [
    { url: 'https://www.reuters.com/a', quote: 'Brindle Optics listed $6.75 billion in liabilities.', anchors: ['$6.75 billion'] },
    { url: 'https://www.bbc.com/b', quote: 'The petition showed 6.751 billion dollars in liabilities for Brindle Optics.', anchors: ['6.751 billion dollars'] },
    { url: 'https://www.cnbc.com/c', quote: 'Brindle Optics owed $6,751,000,000 in liabilities.', anchors: ['$6,751,000,000'] },
  ]
  it('three spellings of the same amount become ONE fact, confirmed by three independent origins, original wording kept', async () => {
    const t = await run(sources); expect(t.facts).toHaveLength(1); const f = t.facts[0]
    expect(f.status).toBe('confirmed'); expect(new Set(f.support.filter((s) => s.counts).map((s) => s.group)).size).toBe(3); expect(f.anchors).toEqual(['$6.75 billion']); expect(f.quote).toContain('$6.75 billion'); expect(t.disputes).toHaveLength(0)
  })
  it('values that truly differ are NOT merged and not confirmed by each other', async () => {
    const t = await run([sources[0], { url: 'https://www.bbc.com/b', quote: 'The petition showed 6.18 billion dollars in liabilities for Brindle Optics.', anchors: ['6.18 billion dollars'] }])
    expect(t.facts).toHaveLength(2); expect(t.facts.every((f) => f.status !== 'confirmed')).toBe(true); expect(t.disputes).toHaveLength(1)
  })
  it('a percentage written two ways supports the same claim', async () => {
    const t = await run([
      { url: 'https://www.reuters.com/a', quote: 'Brindle Optics saw film sales fall 91% in a decade.', anchors: ['91%'] },
      { url: 'https://www.bbc.com/b', quote: 'Film sales at Brindle Optics fell 91 percent over the decade.', anchors: ['91 percent'] },
    ]); expect(t.facts).toHaveLength(1); expect(t.facts[0].status).toBe('confirmed')
  })
  it('the script check accepts a spelling that matches a cited fact within rounding', async () => {
    const t = await run(sources); const r = checkScript([{ text: 'Brindle Optics owed $6.751 billion in liabilities.', factIds: ['F1'], kind: 'claim' }], t)
    expect(r.errors.filter((e) => e.rule === 'number_not_in_facts')).toEqual([])
    const wrong = checkScript([{ text: 'Brindle Optics owed $7.9 billion in liabilities.', factIds: ['F1'], kind: 'claim' }], t); expect(wrong.errors.map((e) => e.rule)).toContain('number_not_in_facts')
  })
})

describe('RULE 3: source tiers', () => {
  it('classifies primary, major, reference, low and unrated sources (lists are data)', () => {
    const t = (u: string) => classifySource(u).tier
    expect(t('https://www.sec.gov/Archives/edgar/x')).toBe('primary'); expect(t('https://www.uscourts.gov/case')).toBe('primary'); expect(t('https://ir.brindle.example/news')).toBe('primary')
    expect(t('https://brindle.example/investor-relations/q4')).toBe('primary'); expect(t('https://www.businesswire.com/news/1')).toBe('primary')
    expect(t('https://www.reuters.com/x')).toBe('major'); expect(t('https://en.wikipedia.org/wiki/X')).toBe('reference')
    expect(t('https://frameandfocal.com/post/x')).toBe('low'); expect(t('https://www.reddit.com/r/x')).toBe('low'); expect(t('https://some-blog.example/x')).toBe('unrated')
    expect(classifySource('https://some-blog.example/x', { 'some-blog.example': 'low' }).tier).toBe('low') // channel override
  })
  const claim = 'Brindle Optics filed for bankruptcy on March 3, 2021.'
  const page = (url: string): P => ({ url, quote: claim, anchors: ['March 3, 2021'] })
  it('two low-quality origins never confirm a fact: it stays visible, labelled, and the script cannot use it', async () => {
    const t = await run([page('https://frameandfocal.com/a'), page('https://www.reddit.com/b')])
    expect(t.facts[0].status).toBe('low_quality'); expect(t.facts[0].tier).toBe('low'); expect(t.sources.every((s) => s.tier === 'low' && !s.counts)).toBe(true)
    expect(t.risks.some((r) => r.kind === 'low_quality')).toBe(true)
    expect(checkScript([{ text: 'Brindle Optics filed on March 3, 2021.', factIds: ['F1'], kind: 'claim' }], t).errors.map((e) => e.rule)).toContain('low_quality_fact')
  })
  it('one good source plus a low-quality copy is a single-source fact, worded "reported by" the good one', async () => {
    const t = await run([page('https://frameandfocal.com/a'), page('https://some-blog.example/b')])
    expect(t.facts[0].status).toBe('single_source'); expect(t.facts[0].reportedBy).toBe('some-blog.example'); expect(t.facts[0].support.find((s) => s.domain === 'frameandfocal.com')!.counts).toBe(false)
  })
  it('a low-quality source is not an independent origin even next to a good one', async () => {
    const t = await run([page('https://www.reuters.com/a'), page('https://frameandfocal.com/b')]); expect(t.facts[0].status).toBe('single_source'); expect(t.facts[0].tier).toBe('major')
  })
  it('two reputable independent sources confirm; every fact carries its tier', async () => {
    const t = await run([page('https://www.reuters.com/a'), page('https://ir.brindle.example/b')]); expect(t.facts[0].status).toBe('confirmed'); expect(t.facts[0].tier).toBe('primary')
  })
  it('primary sources are searched for and read first', async () => {
    const hits = ['https://some-blog.example/1', 'https://frameandfocal.com/2', 'https://ir.brindle.example/3', 'https://www.reuters.com/4']
    const t = await run(hits.map(page), { maxSources: 2, hits }); expect(t.sources.map((s) => s.domain)).toEqual(['brindle.example', 'reuters.com'])
  })
  it('extra queries for filings, court records and official releases run alongside the topic query (and can be switched off)', async () => {
    const seen: string[] = []; const search: Adapter = { id: 's', label: 'S', capability: 'search', envKeys: [], localNoQuota: true, call: async (i: { query: string }) => { seen.push(i.query); return { output: [{ title: 't', url: 'https://www.reuters.com/a', snippet: '' } as SearchHit] } } }
    await run([page('https://www.reuters.com/a')], { search, primaryQueries: true }); expect(seen).toEqual(['Brindle Optics collapse', ...primaryQueries('Brindle Optics collapse'), 'Brindle Optics collapse']) // the last is the one restricted to named major outlets and official domains; expect(seen.some((x) => /SEC filing/.test(x))).toBe(true)
    seen.length = 0; await run([page('https://www.reuters.com/a')], { search, primaryQueries: false }); expect(seen).toHaveLength(1)
  })
})

describe('RULE 4: thin pages never count as an origin', () => {
  it('a 230-character paywall stub is flagged and does not make a fact "confirmed"', async () => {
    const good = { url: 'https://www.reuters.com/a', quote: 'Brindle Optics filed on March 3, 2021.', anchors: ['March 3, 2021'] }
    const router = new Router({}, { store: new MemoryStore(), ctx }); const cache = newCache(); cache.hits = [good.url, 'https://www.bbc.com/stub'].map((url) => ({ title: url, url, snippet: '' }))
    cache.pages[good.url] = { url: good.url, text: good.quote + padFor(good.url) }
    const stubText = 'Brindle Optics filed on March 3, 2021. Subscribe to keep reading this story and get full access to every article on our site today.'; cache.pages['https://www.bbc.com/stub'] = { url: 'https://www.bbc.com/stub', text: stubText }
    cache.answers[`claims:${good.url}`] = { claims: [{ claim: good.quote, anchors: good.anchors, quote: good.quote, sourceId: 'x' }], people: [] }
    cache.answers['claims:https://www.bbc.com/stub'] = { claims: [{ claim: good.quote, anchors: good.anchors, quote: 'Brindle Optics filed on March 3, 2021.', sourceId: 'x' }], people: [] }
    const t = await runResearch(router, makeAsk(router, cache), cache, { topic: 'Brindle Optics', fixture: true, primaryQueries: false })
    expect(stubText.length).toBeLessThan(500); const stub = t.sources.find((s) => s.url.endsWith('/stub'))!
    expect(stub.thin).toBe(true); expect(stub.counts).toBe(false); expect(t.facts[0].status).toBe('single_source'); expect(t.risks.some((r) => r.kind === 'thin_page')).toBe(true)
  })
})

describe('RULE 5: extraction calls are spread across model providers', () => {
  const quote = 'Brindle Optics filed on March 3, 2021.'
  const llm = (id: string, log: string[], fail = false): Adapter => ({ id, label: id, capability: 'llm', envKeys: [], localNoQuota: true, call: async (i: { prompt: string }) => {
    if (fail) throw new (await import('../src')).ProviderError('rate_limit', 'tokens per minute', {})
    log.push(`${id}:${i.prompt.match(/URL: (\S+)/)![1].split('/').pop()}`)
    return { output: { text: JSON.stringify({ claims: [{ claim: quote, anchors: ['March 3, 2021'], quote, sourceId: 'x' }], people: [] }) } } } })
  async function go(adapters: Adapter[], spread: { providers: string[]; weights?: Record<string, number> }) {
    const router = new Router({ llm: adapters }, { store: new MemoryStore(), ctx }); const cache = newCache()
    const urls = ['a', 'b', 'c', 'd', 'e', 'f'].map((x) => `https://www.reuters.com/${x}`)
    cache.hits = urls.map((url) => ({ title: url, url, snippet: '' })); for (const u of urls) cache.pages[u] = { url: u, text: quote + padFor(u) }
    return runResearch(router, makeAsk(router, cache), cache, { topic: 'Brindle Optics', fixture: true, primaryQueries: false, spread })
  }
  it('each provider gets its share of the pages (weights respected)', async () => {
    const log: string[] = []; const t = await go([llm('gem', log), llm('g1', log), llm('g2', log)], { providers: ['gem', 'g1', 'g2'], weights: { gem: 2 } })
    expect(t.sources).toHaveLength(6); const by = (p: string) => log.filter((x) => x.startsWith(p + ':')).length
    expect([by('gem'), by('g1'), by('g2')]).toEqual([4, 1, 1])
  })
  it('a lane whose provider is rate limited is covered by the next provider; no page is lost', async () => {
    const log: string[] = []; const t = await go([llm('gem', log, true), llm('g1', log)], { providers: ['gem', 'g1'] })
    expect(t.sources).toHaveLength(6); expect(log.filter((x) => x.startsWith('g1:'))).toHaveLength(6); expect(t.facts.length).toBeGreaterThan(0)
  })
})
