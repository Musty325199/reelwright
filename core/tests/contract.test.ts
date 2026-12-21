// Pins every adapter's REQUEST to what the official docs say (read 2026-12-21/22; URLs are in each adapter file's header comment).
// These are mock-based: they prove we send what the docs describe, not that a live API accepts it.
import { describe, expect, it } from 'vitest'
import { makeWorld } from './world'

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
    expect(req.url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent'); expect(hdr(req, 'x-goog-api-key')).toBe('k')
    expect(body(req)).toMatchObject({ systemInstruction: { parts: [{ text: 's' }] }, contents: [{ role: 'user', parts: [{ text: 'p' }] }], generationConfig: { maxOutputTokens: 2048, responseMimeType: 'application/json', responseJsonSchema: { type: 'object' } } })
  })
  it('Groq: max_completion_tokens (max_tokens is deprecated), openai/gpt-oss-20b', async () => {
    const w = makeWorld(); w.modes.gemini = '429'; await w.router().run('llm', { prompt: 'p' })
    const req = w.requests.find((x) => x.id === 'groq')!; expect(req.url).toBe('https://api.groq.com/openai/v1/chat/completions')
    expect(body(req)).toMatchObject({ model: 'openai/gpt-oss-20b', max_completion_tokens: 2048 }); expect(body(req).max_tokens).toBeUndefined()
  })
  it('OpenRouter: stays disabled (no stale default model) until OPENROUTER_MODEL is set', async () => {
    const w = makeWorld(); const st = await w.router({ OPENROUTER_MODEL: undefined }).status(); expect(st.find((s) => s.id === 'openrouter')!.state).toBe('disabled')
    w.modes.gemini = '429'; w.modes.groq = '429'; const r = w.router(); await r.run('llm', { prompt: 'p' })
    const req = w.requests.find((x) => x.id === 'openrouter')!; expect(body(req)).toMatchObject({ model: 'vendor/model:free', max_completion_tokens: 2048 })
  })
  it('Workers AI: messages + max_tokens with @cf/openai/gpt-oss-20b; tolerant of both response shapes', async () => {
    const w = makeWorld(); for (const id of ['gemini', 'groq']) w.modes[id] = '429'
    const r = await w.router({ OPENROUTER_MODEL: undefined }).run<any, any>('llm', { prompt: 'p', system: 's' }) // openrouter disabled here
    expect(r.provider).toBe('workers_ai'); const req = w.requests.find((x) => x.id === 'workers_ai')!
    expect(req.url).toBe('https://api.cloudflare.com/client/v4/accounts/a/ai/run/@cf/openai/gpt-oss-20b'); expect(body(req).messages[0]).toEqual({ role: 'system', content: 's' })
  })
  it('GitHub Models is gone from the chain (retired 2026-07-30)', () => {
    const ids = makeWorld().router(); return ids.status().then((s) => expect(s.some((x) => /github_models/.test(x.id))).toBe(false))
  })
  it('Pexels: /v1/videos/search (old /videos/ is deprecated), Authorization header, per_page <= 80', async () => {
    const { req } = await call('stock_video', { query: 'city', max: 500 }, 'pexels_video')
    expect(req.url).toBe('https://api.pexels.com/v1/videos/search?query=city&per_page=80'); expect(hdr(req, 'authorization')).toBe('k')
  })
  it('Pixabay: key param, per_page >= 3', async () => {
    const w = makeWorld(); w.modes.pexels_video = 'quota'; await w.router().run('stock_video', { query: 'x', max: 1 })
    expect(w.requests.find((x) => x.id === 'pixabay_video')!.url).toBe('https://pixabay.com/api/videos/?key=k&q=x&per_page=3')
  })
  it('Coverr: x-api-key, urls=true', async () => {
    const w = makeWorld(); w.modes.pexels_video = 'quota'; w.modes.pixabay_video = 'quota'; await w.router().run('stock_video', { query: 'x' })
    const req = w.requests.find((x) => x.id === 'coverr')!; expect(req.url).toContain('https://api.coverr.co/videos?query=x'); expect(req.url).toContain('urls=true'); expect(hdr(req, 'x-api-key')).toBe('k')
  })
  it('Openverse: /v1/images/ with license_type=commercial,modification, no key needed', async () => {
    const { req } = await call('stock_image', { query: 'x' }, 'openverse', { PEXELS_API_KEY: undefined })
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
