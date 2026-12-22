// Phone-run job records, on LABELLED FIXTURES (fictional companies). The gates are exercised with injected fakes: no network, no keys.
import { describe, expect, it } from 'vitest'
import { MemoryStore, Router, STARTER_PRESETS, buildScript, makeAsk, newCache, runResearch, scriptHash, runJob, approveJob, buildRenderJob, P, type JobFs, type RunDeps } from '../src'
import { BUSINESS, ctx, fixtureChains } from '../fixtures/phase3'

const biz = STARTER_PRESETS.find((p) => p.id === 'starter-business-collapse')!
const memFs = (): JobFs & { files: Map<string, string> } => { const files = new Map<string, string>(); return { files, read: async (p) => files.get(p) ?? null, write: async (p, t) => { files.set(p, t) } } }
let tick = 0; const now = () => `2026-12-22T10:00:${String(tick++ % 60).padStart(2, '0')}Z`
function deps(fs: JobFs, over: Partial<RunDeps> = {}): RunDeps {
  const router = new Router(fixtureChains(BUSINESS), { store: new MemoryStore(), ctx: ctx() }); const cache = newCache(); const ask = makeAsk(router, cache, {})
  return { fs, now, topics: async () => ({ candidates: [{ title: 'A fixture topic' }] }),
    research: (i) => runResearch(router, ask, cache, { topic: String(i.topic), fixture: true, publishers: BUSINESS.publishers }),
    script: (t, i) => buildScript(ask, t, biz, (i.format as 'long' | 'short') ?? 'long') as never, ...over }
}
const status = (fs: ReturnType<typeof memFs>, id: string) => JSON.parse(fs.files.get(P.status(id)) as string)
async function researched(fs: ReturnType<typeof memFs>, id = 'jresearch01') { await runJob(deps(fs), id, 'research', { topic: BUSINESS.topic }); return id }
/** approves the facts, writes a script and approves it, naming every flagged person as reviewed */
async function approvedScript(fs: ReturnType<typeof memFs>) {
  const r = await researched(fs); expect((await approveJob(fs, now, { id: r, what: 'facts' })).ok).toBe(true)
  await runJob(deps(fs), 'jscript0001', 'script', { from: r, format: 'long' }); const res = JSON.parse(fs.files.get(P.result('jscript0001')) as string)
  const names = (res.check?.reviewFlags ?? []).map((f: { name: string }) => f.name)
  return { r, s: 'jscript0001', res, names }
}

