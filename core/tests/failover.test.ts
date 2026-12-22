import { describe, expect, it } from 'vitest'
import { AllProvidersExhausted, pexelsVideo, type Capability, NoProviderConfigured, nextReset, runPipeline, type PipelineStep } from '../src'
import { CHAINS, INPUT, MODES, makeWorld, type Mode } from './world'

const CAPS = Object.keys(CHAINS) as Capability[]
const STEPS: PipelineStep[] = (['search', 'fetch', 'llm', 'stock_video', 'stock_image', 'tts', 'render'] as Capability[]).map((c) => ({ id: c, cap: c, input: INPUT[c] }))

describe('failover matrix: provider i fails (and all before it), provider i+1 takes over', () => {
  for (const cap of CAPS) {
    const chain = CHAINS[cap]
    for (let i = 0; i < chain.length - 1; i++) for (const mode of MODES) {
      it(`${cap}: ${chain[i].id} ${mode} -> ${chain[i + 1].id}`, async () => {
        const w = makeWorld()
        for (let k = 0; k <= i; k++) w.modes[chain[k].id] = mode
        const r = await w.router().run(cap, INPUT[cap], { jobId: 'j1' })
        expect(r.provider).toBe(chain[i + 1].id)
        expect(r.fellBackFrom).toEqual(chain.slice(0, i + 1).map((a) => a.id))
        expect(r.messages.at(-1)).toMatch(new RegExp(`-> using ${chain[i + 1].label.replace(/[()]/g, '\\$&')}$`))
        expect(r.output).toBeTruthy()
      })
    }
  }
})

describe('whole job completes with the FIRST provider of every capability failing, in each failure mode', () => {
  for (const mode of MODES) it(`mode ${mode}`, async () => {
    const w = makeWorld(); for (const c of CAPS) w.modes[CHAINS[c][0].id] = mode
    const st = await runPipeline(w.router(), STEPS, 'j1')
    expect(st.status).toBe('done'); expect(st.steps.map((s) => s.state)).toEqual(Array(7).fill('done'))
    for (const s of st.steps) { expect(s.fellBackFrom?.length).toBeGreaterThan(0); expect(s.messages[0]).toContain('-> using') }
    const prov = await w.router().provenance('j1')
    expect(prov.filter((p) => !p.ok)).toHaveLength(7); expect(prov.filter((p) => p.ok)).toHaveLength(7)
    expect(w.events.some((e) => e.type === 'fallback')).toBe(true)
  })
})

describe('whole job completes with EVERY remote provider failing (engine graphics, local TTS, self-hosted render rescue it)', () => {
  it('worst case', async () => {
    const w = makeWorld()
    for (const id of ['tavily', 'exa', 'firecrawl', 'diffbot', 'searxng', 'wikipedia', 'gemini', 'groq', 'openrouter', 'workers_ai', 'pexels_video', 'pixabay_video', 'coverr', 'openverse', 'pexels_image', 'pixabay_image', 'commons_image', 'commons_video', 'gemini_tts', 'github_actions', 'fetch_tavily']) w.modes[id] = '429'
    const st = await runPipeline(w.router(), STEPS.filter((s) => s.cap !== 'llm'), 'j2')
    expect(st.status).toBe('done')
    expect(Object.fromEntries(st.steps.map((s) => [s.id, s.provider]))).toEqual({ search: 'direct', fetch: 'fetch_direct', stock_video: 'engine_graphics_video', stock_image: 'engine_graphics_image', tts: 'kokoro', render: 'self_hosted' })
  })
})

