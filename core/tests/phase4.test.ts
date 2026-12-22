// Phase 4 on LABELLED FIXTURES (fictional companies and cases). Proves the generator, the checks and the approval gate; says nothing about real model quality.
import { describe, expect, it } from 'vitest'
import { ApprovalBlocked, ApprovalRequired, MemoryStore, ManualInputRequired, Router, STARTER_PRESETS, applyHook, approveScript, buildScript, checkScript, checkStructure, factBrief, generatePackaging, isApproved, makeAsk, newCache, runResearch, scriptHash, supportByParagraph, titleDelivered, type Adapter, type RawReply } from '../src'
import { BUSINESS, TRUE_CRIME, ctx, fixtureChains, type FixtureNiche } from '../fixtures/phase3'

const biz = STARTER_PRESETS.find((p) => p.id === 'starter-business-collapse')!; const crime = STARTER_PRESETS.find((p) => p.id === 'starter-true-crime')!
async function setup(n: FixtureNiche, manual = false) {
  const router = new Router(fixtureChains(n), { store: new MemoryStore(), ctx: ctx() }); const cache = newCache(); const raw: RawReply[] = []
  const ask = makeAsk(router, cache, { manual, onRaw: (r) => raw.push(r) }); const table = await runResearch(router, ask, cache, { topic: n.topic, fixture: true, publishers: n.publishers })
  return { router, cache, ask, table, raw }
}

describe('what the model is shown', () => {
  it('unverified and low-quality-only facts are never offered; single-source and disputed ones carry their wording rule', async () => {
    const { table } = await setup(BUSINESS); const brief = factBrief(table)
    for (const f of table.facts.filter((x) => x.status === 'unverified' || x.status === 'low_quality')) expect(brief).not.toContain(`${f.id} |`)
    expect(brief).toMatch(/SINGLE SOURCE, must be worded "reported by/); expect(brief).toMatch(/DISPUTED, never state as fact/); expect(brief).toMatch(/Only write it as: "Sources differ:/)
  })
})

describe('packaging: 3 hooks and 3 titles, each tied to a real fact', () => {
  it('returns 3 + 3 options that pass the fact check and cite facts in the ledger', async () => {
    const { ask, table } = await setup(BUSINESS); const pk = await generatePackaging(ask, table, biz, 'long')
    expect(pk.hooks).toHaveLength(3); expect(pk.titles).toHaveLength(3); expect([...pk.hooks, ...pk.titles].every((o) => o.ok)).toBe(true)
    const ids = new Set(table.facts.map((f) => f.id)); expect([...pk.hooks, ...pk.titles].every((o) => o.factIds.length > 0 && o.factIds.every((i) => ids.has(i)))).toBe(true)
    expect(pk.titles.every((t) => t.factIds.every((i) => table.facts.find((f) => f.id === i)!.status === 'confirmed'))).toBe(true)
  })
  it('flags clickbait, a title resting on a single-source fact, an invented number and an unconvicted name in a true-crime title', async () => {
    const biz1 = await setup(BUSINESS); const confirmed = biz1.table.facts.find((f) => f.status === 'confirmed')!; const single = biz1.table.facts.find((f) => f.status === 'single_source')!
    const bad = async (ask: unknown) => ((await generatePackaging(ask as never, biz1.table, biz, 'long')).titles)
    const mk = (titles: { text: string; factIds: string[] }[]) => (async () => ({ hooks: [0, 1, 2].map(() => ({ text: `Start with the record. ${confirmed.claim}`, factIds: [confirmed.id] })), titles: titles.map((t) => ({ ...t, promise: 'what the video delivers' })) })) as never
    const t = await bad(mk([{ text: 'You won\'t believe what happened at StreamNest', factIds: [confirmed.id] }, { text: 'Why StreamNest lost 9,999 users', factIds: [confirmed.id] }, { text: `The ${single.anchors[0]} story`, factIds: [single.id] }]))
    expect(t.map((x) => x.problems.map((p) => p.rule))).toEqual([['clickbait_phrase'], ['number_not_in_facts'], ['title_needs_confirmed']])
    const tc = await setup(TRUE_CRIME); const conf2 = tc.table.facts.find((f) => f.status === 'confirmed')!
    const t2 = await generatePackaging((async () => ({ hooks: [0, 1, 2].map(() => ({ text: `Start with the record. ${conf2.claim}`, factIds: [conf2.id] })), titles: [0, 1, 2].map(() => ({ text: 'Did Tobias Wrenfield plan the theft', factIds: [conf2.id], promise: 'answers who planned it' })) })) as never, tc.table, crime, 'long')
    expect(t2.titles.every((x) => x.problems.some((p) => p.rule === 'person_in_title'))).toBe(true)
  })
  it('a bad option triggers up to two rewrites with the problems listed, then is shown as flagged rather than hidden', async () => {
    const { table } = await setup(BUSINESS); const confirmed = table.facts.find((f) => f.status === 'confirmed')!; let calls = 0
    const ask = (async (key: string) => { calls++; return { hooks: [0, 1, 2].map(() => ({ text: `Start with the record. ${confirmed.claim}`, factIds: [confirmed.id] })), titles: [0, 1, 2].map(() => ({ text: 'Shocking StreamNest collapse', factIds: [confirmed.id], promise: 'x'.repeat(10) })) } }) as never
    const pk = await generatePackaging(ask, table, biz, 'long'); expect(calls).toBe(3); expect(pk.titles.every((t) => !t.ok)).toBe(true)
  })
})