describe('job records: the gates', () => {
  it('R1 research writes request, table, result and waits for facts approval (no script yet)', async () => {
    const fs = memFs(); const id = await researched(fs); const st = status(fs, id)
    expect(st.state).toBe('waiting'); expect(st.waitingFor).toBe('facts_approval'); for (const p of [P.request(id), P.table(id), P.result(id)]) expect(fs.files.has(p), p).toBe(true)
    expect([...fs.files.keys()].some((k) => k.includes('script'))).toBe(false)
  })
  it('R2 a script is refused until the facts are approved, and says why', async () => {
    const fs = memFs(); const id = await researched(fs); const st = await runJob(deps(fs), 'jscript0001', 'script', { from: id })
    expect(st.state).toBe('failed'); expect(st.message).toMatch(/not been approved/); expect(fs.files.has(P.result('jscript0001'))).toBe(false)
  })
  it('R3 approving facts moves the research job to done and a script can then be written; it waits for script approval with its hash', async () => {
    const fs = memFs(); const { res, r } = await approvedScript(fs); expect(status(fs, r).state).toBe('done'); expect(status(fs, 'jscript0001').waitingFor).toBe('script_approval')
    expect(res.scriptHash).toBe(await scriptHash(res.sentences)); expect(res.sentences.length).toBeGreaterThan(5)
  })
  it('R4 a script approval needs the exact hash; a stale or wrong hash is refused and nothing is recorded', async () => {
    const fs = memFs(); const { s, names } = await approvedScript(fs)
    for (const h of [undefined, 'a'.repeat(64)]) { const r = await approveJob(fs, now, { id: s, what: 'script', scriptHash: h, reviewed: names }); expect(r.ok).toBe(false) }
    expect(fs.files.has(P.approval(s))).toBe(false)
  })
  it('R5 a script approval is refused until every flagged person has been reviewed (when there are any)', async () => {
    const fs = memFs(); const { s, res, names } = await approvedScript(fs)
    if (names.length) expect((await approveJob(fs, now, { id: s, what: 'script', scriptHash: res.scriptHash, reviewed: [] })).ok).toBe(false)
    expect((await approveJob(fs, now, { id: s, what: 'script', scriptHash: res.scriptHash, reviewed: names })).ok).toBe(true); expect(JSON.parse(fs.files.get(P.approval(s)) as string).script.scriptHash).toBe(res.scriptHash)
  })
  it('R6 render prep: refused before approval; after approval the job file carries a hash the render script accepts', async () => {
    const fs = memFs(); const { s, res, names } = await approvedScript(fs)
    expect((await buildRenderJob(fs, 'jrender0001', s)).ok).toBe(false)
    await approveJob(fs, now, { id: s, what: 'script', scriptHash: res.scriptHash, reviewed: names }); const b = await buildRenderJob(fs, 'jrender0001', s, { captions: 'editorial' })
    expect(b.ok).toBe(true); if (!b.ok) return
    const h = await scriptHash(b.job.sentences.map((x) => ({ text: x.text, kind: x.kind ?? 'framing', factIds: x.factIds ?? [] })) as never) // exactly what scripts/render.ts recomputes
    expect(b.job.approval.scriptHash).toBe(h); expect(b.job.voice.engine).toBe('kokoro'); expect(b.job.style?.captions).toBe('editorial'); expect(JSON.stringify(b.job)).not.toContain('technical_test')
  })
  it('R7 editing the stored script after approval cancels it: render prep refuses', async () => {
    const fs = memFs(); const { s, res, names } = await approvedScript(fs); await approveJob(fs, now, { id: s, what: 'script', scriptHash: res.scriptHash, reviewed: names })
    const edited = { ...res, sentences: res.sentences.map((x: { text: string }, i: number) => (i === 2 ? { ...x, text: x.text + ' Also, sales doubled.' } : x)) }; fs.files.set(P.result(s), JSON.stringify(edited))
    const b = await buildRenderJob(fs, 'jrender0001', s); expect(b.ok).toBe(false); if (!b.ok) expect(b.message).toMatch(/not the one that was approved/)
  })
  it('R8 render prep re-checks that the FACTS were approved, from the files', async () => {
    const fs = memFs(); const { r, s, res, names } = await approvedScript(fs); await approveJob(fs, now, { id: s, what: 'script', scriptHash: res.scriptHash, reviewed: names }); fs.files.delete(P.approval(r))
    const b = await buildRenderJob(fs, 'jrender0001', s); expect(b.ok).toBe(false); if (!b.ok) expect(b.message).toMatch(/facts/)
  })
  it('R9 approvals only apply to jobs in the right state and kind', async () => {
    const fs = memFs(); const r = await researched(fs); expect((await approveJob(fs, now, { id: r, what: 'script', scriptHash: 'a'.repeat(64) })).ok).toBe(false)
    expect((await approveJob(fs, now, { id: 'jnothing001', what: 'facts' })).ok).toBe(false); await approveJob(fs, now, { id: r, what: 'facts' }); expect((await approveJob(fs, now, { id: r, what: 'facts' })).ok).toBe(false)
  })
  it('R10 a failing step becomes status failed with the key masked, and never throws', async () => {
    const fs = memFs(); const st = await runJob(deps(fs, { research: async () => { throw new Error('upstream said key SECRET123456 is bad') }, mask: (s) => s.split('SECRET123456').join('***') }), 'jfail000001', 'research', { topic: 'x y z' })
    expect(st.state).toBe('failed'); expect(st.message).toContain('***'); expect(st.message).not.toContain('SECRET123456'); expect(fs.files.get(P.status('jfail000001'))).not.toContain('SECRET123456')
  })
  it('R11 topics runs to done with its result; render cannot be started through runJob', async () => {
    const fs = memFs(); expect((await runJob(deps(fs), 'jtopics0001', 'topics', { channel: 'c' })).state).toBe('done'); expect(fs.files.has(P.result('jtopics0001'))).toBe(true)
    expect((await runJob(deps(fs), 'jrender0002', 'render', {})).state).toBe('failed')
  })
  it('R12 a script job that points at an unknown or malformed job fails cleanly', async () => {
    const fs = memFs(); expect((await runJob(deps(fs), 'jscript0002', 'script', { from: '../x' })).state).toBe('failed'); expect((await runJob(deps(fs), 'jscript0003', 'script', { from: 'jmissing001' })).state).toBe('failed')
  })
})
