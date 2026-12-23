// The phone shot review: choices are validated against the stored plan and the files really uploaded, and the real render refuses anything unlocked.
import { describe, expect, it } from 'vitest'
import { MemoryStore, Router, STARTER_PRESETS, buildScript, makeAsk, newCache, runResearch, runJob, approveJob, buildRenderJob, applyShotDecisions, shotProblems, P, type JobFs, type RunDeps, type ShotFile } from '../src'
import { BUSINESS, ctx, fixtureChains } from '../fixtures/phase3'

const biz = STARTER_PRESETS.find((p) => p.id === 'starter-business-collapse')!
const memFs = (): JobFs & { files: Map<string, string> } => { const files = new Map<string, string>(); return { files, read: async (p) => files.get(p) ?? null, write: async (p, t) => { files.set(p, t) } } }
const now = () => '2026-12-23T08:00:00Z'
const cand = (id: string) => ({ id, kind: 'image' as const, url: 'https://example.test/x.jpg', license: 'Pixabay Content License', query: 'q', matched: ['q'], score: 10 })
const plan = (n: number): ShotFile => ({ jobId: 'jplan000001', createdAt: now(), entries: Array.from({ length: n }, (_, i) => ({ sentence: i, text: `Sentence ${i}.`, mode: i === 2 ? 'clip_slot' : 'stock', fallback: 'drawn', why: '', intent: {} as never, candidates: [cand(`pixabay:${i}a`), cand(`pixabay:${i}b`), cand(`pixabay:${i}c`), cand(`pixabay:${i}d`)], rejected: [], choice: i === 2 ? { type: 'upload' } : { type: 'candidate', id: `pixabay:${i}a` }, locked: false, slot: i === 2 })) as never })

describe('shot review decisions', () => {
  it('S1 a swap picks one of this sentence\'s own options, unlocks it, and counts a revision', () => {
    const p = plan(4); p.entries[1].locked = true
    const r = applyShotDecisions(p, { decisions: [{ sentence: 1, choice: { type: 'candidate', id: 'pixabay:1c' } }] }, [], now()); expect(r.ok).toBe(true); if (!r.ok) return
    expect(r.plan.entries[1].choice).toEqual({ type: 'candidate', id: 'pixabay:1c' }); expect(r.plan.entries[1].locked).toBe(false); expect(r.plan.rev).toBe(1)
    expect(p.entries[1].choice).toEqual({ type: 'candidate', id: 'pixabay:1a' }) // the input is not mutated
  })
  it('S2 a picture that is not an option for that sentence is refused, and nothing is saved', () => {
    const r = applyShotDecisions(plan(4), { decisions: [{ sentence: 0, choice: { type: 'candidate', id: 'pixabay:3a' } }, { sentence: 1, choice: { type: 'card' } }] }, [], now()); expect(r.ok).toBe(false)
  })
  it('S3 a drawn card is always a valid choice; lock and unlock work per shot', () => {
    const r = applyShotDecisions(plan(4), { decisions: [{ sentence: 0, choice: { type: 'card' }, locked: true }] }, [], now()); expect(r.ok).toBe(true); if (r.ok) { expect(r.plan.entries[0].choice).toEqual({ type: 'card' }); expect(r.plan.entries[0].locked).toBe(true) }
  })
  it('S4 "use my upload" only accepts a file really in the uploads folder, with a safe name and type', () => {
    const bad = (f: string) => applyShotDecisions(plan(4), { decisions: [{ sentence: 3, choice: { type: 'upload', file: f } }] }, ['mine.jpg'], now()).ok
    expect(bad('missing.jpg')).toBe(false); expect(bad('../../.env')).toBe(false); expect(bad('mine.jpg')).toBe(true)
    expect(applyShotDecisions(plan(4), { decisions: [{ sentence: 3, choice: { type: 'upload', file: 'a.heic' } }] }, ['a.heic'], now()).ok).toBe(false) // iPhone HEIC: not supported by the renderer
  })
  it('S5 an upload slot with no file cannot be locked, and Lock all says which sentence blocks it', () => {
    const r = applyShotDecisions(plan(4), { decisions: [], lockAll: true }, [], now()); expect(r.ok).toBe(false); if (!r.ok) expect(r.message).toMatch(/sentence 3/)
    const ok = applyShotDecisions(plan(4), { decisions: [{ sentence: 2, choice: { type: 'card' } }], lockAll: true }, [], now()); expect(ok.ok).toBe(true); if (ok.ok) expect(ok.plan.entries.every((e) => e.locked)).toBe(true)
    expect(shotProblems(plan(4)).map((b) => b.sentence)).toEqual([2])
  })
  it('S6 a shot that was locked and then changed must be locked again', () => {
    const p = applyShotDecisions(plan(4), { decisions: [], lockAll: false, }, [], now()); expect(p.ok).toBe(true)
    const locked = applyShotDecisions(plan(4), { decisions: [{ sentence: 2, choice: { type: 'card' } }], lockAll: true }, [], now()); if (!locked.ok) throw new Error('x')
    const changed = applyShotDecisions(locked.plan, { decisions: [{ sentence: 0, choice: { type: 'candidate', id: 'pixabay:0b' } }] }, [], now()); if (changed.ok) { expect(changed.plan.entries[0].locked).toBe(false); expect(changed.plan.entries[1].locked).toBe(true) }
  })
})