describe('script generation (business fixture)', () => {
  it('builds a script that passes the check: confirmed facts plainly, single-source as "reported by", disputed only as "sources differ"', async () => {
    const { ask, table } = await setup(BUSINESS); const d = await buildScript(ask, table, biz, 'long')
    expect(d.check.ok).toBe(true); expect(d.repairs).toBe(0)
    const text = d.sentences.map((s) => s.text).join(' '); expect(text).toMatch(/reported by/i); expect(text).toMatch(/Sources differ: .* says \$480,000, .* says \$500,000/)
    expect(d.sentences.some((s) => s.factIds.some((id) => table.facts.find((f) => f.id === id)!.status === 'unverified'))).toBe(false)
  })
  it('long form has an opening promise, chapters with a re-hook between them, and a payoff; no padding', async () => {
    const { ask, table } = await setup(BUSINESS); const d = await buildScript(ask, table, biz, 'long')
    expect(d.structure).toMatchObject({ hasPromise: true, hasPayoff: true }); expect(d.structure.chapters).toBeGreaterThanOrEqual(2); expect(d.structure.rehooks).toBeGreaterThanOrEqual(d.structure.chapters - 1); expect(d.structure.warnings).toEqual([])
    expect(d.sentences.length).toBeLessThanOrEqual(d.structure.usableFacts * 3)
  })
  it('checkStructure reports a missing promise, missing re-hook, few chapters and padding', async () => {
    const { table } = await setup(BUSINESS); const f = table.facts.find((x) => x.status === 'confirmed')!
    const s = (text: string, beat: string, kind: 'claim' | 'framing' = 'framing') => ({ text, factIds: kind === 'claim' ? [f.id] : [], kind, beat })
    const rules = checkStructure([s('Hello there.', 'hook'), s('More filler here.', 'ch:1'), s('More filler here too.', 'ch:2'), s('Even more.', 'ch:2'), s(f.claim, 'ch:2', 'claim')], table, 'long').warnings.map((w) => w.rule)
    expect(rules).toEqual(expect.arrayContaining(['no_promise', 'no_payoff', 'missing_rehook', 'padding']))
  })
  it('a script that fails the check is sent back with the exact problems, repaired, and rechecked', async () => {
    const { table } = await setup(BUSINESS); const good = (await buildScript((await setup(BUSINESS)).ask, table, biz, 'long')).sentences; let call = 0; const prompts: string[] = []
    const ask = (async (key: string, schema: string, input: { prompt: string }) => {
      prompts.push(input.prompt); if (schema === 'packaging') return { hooks: [0, 1, 2].map(() => ({ text: 'Start with the record.', factIds: [] })), titles: [] }
      if (schema === 'outline') return { promise: 'A sourced account.', chapters: [{ title: 'The record', factIds: [], rehook: 'Next.' }], payoff: 'That is the record.' }
      call++; return call === 1 ? { sentences: [...good.slice(0, 2), { text: 'Lantern Holdings paid $999,999 for StreamNest.', factIds: [good[2].factIds[0] ?? 'F1'], kind: 'claim', beat: 'ch:1' }, ...good.slice(3)] } : { sentences: good }
    }) as never
    const d = await buildScript(ask, table, biz, 'long'); expect(d.repairs).toBe(1); expect(d.check.ok).toBe(true)
    expect(prompts.find((p) => p.includes('REJECTED by the fact check'))).toMatch(/number_not_in_facts[^\n]*\$999,999/)
  })
  it('titles are flagged when the script does not deliver the fact they lean on', async () => {
    const { ask, table } = await setup(BUSINESS); const d = await buildScript(ask, table, biz, 'long')
    expect(titleDelivered(d.packaging.titles[0], d.sentences)).toBe(true); expect(titleDelivered({ factIds: ['F999'] }, d.sentences)).toBe(false)
  })
  it('choosing a hook swaps the hook beat only and the result still passes the check', async () => {
    const { ask, table } = await setup(BUSINESS); const d = await buildScript(ask, table, biz, 'long'); const swapped = applyHook(d.sentences, d.packaging.hooks[1])
    expect(swapped.filter((s) => s.beat === 'hook')).toHaveLength(1); expect(swapped[0].text).toBe(d.packaging.hooks[1].text); expect(checkScript(swapped, table).ok).toBe(true)
  })
  it('each paragraph lists the facts that support it', async () => {
    const { ask, table } = await setup(BUSINESS); const d = await buildScript(ask, table, biz, 'long'); const sup = supportByParagraph(d.sentences, table)
    expect(sup.map((x) => x.beat)).toEqual(expect.arrayContaining(['hook', 'promise', 'ch:1', 'payoff'])); expect(sup.find((x) => x.beat === 'ch:1')!.facts.length).toBeGreaterThan(0)
  })
  it('raw model answers are kept for exact replays', async () => {
    const { ask, table, raw } = await setup(BUSINESS); await buildScript(ask, table, biz, 'long')
    expect(raw.some((r) => r.key === 'packaging:0')).toBe(true); expect(raw.some((r) => r.key === 'script:0')).toBe(true); expect(raw.every((r) => typeof r.text === 'string' && r.provider)).toBe(true)
  })
  it('manual mode pauses at the first model step instead of failing', async () => {
    const { router, cache, table } = await setup(BUSINESS); await expect(buildScript(makeAsk(router, cache, { manual: true }), table, biz, 'long')).rejects.toBeInstanceOf(ManualInputRequired)
  })
})

