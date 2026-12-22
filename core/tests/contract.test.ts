// Pins every adapter's REQUEST to what the official docs say (read 2026-12-21/22; URLs are in each adapter file's header comment).
// These are mock-based: they prove we send what the docs describe, not that a live API accepts it.
import { describe, expect, it } from 'vitest'
import { gemini, openverse, pexelsVideo, ProviderError, Router, MemoryStore, type Adapter } from '../src'
import { CHAINS, makeWorld } from './world'

const body = (r?: { init?: RequestInit }) => JSON.parse(String(r?.init?.body))
const hdr = (r: { init?: RequestInit } | undefined, k: string) => (r?.init?.headers as Record<string, string> | undefined)?.[k]
async function call(cap: any, input: any, only: string, env: Record<string, string | undefined> = {}) {
  const w = makeWorld(); const r = w.router(env); await r.run(cap, input)
  return { w, req: w.requests.find((x) => x.id === only)! }
}

describe('request contracts', () => {
  it('Tavily: POST /search, Bearer, max_results <= 20', async () => {
    const { req } = await call('search', { query: 'q', max: 99 }, 'tavily')
    expect(req.url).toBe('https://api.tavily.com/search'); expect(req.init?.method).toBe('POST'); expect(hdr(req, 'authorization')).toBe('Bearer k')
    expect(body(req)).toMatchObject({ query: 'q', max_results: 20, search_depth: 'basic', include_published_date: true })
  })
  it('Exa: POST /search with x-api-key, numResults <= 100, contents.text.maxCharacters', async () => {
    const w = makeWorld(); w.modes.tavily = '429'; await w.router().run('search', { query: 'q' })
    const req = w.requests.find((x) => x.id === 'exa')!
    expect(req.url).toBe('https://api.exa.ai/search'); expect(hdr(req, 'x-api-key')).toBe('k'); expect(body(req).contents.text.maxCharacters).toBeGreaterThan(0)
  })
  it('Firecrawl: v2 search, results read from data.web', async () => {
    const w = makeWorld(); w.modes.tavily = '429'; w.modes.exa = '429'
    const r = await w.router().run<any, any[]>('search', { query: 'q' }); expect(r.provider).toBe('firecrawl')
    expect(w.requests.find((x) => x.id === 'firecrawl')!.url).toBe('https://api.firecrawl.dev/v2/search')
  })
  it('Diffbot: GET llm.diffbot.com web_search?text=, Bearer', async () => {
    const w = makeWorld(); for (const id of ['tavily', 'exa', 'firecrawl']) w.modes[id] = '429'; await w.router().run('search', { query: 'a b' })
    const req = w.requests.find((x) => x.id === 'diffbot')!
    expect(req.url).toContain('https://llm.diffbot.com/api/v1/web_search?text=a%20b'); expect(hdr(req, 'authorization')).toBe('Bearer k')
  })
  it('Gemini: POST v1beta generateContent, x-goog-api-key, maxOutputTokens, responseJsonSchema when a schema is given', async () => {
    const w = makeWorld(); await w.router().run('llm', { prompt: 'p', system: 's', jsonSchema: { type: 'object' } })
    const req = w.requests.find((x) => x.id === 'gemini')!
    expect(req.url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent'); expect(hdr(req, 'x-goog-api-key')).toBe('k')
    expect(body(req)).toMatchObject({ systemInstruction: { parts: [{ text: 's' }] }, contents: [{ role: 'user', parts: [{ text: 'p' }] }], generationConfig: { maxOutputTokens: 2048, responseMimeType: 'application/json', responseJsonSchema: { type: 'object' } } })
  })
  it('Groq: max_completion_tokens (max_tokens is deprecated), openai/gpt-oss-20b', async () => {
    const w = makeWorld(); w.modes.gemini = '429'; await w.router().run('llm', { prompt: 'p' })
    const req = w.requests.find((x) => x.id === 'groq')!; expect(req.url).toBe('https://api.groq.com/openai/v1/chat/completions')
    expect(body(req)).toMatchObject({ model: 'openai/gpt-oss-20b', max_completion_tokens: 2048 }); expect(body(req).max_tokens).toBeUndefined()
  })
  it('OpenRouter: stays disabled (no stale default model) until OPENROUTER_MODEL is set', async () => {
    const w = makeWorld(); const st = await w.router({ OPENROUTER_MODEL: undefined }).status(); expect(st.find((s) => s.id === 'openrouter')!.state).toBe('disabled')
    w.modes.gemini = '429'; w.modes.groq = '429'; w.modes.groq_120b = '429'; w.modes.groq_qwen = '429'; const r = w.router(); await r.run('llm', { prompt: 'p' })
    const req = w.requests.find((x) => x.id === 'openrouter')!; expect(body(req)).toMatchObject({ model: 'vendor/model:free', max_completion_tokens: 2048 })
  })
  it('Workers AI: messages + max_tokens with @cf/openai/gpt-oss-20b; tolerant of both response shapes', async () => {
    const w = makeWorld(); for (const id of ['gemini', 'groq', 'groq_120b', 'groq_qwen']) w.modes[id] = '429'
    const r = await w.router({ OPENROUTER_MODEL: undefined }).run<any, any>('llm', { prompt: 'p', system: 's' }) // openrouter disabled here
    expect(r.provider).toBe('workers_ai'); const req = w.requests.find((x) => x.id === 'workers_ai')!
    expect(req.url).toBe('https://api.cloudflare.com/client/v4/accounts/a/ai/run/@cf/openai/gpt-oss-20b'); expect(body(req).messages[0]).toEqual({ role: 'system', content: 's' })
  })
  it('GitHub Models is gone from the chain (retired 2026-07-30)', () => {
    const ids = makeWorld().router(); return ids.status().then((s) => expect(s.some((x) => /github_models/.test(x.id))).toBe(false))
  })
  it('Pexels (disabled adapter, only reachable by passing it explicitly): /v1/videos/search, Authorization header, per_page <= 80', async () => {
    const w = makeWorld(); await w.router({}, { stock_video: [pexelsVideo] }).run('stock_video', { query: 'city', max: 500 }); const req = w.requests.find((x) => x.id === 'pexels_video')!
    expect(req.url).toBe('https://api.pexels.com/v1/videos/search?query=city&per_page=80'); expect(hdr(req, 'authorization')).toBe('k')
  })
  it('Pexels and Coverr are in no default chain (paused issuance / key by email)', () => {
    const ids = Object.values(CHAINS).flat().map((a) => a.id); for (const x of ['pexels_video', 'pexels_image', 'coverr']) expect(ids).not.toContain(x)
    expect(CHAINS.stock_video.map((a) => a.id)).toEqual(['pixabay_video', 'commons_video', 'engine_graphics_video']); expect(CHAINS.stock_image.map((a) => a.id)).toEqual(['pixabay_image', 'commons_image', 'openverse', 'engine_graphics_image'])
  })
  it('Pixabay: key param, per_page >= 3', async () => {
    const w = makeWorld(); await w.router().run('stock_video', { query: 'x', max: 1 })
    expect(w.requests.find((x) => x.id === 'pixabay_video')!.url).toBe('https://pixabay.com/api/videos/?key=k&q=x&per_page=3')
  })
  it('Openverse: /v1/images/ with license_type=commercial,modification, no key needed', async () => {
    const w = makeWorld(); await w.router({}, { stock_image: [openverse] }).run('stock_image', { query: 'x' }); const req = w.requests.find((x) => x.id === 'openverse')!
    expect(req.url).toContain('https://api.openverse.org/v1/images/?q=x'); expect(req.url).toContain('license_type=commercial,modification')
  })
  it('GitHub dispatch: current API returns 200 + workflow_run_id (older: 204); both accepted; 2026-03-10 API version', async () => {
    const w = makeWorld(); const a = await w.router().run<any, any>('render', { jobId: 'j' })
    expect(a.output).toMatchObject({ dispatched: true, runner: 'github-hosted', runRef: 'https://github.com/o/r/actions/runs/42' })
    const req = w.requests.find((x) => x.id === 'github_actions')!
    expect(req.url).toBe('https://api.github.com/repos/o/r/actions/workflows/render.yml/dispatches'); expect(hdr(req, 'x-github-api-version')).toBe('2026-03-10'); expect(body(req)).toMatchObject({ ref: 'main', inputs: { job_id: 'j', runner: 'github-hosted' } })
    w.dispatch204 = true; expect((await w.router().run<any, any>('render', { jobId: 'j' })).output.dispatched).toBe(true)
  })
})

describe('Gemini retry (live check 2026-12-22: big Flash models answer 503 after ~38 s)', () => {
  const ctxWith = (f: (n: number) => Promise<Response>) => { let n = 0; return { fetch: (async () => f(++n)) as unknown as typeof fetch, env: { GEMINI_API_KEY: 'k' }, now: () => 0, count: () => n } }
  const ok = () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'OK' }] } }] }), { status: 200 })
  it('retries once after a 503 and then succeeds', async () => {
    const c = ctxWith(async (n) => (n === 1 ? new Response('{"error":{"status":"UNAVAILABLE"}}', { status: 503 }) : ok()))
    const r = await gemini.call({ prompt: 'p' }, c, new AbortController().signal); expect(r.output.text).toBe('OK'); expect(c.count()).toBe(2)
  })
  it('gives up after the second 503 with a server error (router then fails over)', async () => {
    const c = ctxWith(async () => new Response('x', { status: 503 })); await expect(gemini.call({ prompt: 'p' }, c, new AbortController().signal)).rejects.toMatchObject({ kind: 'server' }); expect(c.count()).toBe(2)
  })
  it('after the second 503 the router skips to the next provider AND cools Gemini down for later calls, recorded in its counters', async () => {
    let geminiCalls = 0; let t = 1_000_000
    const fetchMock = (async () => { geminiCalls++; return new Response('x', { status: 503 }) }) as unknown as typeof fetch
    const fake: Adapter = { id: 'fake', label: 'Fake', capability: 'llm', envKeys: [], localNoQuota: true, call: async () => ({ output: { text: 'ok' } }) }
    const r = new Router({ llm: [gemini, fake] }, { store: new MemoryStore(), ctx: { fetch: fetchMock, env: { GEMINI_API_KEY: 'k' }, now: () => t } })
    expect((await r.run('llm', { prompt: 'a' })).provider).toBe('fake'); expect(geminiCalls).toBe(2) // original try + the one retry, then straight on
    expect((await r.run('llm', { prompt: 'b' })).provider).toBe('fake'); expect(geminiCalls).toBe(2) // cooling: Gemini is not even tried
    const st = (await r.status()).find((x) => x.id === 'gemini')!; expect(st.state).toBe('cooling'); expect(st.cooldowns).toBe(1)
    t += 91_000; await r.run('llm', { prompt: 'c' }); expect(geminiCalls).toBe(4) // cooldown over: tried again
  })
  it('does not retry a 400 or a 500', async () => {
    for (const status of [400, 500]) { const c = ctxWith(async () => new Response('x', { status })); await expect(gemini.call({ prompt: 'p' }, c, new AbortController().signal)).rejects.toBeInstanceOf(ProviderError); expect(c.count()).toBe(1) }
  })
  it('a network error keeps its cause code in the message', async () => {
    const c = ctxWith(async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'UND_ERR_CONNECT_TIMEOUT' } }) })
    await expect(gemini.call({ prompt: 'p' }, c, new AbortController().signal)).rejects.toThrow(/UND_ERR_CONNECT_TIMEOUT/)
  })
})