describe('circuit breaker', () => {
  it('429 with Retry-After: provider is skipped (no HTTP call) until the window passes, then retried', async () => {
    const w = makeWorld(); w.modes.tavily = '429'; const r = w.router()
    await r.run('search', INPUT.search); expect(w.calls.tavily).toBe(1)
    await r.run('search', INPUT.search); await r.run('search', INPUT.search); expect(w.calls.tavily).toBe(1)
    expect(w.events.some((e) => e.type === 'skip' && e.reason === 'breaker_open' && e.provider === 'tavily')).toBe(true)
    w.now += 31_000; w.modes.tavily = 'ok'
    const again = await r.run('search', INPUT.search); expect(again.provider).toBe('tavily'); expect(w.calls.tavily).toBe(2)
  })
  it('hard quota keeps a monthly provider cooling until the 1st of next month (UTC)', async () => {
    const w = makeWorld(); w.modes.tavily = 'quota'; const r = w.router()
    await r.run('search', INPUT.search)
    const t = (await r.status()).find((s) => s.id === 'tavily')!
    expect(t.state).toBe('cooling'); expect(new Date(t.coolingUntil!).toISOString()).toBe('2027-01-01T00:00:00.000Z')
  })
  it('timeouts open the breaker only after repeated failures; empty results never do', async () => {
    const w = makeWorld(); w.modes.tavily = 'timeout'; w.modes.exa = 'empty'; const r = w.router()
    await r.run('search', INPUT.search); await r.run('search', INPUT.search); await r.run('search', INPUT.search)
    expect(w.calls.tavily).toBe(2) // third call skipped: breaker opened after 2 consecutive timeouts
    expect(w.calls.exa).toBe(3)   // empty never cools the provider
  })
})

describe('24 h cache (Pixabay requirement)', () => {
  it('identical request within 24 h hits cache, after 24 h refetches', async () => {
    const w = makeWorld(); w.modes.pexels_video = 'quota'; const r = w.router()
    const a = await r.run('stock_video', INPUT.stock_video); expect(a.provider).toBe('pixabay_video'); expect(w.calls.pixabay_video).toBe(1)
    const b = await r.run('stock_video', INPUT.stock_video); expect(b.cached).toBe(true); expect(w.calls.pixabay_video).toBe(1)
    w.now += 25 * 3600_000 // pexels keeps failing (its hourly breaker has expired and it fails again), pixabay cache has expired
    const c = await r.run('stock_video', INPUT.stock_video); expect(c.provider).toBe('pixabay_video'); expect(c.cached).toBe(false); expect(w.calls.pixabay_video).toBe(2)
  })
})

describe('LLM exhaustion pauses the job and resumes at the earliest reset', () => {
  it('pause -> advance clock -> resume -> complete', async () => {
    const w = makeWorld(); const llm = CHAINS.llm.map((a) => a.id)
    for (const id of llm) w.modes[id] = 'quota'; w.modes.groq = '429'
    const r = w.router(); let st = await runPipeline(r, STEPS, 'j3')
    expect(st.status).toBe('paused'); expect(st.steps.map((s) => s.state)).toEqual(['done', 'done', 'paused']); expect(st.next).toBe(2)
    const earliest = Math.min(...(await r.status()).filter((s) => llm.includes(s.id)).map((s) => s.coolingUntil!))
    expect(st.resumeAt).toBe(earliest); expect(st.resumeAt! - w.now).toBeLessThanOrEqual(31_000) // groq's 30 s Retry-After is the earliest
    for (const id of llm) w.modes[id] = 'ok'; w.now = st.resumeAt! + 1
    st = await runPipeline(r, STEPS, 'j3', st)
    expect(st.status).toBe('done'); expect(st.steps.map((s) => s.state)).toEqual(Array(7).fill('done'))
    expect(st.steps[2].provider).toBe('groq')
  })
  it('Gemini free quota cools until midnight Pacific (08:00 UTC in winter)', () => {
    expect(new Date(nextReset({ limit: 1, period: 'day', tz: 'pacific' }, Date.UTC(2026, 11, 21, 10))).toISOString()).toBe('2026-12-22T08:00:00.000Z')
    expect(new Date(nextReset({ limit: 1, period: 'day', tz: 'pacific' }, Date.UTC(2026, 6, 1, 10))).toISOString()).toBe('2026-07-02T07:00:00.000Z')
  })
})