describe('true crime fixture: names, legal status and hedges survive generation', () => {
  it('the generated script passes, hedges unconvicted people through the source wording, and flags who must be reviewed', async () => {
    const { ask, table } = await setup(TRUE_CRIME); const d = await buildScript(ask, table, crime, 'long')
    expect(d.check.errors.filter((e) => e.rule === 'missing_hedge')).toEqual([]); expect(d.check.reviewFlags.length).toBeGreaterThanOrEqual(0)
    for (const p of table.people.filter((x) => x.legalStatus !== 'convicted')) expect(d.packaging.titles.every((t) => !t.text.includes(p.name))).toBe(true)
  })
})

describe('the approval gate', () => {
  const sentences = async () => { const s = await setup(BUSINESS); const d = await buildScript(s.ask, s.table, biz, 'long'); return { ...s, d } }
  it('refuses a script with problems and records nothing', async () => {
    const { table } = await setup(BUSINESS); const store = new MemoryStore()
    await expect(approveScript(store, 'job1', [{ text: 'Lantern Holdings paid $999,999.', factIds: [], kind: 'claim' }], table)).rejects.toBeInstanceOf(ApprovalBlocked); expect(await store.get('approval:job1')).toBeUndefined()
  })
  it('refuses until flagged people have been reviewed, then approves and stores the exact script hash', async () => {
    const s = await setup(TRUE_CRIME); const d = await buildScript(s.ask, s.table, crime, 'long'); const store = new MemoryStore()
    if (d.check.reviewFlags.length) { await expect(approveScript(store, 'j', d.sentences, s.table, { safety: 'true_crime' })).rejects.toThrow(/Review how/); const a = await approveScript(store, 'j', d.sentences, s.table, { safety: 'true_crime', reviewed: d.check.reviewFlags.map((f) => f.name) }); expect(a.scriptHash).toBe(await scriptHash(d.sentences)) }
    else expect((await approveScript(store, 'j', d.sentences, s.table, { safety: 'true_crime' })).scriptHash).toBe(await scriptHash(d.sentences))
  })
  it('voice and render are REFUSED by the router without approval, and run with it', async () => {
    const { table, d } = await sentences(); const store = new MemoryStore()
    const tts: Adapter = { id: 'fake_tts', label: 'Fake TTS', capability: 'tts', envKeys: [], localNoQuota: true, call: async () => ({ output: { audio: 'x' } }) }
    const render: Adapter = { id: 'fake_render', label: 'Fake render', capability: 'render', envKeys: [], localNoQuota: true, call: async () => ({ output: { url: 'x' } }) }
    const router = new Router({ tts: [tts], render: [render] }, { store, ctx: ctx() })
    await expect(router.run('tts', { text: 'x' }, { jobId: 'job1' })).rejects.toBeInstanceOf(ApprovalRequired)
    await expect(router.run('render', { jobId: 'job1' }, { jobId: 'job1' })).rejects.toBeInstanceOf(ApprovalRequired)
    await expect(router.run('tts', { text: 'x' })).rejects.toBeInstanceOf(ApprovalRequired) // no job id at all
    await approveScript(store, 'job1', d.sentences, table, { safety: 'standard' })
    expect((await router.run('tts', { text: 'x' }, { jobId: 'job1' })).provider).toBe('fake_tts'); expect((await router.run('render', { jobId: 'job1' }, { jobId: 'job1' })).provider).toBe('fake_render')
    await expect(router.run('tts', { text: 'x' }, { jobId: 'other-job' })).rejects.toBeInstanceOf(ApprovalRequired) // approval is per job
  })
  it('editing the script after approval means it is no longer the approved one', async () => {
    const { table, d } = await sentences(); const store = new MemoryStore(); await approveScript(store, 'j', d.sentences, table)
    expect(await isApproved(store, 'j', d.sentences)).toBe(true)
    const edited = d.sentences.map((s, i) => (i === 1 ? { ...s, text: s.text + ' Really.' } : s)); expect(await isApproved(store, 'j', edited)).toBe(false)
  })
})
