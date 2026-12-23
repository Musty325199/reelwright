// Hook rule: a long-form video opens on its strongest VERIFIED moment. Fixture facts only (fictional companies).
import { describe, expect, it } from 'vitest'
import { MemoryStore, Router, STARTER_PRESETS, buildScript, makeAsk, newCache, runResearch, strongestMoments, generatePackaging, hookProblems, pickHook, openOnHook, verified, momentScore, GENERIC_OPENER, type Fact, type FactsTable } from '../src'
import { BUSINESS, ctx, fixtureChains } from '../fixtures/phase3'

const biz = STARTER_PRESETS.find((p) => p.id === 'starter-business-collapse')!
async function setup() { const router = new Router(fixtureChains(BUSINESS), { store: new MemoryStore(), ctx: ctx() }); const cache = newCache(); const ask = makeAsk(router, cache, {}); const table = await runResearch(router, ask, cache, { topic: BUSINESS.topic, fixture: true, publishers: BUSINESS.publishers }); return { ask, table } }
const fact = (o: Partial<Fact>): Fact => ({ id: 'F1', claim: 'The company filed for bankruptcy in 2009 with $4 billion in debt.', anchors: [], quote: 'The company filed for bankruptcy in 2009 with $4 billion in debt.', sourceId: 's', url: 'https://x', reportedBy: 'x', status: 'confirmed', support: [], issues: [], tier: 'A' as never, ...o }) as Fact

describe('verified moments', () => {
  it('H1 only confirmed facts and primary documents count; single-source, disputed, unverified, metadata and allegations never do', () => {
    expect(verified(fact({}))).toBe(true); expect(verified(fact({ status: 'primary_document' }))).toBe(true)
    for (const bad of [fact({ status: 'single_source' }), fact({ status: 'disputed' }), fact({ status: 'unverified' }), fact({ metadata: true }), fact({ allegation: true }), fact({ status: 'primary_document', docAllegation: true })]) expect(verified(bad)).toBe(false)
  })
  it('H2 a figure, an outcome and a date rank a fact higher, a court outcome above an agency statement above a company filing, and the reasons are said', () => {
    const plain = momentScore(fact({ claim: 'The company had a store in Ohio.', quote: '' })); const strong = momentScore(fact({}))
    expect(strong.score).toBeGreaterThan(plain.score); expect(strong.why.join(' ')).toMatch(/figure/); expect(strong.why.join(' ')).toMatch(/outcome/); expect(strong.why.join(' ')).toMatch(/date/)
    const k = (docKind: Fact['docKind']) => momentScore(fact({ status: 'primary_document', docKind })).score; expect(k('court_outcome')).toBeGreaterThan(k('agency')); expect(k('agency')).toBeGreaterThan(k('company_filing'))
  })
  it('H3 the ranking is the same every time and never includes an unverified fact', async () => {
    const { table } = await setup(); const a = strongestMoments(table, 5), b = strongestMoments(table, 5); expect(a).toEqual(b); expect(a.length).toBeGreaterThan(0)
    for (const m of a) expect(verified(table.facts.find((f) => f.id === m.factId)!)).toBe(true); for (let i = 1; i < a.length; i++) expect(a[i - 1].score).toBeGreaterThanOrEqual(a[i].score)
  })
})