describe('the real render refuses anything unlocked', () => {
  const deps = (fs: JobFs): RunDeps => { const router = new Router(fixtureChains(BUSINESS), { store: new MemoryStore(), ctx: ctx() }); const cache = newCache(); const ask = makeAsk(router, cache, {})
    return { fs, now, topics: async () => ({}), research: (i) => runResearch(router, ask, cache, { topic: String(i.topic), fixture: true, publishers: BUSINESS.publishers }), script: (t, i) => buildScript(ask, t, biz, (i.format as 'long' | 'short') ?? 'long') as never } }
  async function approved(fs: ReturnType<typeof memFs>) {
    await runJob(deps(fs), 'jresearch01', 'research', { topic: BUSINESS.topic }); await approveJob(fs, now, { id: 'jresearch01', what: 'facts' })
    await runJob(deps(fs), 'jscript0001', 'script', { from: 'jresearch01', format: 'long' }); const res = JSON.parse(fs.files.get(P.result('jscript0001')) as string)
    await approveJob(fs, now, { id: 'jscript0001', what: 'script', scriptHash: res.scriptHash, reviewed: (res.check?.reviewFlags ?? []).map((f: { name: string }) => f.name) }); return res.sentences.length as number
  }
  it('S7 no plan, an unlocked plan, a plan for another script, and an unresolved upload slot are each refused in plain words', async () => {
    const fs = memFs(); const n = await approved(fs); const go = () => buildRenderJob(fs, 'jplan000001', 'jscript0001', { requireShots: true })
    let b = await go(); expect(b.ok).toBe(false); if (!b.ok) expect(b.message).toMatch(/not been planned/)
    fs.files.set(P.shots('jplan000001'), JSON.stringify(plan(n))); b = await go(); expect(b.ok).toBe(false); if (!b.ok) expect(b.message).toMatch(/not locked/)
    fs.files.set(P.shots('jplan000001'), JSON.stringify(plan(n + 1))); b = await go(); expect(b.ok).toBe(false); if (!b.ok) expect(b.message).toMatch(/does not match this script/)
    const p = plan(n); p.entries.forEach((e) => { e.locked = true }); fs.files.set(P.shots('jplan000001'), JSON.stringify(p)); b = await go(); expect(b.ok).toBe(false); if (!b.ok) expect(b.message).toMatch(/no picture \(sentence 3\)/)
  })
  it('S8 once every shot is locked the job file carries the uploads, relative to the job folder', async () => {
    const fs = memFs(); const n = await approved(fs); const p = plan(n); p.entries[2].choice = { type: 'upload' }; p.entries[2].uploadFile = 'mine.jpg'; p.entries.forEach((e) => { e.locked = true }); fs.files.set(P.shots('jplan000001'), JSON.stringify(p))
    const b = await buildRenderJob(fs, 'jplan000001', 'jscript0001', { requireShots: true }); expect(b.ok).toBe(true); if (b.ok) expect(b.job.uploads).toEqual([{ sentence: 2, file: '../../uploads/jplan000001/mine.jpg' }])
  })
  it('S9 the ordinary (not real) path still builds without a plan, so the existing tests and technical tests are unchanged', async () => {
    const fs = memFs(); await approved(fs); expect((await buildRenderJob(fs, 'jplan000001', 'jscript0001')).ok).toBe(true)
  })
})