describe('honest failure and quota reporting', () => {
  it('no keys at all -> NoProviderConfigured, pipeline fails with a clear message', async () => {
    const w = makeWorld(); const none = Object.fromEntries(Object.keys(w.env).map((k) => [k, undefined]))
    await expect(w.router(none).run('llm', INPUT.llm)).rejects.toBeInstanceOf(NoProviderConfigured)
    const st = await runPipeline(w.router(none), [STEPS[2]], 'j4'); expect(st.status).toBe('failed'); expect(st.steps[0].error).toMatch(/No llm provider is configured/)
  })
  it('all providers fail with nothing resumable (auth/empty) -> failed, not paused', async () => {
    const w = makeWorld(); for (const a of CHAINS.llm) w.modes[a.id] = 'empty'
    const st = await runPipeline(w.router(), [STEPS[2]], 'j5'); expect(st.status).toBe('failed'); expect(st.steps[0].error).toContain('returned an empty result')
  })
  it('quota is reported / estimated / unknown / none, and disabled or keyless providers say so', async () => {
    const w = makeWorld(); const r = w.router()
    await r.run('stock_video', INPUT.stock_video); await r.run('search', INPUT.search); await r.run('stock_image', INPUT.stock_image); await r.run('tts', INPUT.tts)
    const by = Object.fromEntries((await r.status()).map((s) => [s.id, s]))
    const px = w.router({}, { stock_video: [pexelsVideo] }); await px.run('stock_video', INPUT.stock_video)
    expect((await px.status()).find((s) => s.id === 'pexels_video')!.quota).toMatchObject({ source: 'reported', remaining: 19000, limit: 20000 })
    expect(by.tavily.quota).toMatchObject({ source: 'estimated', remaining: 999, limit: 1000 })
    expect(by.openverse.quota).toMatchObject({ source: 'estimated', limit: 10 }) // anonymous use treated as 10/day until registration is decided
    expect(by.workers_ai.quota.source).toBe('unknown')
    expect(by.kokoro.quota.source).toBe('none')
    expect(by.coverr).toBeUndefined()
    const off = await makeWorld().router({ GEMINI_TTS_CONFIRMED: undefined, PIPER_LICENSED_VOICES: undefined }).status()
    expect(off.find((s) => s.id === 'gemini_tts')).toMatchObject({ state: 'disabled', note: expect.stringContaining('confirmed') })
    expect(off.find((s) => s.id === 'piper')!.state).toBe('disabled')
  })
  it('provenance log records every attempt with provider, failure kind and fallback source', async () => {
    const w = makeWorld(); w.modes.tavily = 'server'; w.modes.exa = '429'; const r = w.router()
    await r.run('search', INPUT.search, { jobId: 'j6' }); const p = await r.provenance('j6')
    expect(p.map((x) => [x.provider, x.ok, x.kind ?? null, x.fromProvider ?? null])).toEqual([['tavily', false, 'server', null], ['exa', false, 'rate_limit', null], ['firecrawl', true, null, 'exa']])
  })
  it('stock results carry licence + attribution for the description credits', async () => {
    const w = makeWorld(); const v = await w.router().run<unknown, any[]>('stock_video', INPUT.stock_video)
    expect(v.output[0]).toMatchObject({ license: 'Pixabay Content License', attribution: 'Video by Bob on Pixabay' })
    const i = await w.router().run<unknown, any[]>('stock_image', INPUT.stock_image)
    expect(i.output[0]).toMatchObject({ license: 'Pixabay Content License', creator: 'Ed', label: 'Pixabay · Pixabay Content License · Ed' })
  })
  it('direct fetch with no supplied URLs is reported as unavailable, not as an empty result', async () => {
    const w = makeWorld(); for (const id of ['tavily', 'exa', 'firecrawl', 'diffbot', 'searxng', 'wikipedia']) w.modes[id] = '429'
    const e = await w.router().run('search', { query: 'x' }).catch((x) => x)
    expect(e).toBeInstanceOf(AllProvidersExhausted); expect(e.attempts.at(-1).reason).toContain('unavailable')
  })
  it('AllProvidersExhausted carries resumeAt and per-provider reasons', async () => {
    const w = makeWorld(); for (const a of CHAINS.render) w.modes[a.id] = '429'
    const e = await w.router().run('render', INPUT.render).catch((x) => x)
    expect(e).toBeInstanceOf(AllProvidersExhausted); expect(e.resumeAt).toBe(w.now + 30_000); expect(e.attempts).toHaveLength(2)
  })
})