describe('the opening of a long-form script', () => {
  it('H4 an opening that greets, asks or announces is flagged, whatever it cites', () => {
    for (const t of ['Welcome back to the channel.', 'In this video we look at a bankruptcy.', 'Have you ever wondered why stores close?', 'Did you know a chain once had 9,000 stores?', 'Today we are covering a collapse.']) expect(GENERIC_OPENER.test(t), t).toBe(true)
    expect(GENERIC_OPENER.test('In 2009 the company filed for bankruptcy.')).toBe(false)
  })
  it('H5 hookProblems: not first, generic, not verified, verified but not top-three each give their own warning', async () => {
    const { table } = await setup(); const top = strongestMoments(table, 3)[0].factId; const weak = table.facts.find((f) => f.status === 'single_source')!.id
    const ok = [{ text: 'In 2009 it filed for bankruptcy.', factIds: [top], kind: 'claim' as const, beat: 'hook' }, { text: 'Next.', factIds: [], kind: 'framing' as const, beat: 'promise' }]
    expect(hookProblems(ok, table)).toEqual([])
    expect(hookProblems([ok[1], ok[0]], table).map((p) => p.rule)).toContain('hook_not_first')
    expect(hookProblems([{ ...ok[0], text: 'Welcome back everyone.' }], table).map((p) => p.rule)).toContain('generic_opener')
    expect(hookProblems([{ ...ok[0], factIds: [weak] }], table).map((p) => p.rule)).toContain('hook_not_verified')
    const lower = strongestMoments(table, 100).slice(3).at(-1); if (lower) expect(hookProblems([{ ...ok[0], factIds: [lower.factId] }], table).map((p) => p.rule)).toContain('hook_not_strongest')
  })
  it('H6 pickHook takes the option built on the highest-ranked moment, skips options that failed checks, and openOnHook puts it first', () => {
    const table = { topic: 't', facts: [fact({ id: 'F1', claim: 'The company had a store in Ohio.', quote: '' }), fact({ id: 'F2' })], people: [], disputes: [] } as unknown as FactsTable; const lo = 'F1', hi = 'F2'
    const hooks = [{ text: 'A.', factIds: [lo], ok: true }, { text: 'B.', factIds: [hi], ok: true }, { text: 'C.', factIds: [hi], ok: false }]
    expect(pickHook(hooks, table)!.hook.text).toBe('B.'); expect(pickHook([{ text: 'x', factIds: [hi], ok: false }], table)).toBeNull(); expect(pickHook([{ text: 'Welcome back.', factIds: [hi], ok: true }], table)).toBeNull()
    const s = openOnHook([{ text: 'Old hook.', factIds: [], kind: 'framing', beat: 'hook' }, { text: 'Promise.', factIds: [], kind: 'framing', beat: 'promise' }], { text: 'B.', factIds: [hi] }); expect(s.map((x) => x.text)).toEqual(['B.', 'Promise.'])
  })
  it('H7 buildScript for long form opens on a verified moment and records which one; the opening raises no hook warning', async () => {
    const { ask, table } = await setup(); const d = await buildScript(ask, table, biz, 'long')
    expect(d.sentences[0].beat).toBe('hook'); expect(d.sentences.filter((s) => s.beat === 'hook')).toHaveLength(1); expect(d.structure.hookMoment).toBeTruthy(); expect(verified(table.facts.find((f) => f.id === d.sentences[0].factIds[0])!)).toBe(true)
    expect(d.structure.warnings.filter((w) => /^hook_|generic_opener/.test(w.rule))).toEqual([]); expect(d.check.ok).toBe(true)
  })
  it('H8 packaging hooks for long form must rest on a verified fact: a hook on a single-source fact is not ok, and a short is not held to it', async () => {
    const { table } = await setup(); const weak = table.facts.find((f) => f.status === 'single_source')!; const conf = table.facts.find((f) => f.status === 'confirmed')!
    const reply = { hooks: [0, 1, 2].map(() => ({ text: `${weak.claim.replace(/\.$/, '')}, reported by ${weak.reportedBy}.`, factIds: [weak.id] })), titles: [0, 1, 2].map((i) => ({ text: ['Record A', 'Record B', 'Record C'][i], factIds: [conf.id], promise: 'p' })) }
    const ask = (async () => reply) as never
    const long = await generatePackaging(ask, table, biz, 'long'); expect(long.hooks.every((h) => !h.ok)).toBe(true); expect(long.hooks[0].problems.map((p) => p.rule)).toContain('hook_not_verified')
    const short = await generatePackaging(ask, table, biz, 'short'); expect(short.hooks.every((h) => h.problems.every((p) => p.rule !== 'hook_not_verified'))).toBe(true)
  })
})
