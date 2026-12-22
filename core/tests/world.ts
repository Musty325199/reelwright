import { type Adapter, type Capability, type Ctx, DEFAULT_CHAINS, MemoryStore, ProviderError, Router, type RouterEvent } from '../src'

export type Mode = 'ok' | '429' | 'quota' | 'timeout' | 'empty' | 'server'
export const MODES: Mode[] = ['429', 'quota', 'timeout', 'empty', 'server']

export function idFor(url: string, init?: RequestInit): string {
  const u = new URL(url); const h = u.hostname; const body = typeof init?.body === 'string' ? init.body : ''
  if (h === 'page.test') return 'fetch_direct'
  if (h === 'api.tavily.com') return u.pathname === '/extract' ? 'fetch_tavily' : 'tavily'
  if (h === 'api.exa.ai') return u.pathname === '/contents' ? 'fetch_exa' : 'exa'
  if (h === 'api.firecrawl.dev') return u.pathname === '/v2/scrape' ? 'fetch_firecrawl' : 'firecrawl'
  if (h === 'llm.diffbot.com') return 'diffbot'
  if (h === 'searx.test') return 'searxng'
  if (h === 'en.wikipedia.org') return 'wikipedia'
  if (h === 'example.com') return 'direct'
  if (h === 'generativelanguage.googleapis.com') return u.pathname.includes('tts') ? 'gemini_tts' : 'gemini'
  if (h === 'api.groq.com') return body.includes('gpt-oss-120b') ? 'groq_120b' : body.includes('qwen') ? 'groq_qwen' : 'groq'
  if (h === 'openrouter.ai') return 'openrouter'
  if (h === 'api.cloudflare.com') return 'workers_ai'
  if (h === 'api.pexels.com') return u.pathname.includes('/videos') ? 'pexels_video' : 'pexels_image'
  if (h === 'pixabay.com') return u.pathname.startsWith('/api/videos') ? 'pixabay_video' : 'pixabay_image'
  if (h === 'api.coverr.co') return 'coverr'
  if (h === 'api.openverse.org') return 'openverse'
  if (h === 'commons.wikimedia.org') return decodeURIComponent(u.search).includes('filetype:video') ? 'commons_video' : 'commons_image'
  if (h === 'api.github.com') return u.pathname.endsWith('/runners') || body.includes('"self-hosted"') ? 'self_hosted' : 'github_actions'
  throw new Error('unmapped url ' + url)
}
const hit = { title: 'T', url: 'https://src.test/a', content: 'c', text: 'c', description: 'c', pageUrl: 'https://src.test/a', snippet: 's' }
const vid = { id: 1, url: 'https://p.test/v', image: 'i', user: { name: 'Ann', url: 'u' }, duration: 9, video_files: [{ file_type: 'video/mp4', link: 'https://p.test/v.mp4', width: 1920, height: 1080 }] }
const LONG = 'This is the recorded page body for the fixture. '.repeat(8)
export const OK: Record<string, () => unknown> = {
  fetch_tavily: () => ({ results: [{ url: 'u', raw_content: LONG }] }), fetch_exa: () => ({ results: [{ title: 't', text: LONG }] }), fetch_firecrawl: () => ({ success: true, data: { markdown: LONG, metadata: { title: 't' } } }),
  tavily: () => ({ results: [hit] }), exa: () => ({ results: [hit] }), firecrawl: () => ({ success: true, data: { web: [hit] } }), diffbot: () => ({ search_results: [hit] }),
  searxng: () => ({ results: [hit] }), wikipedia: () => ({ query: { search: [{ title: 'W', pageid: 1, snippet: 'x' }] } }),
  gemini: () => ({ candidates: [{ content: { parts: [{ text: 'script text' }] } }] }),
  groq: () => ({ choices: [{ message: { content: 'script text' } }] }), groq_120b: () => ({ choices: [{ message: { content: 'script text' } }] }), groq_qwen: () => ({ choices: [{ message: { content: 'script text' } }] }), openrouter: () => ({ choices: [{ message: { content: 'script text' } }] }),
  workers_ai: () => ({ success: true, result: { response: 'script text' } }),
  pexels_video: () => ({ videos: [vid] }),
  pixabay_video: () => ({ hits: [{ id: 2, pageURL: 'p', user: 'Bob', duration: 8, videos: { large: { url: 'https://px.test/v.mp4', width: 1920, height: 1080 } } }] }),
  coverr: () => ({ hits: [{ id: 'c1', thumbnail: 't', duration: 7, max_width: 1920, max_height: 1080, urls: { mp4: 'https://cv.test/v.mp4' } }] }),
  commons_image: () => ({ query: { pages: { '11': { pageid: 11, index: 1, title: 'File:Old brass lock.jpg', imageinfo: [{ url: 'https://upload.test/o.jpg', thumburl: 'https://upload.test/t.jpg', thumbwidth: 3000, thumbheight: 2000, descriptionurl: 'https://commons.test/File:Old_brass_lock.jpg', mediatype: 'BITMAP', extmetadata: { LicenseShortName: { value: 'CC BY-SA 4.0' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' }, Artist: { value: '<a href="x">Jane &amp; Co</a>' }, Categories: { value: 'Locks|Brass' } } }] } } } }),
  commons_video: () => ({ query: { pages: { '12': { pageid: 12, index: 1, title: 'File:Rain on a window.webm', imageinfo: [{ url: 'https://upload.test/r.webm', width: 1920, height: 1080, descriptionurl: 'https://commons.test/File:Rain.webm', mediatype: 'VIDEO', extmetadata: { LicenseShortName: { value: 'CC0' }, Artist: { value: 'Sam' } } }] } } } }),
  openverse: () => ({ results: [{ id: 'o1', url: 'https://ov.test/i.jpg', foreign_landing_url: 'f', creator: 'Cy', license: 'by', license_version: '4.0', license_url: 'l', title: 'Pic', width: 800, height: 600 }] }),
  pexels_image: () => ({ photos: [{ id: 3, url: 'u', photographer: 'Di', photographer_url: 'pu', src: { large2x: 'https://p.test/i.jpg', medium: 'm' }, width: 100, height: 100 }] }),
  pixabay_image: () => ({ hits: [{ id: 4, pageURL: 'p', user: 'Ed', largeImageURL: 'https://px.test/i.jpg', webformatURL: 'w', imageWidth: 100, imageHeight: 100 }] }),
  gemini_tts: () => ({ candidates: [{ content: { parts: [{ inlineData: { data: Buffer.alloc(48000).toString('base64') } }] } }] }),
  self_hosted: () => ({ runners: [{ status: 'online', labels: [{ name: 'reelwright' }] }] }),
}
export const EMPTY: Record<string, unknown> = { fetch_direct: '<html><body>tiny</body></html>', pixabay_video: { hits: [] }, pixabay_image: { hits: [] } }

export function makeWorld(startMs = Date.UTC(2026, 11, 21, 10, 0, 0)) {
  const w = {
    now: startMs, modes: {} as Record<string, Mode>, calls: {} as Record<string, number>, events: [] as RouterEvent[],
    retryAfter: 30 as number | null, requests: [] as { id: string; url: string; init?: RequestInit }[], dispatch204: false, store: new MemoryStore(),
    fetch: (async (url: string, init?: RequestInit) => {
      const id = idFor(String(url), init); w.calls[id] = (w.calls[id] ?? 0) + 1; w.requests.push({ id, url: String(url), init })
      const mode = w.modes[id] ?? 'ok'
      if (mode === 'timeout') return new Promise<Response>((_, rej) => init?.signal?.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))))
      if (mode === '429') return new Response('Too Many Requests', { status: 429, headers: w.retryAfter ? { 'retry-after': String(w.retryAfter) } : {} })
      if (mode === 'quota') return new Response('{"error":"daily limit exceeded"}', { status: 429 })
      if (mode === 'server') return new Response('boom', { status: 500 })
      if ((id === 'github_actions' || id === 'self_hosted') && mode === 'empty') return new Response('not found', { status: 404 })
      if (id === 'github_actions' || (id === 'self_hosted' && String(url).endsWith('/dispatches'))) return w.dispatch204 ? new Response(null, { status: 204 }) : new Response(JSON.stringify({ workflow_run_id: 42, html_url: 'https://github.com/o/r/actions/runs/42' }), { status: 200 })
      if (mode === 'empty') return typeof EMPTY[id] === 'string' ? new Response(EMPTY[id] as string, { status: 200, headers: { 'content-type': 'text/html' } }) : new Response(JSON.stringify(EMPTY[id] ?? {}), { status: 200 })
      if (id === 'direct') return new Response('<p>hello source text</p>', { status: 200 })
      if (id === 'fetch_direct') return new Response(`<html><title>T</title><body><p>${LONG}</p></body></html>`, { status: 200, headers: { 'content-type': 'text/html' } })
      const body = OK[id]?.(); return new Response(JSON.stringify(body), { status: 200, headers: id.startsWith('pexels') ? { 'x-ratelimit-remaining': '19000', 'x-ratelimit-limit': '20000' } : {} })
    }) as unknown as typeof fetch,
    local: {} as NonNullable<Ctx['local']>,
  }
  const localOk: Record<string, unknown> = {
    kokoro: { parts: [{ text: 'a', start: 0, end: 1 }], sampleRate: 24000, audioRef: 'kokoro:wav', voice: 'am_michael' },
    piper: { parts: [{ text: 'a', start: 0, end: 1 }], sampleRate: 22050, audioRef: 'piper:wav', voice: 'x' },
    engine_graphics: [{ id: 'engine:x', kind: 'engine', url: 'engine://x', license: 'Original', attribution: '' }],
  }
  for (const id of Object.keys(localOk)) w.local[id] = async (_i, signal) => {
    w.calls[id] = (w.calls[id] ?? 0) + 1; const mode = w.modes[id] ?? 'ok'
    if (mode === 'timeout') return new Promise((_, rej) => signal?.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))))
    if (mode === 'empty') return id === 'engine_graphics' ? [] : { parts: [] }
    if (mode === '429' || mode === 'quota' || mode === 'server') throw new ProviderError(mode === '429' ? 'rate_limit' : mode === 'quota' ? 'quota' : 'server', `${id} ${mode}`)
    return localOk[id]
  }
  const env = { TAVILY_API_KEY: 'k', EXA_API_KEY: 'k', FIRECRAWL_API_KEY: 'k', DIFFBOT_TOKEN: 'k', SEARXNG_URL: 'https://searx.test', GEMINI_API_KEY: 'k', GEMINI_TTS_CONFIRMED: '1', GROQ_API_KEY: 'k', OPENROUTER_API_KEY: 'k', OPENROUTER_MODEL: 'vendor/model:free', CF_ACCOUNT_ID: 'a', CF_API_TOKEN: 'k', PEXELS_API_KEY: 'k', PIXABAY_API_KEY: 'k', COVERR_API_KEY: 'k', GH_DISPATCH_TOKEN: 'k', GH_REPO: 'o/r', PIPER_LICENSED_VOICES: 'x' }
  const router = (envOver: Record<string, string | undefined> = {}, chains: Partial<Record<Capability, Adapter[]>> = DEFAULT_CHAINS, timeoutMs = 40) =>
    new Router(chains, { requireApproval: false, store: w.store, timeoutMs, onEvent: (e) => w.events.push(e), ctx: { fetch: w.fetch, now: () => w.now, local: w.local, env: { ...env, ...envOver } } })
  return Object.assign(w, { env, router })
}
export const INPUT: Record<Capability, unknown> = {
  search: { query: 'digg sale price', urls: ['https://example.com/page'] }, llm: { prompt: 'write' }, stock_video: { query: 'city' }, stock_image: { query: 'city' },
  tts: { parts: ['one', 'two'] }, render: { jobId: 'j1' }, fetch: { url: 'https://page.test/a' },
}
export const CHAINS = DEFAULT_CHAINS
