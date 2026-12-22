/**
 * Smoke test: ONE minimal real call per adapter, using keys from .env. Prints pass/fail and the HTTP status.
 * It never prints a key: every secret value in .env is masked in all output, and URLs are shown without query strings.
 *
 *   npm run smoke                  run every adapter whose keys are present (missing keys are SKIPPED, not failed)
 *   npm run smoke -- --list        show what would run and which variable is missing; makes NO network calls
 *   npm run smoke -- --only tavily,groq
 *   Openverse is skipped unless you pass --only openverse (anonymous use allows only ~10 searches a day).
 *   npm run smoke -- --tts         also test Gemini TTS (spends a little TTS quota; off by default)
 *   npm run smoke -- --verbose     on failure also show the first 300 chars of the provider's error body (masked) and, on success, the top-level keys of the response (for shape checks)
 *
 * Render is checked read-only (never dispatches a workflow). Local engines (Kokoro, Piper, engine graphics) are not network calls and are skipped.
 */
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { DEFAULT_CHAINS, ProviderError, type Adapter, type Ctx } from '../src'

const args = process.argv.slice(2); const flag = (n: string) => args.includes(`--${n}`)
const only = (args.find((a) => a.startsWith('--only='))?.slice(7) ?? (args.includes('--only') ? args[args.indexOf('--only') + 1] : '')).split(',').filter(Boolean)

function loadEnv(): { env: Record<string, string>; file: string | null } {
  for (const p of [resolve(process.cwd(), '../.env'), resolve(process.cwd(), '.env')]) if (existsSync(p)) {
    const env: Record<string, string> = {}
    for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line); if (!m || m[1].startsWith('#')) continue
      env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2').replace(/\s+#.*$/, '')
    }
    return { env, file: p }
  }
  return { env: {}, file: null }
}
const { env: fileEnv, file } = loadEnv()
const env: Record<string, string | undefined> = { ...fileEnv } // only the .env file: ambient shell variables are ignored on purpose, so results match what you wrote there

const secrets = Object.entries(env).filter(([k, v]) => v && v.length >= 6 && /(KEY|TOKEN|SECRET|PASSWORD|ACCOUNT_ID)/i.test(k)).map(([, v]) => v as string)
const mask = (s: string) => { let o = s; for (const v of secrets) o = o.split(v).join('***'); return o.replace(/([?&](?:key|api_key|apikey|token|access_token)=)[^&\s"']+/gi, '$1***').replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{6,}/g, '$1***') }
const safeUrl = (u: string) => { try { const x = new URL(u); return `${x.host}${x.pathname}` } catch { return '(url)' } }

type Seen = { status?: number; url?: string; body?: string; keys?: string[]; limits: string[] }
let seen: Seen = { limits: [] }
const wrapped: typeof fetch = async (input, init) => {
  const url = String(input); const r = await fetch(input, init)
  seen = { status: r.status, url: safeUrl(url), limits: ((): string[] => { const o: string[] = []; r.headers.forEach((v, k) => { if (/ratelimit|retry-after|x-quota|rate-limit/i.test(k)) o.push(`${k}=${v}`) }); return o })() }
  try {
    if (!r.ok) seen.body = mask((await r.clone().text()).slice(0, 300))
    else if ((r.headers.get('content-type') ?? '').includes('json')) { const j = await r.clone().json(); seen.keys = j && typeof j === 'object' ? Object.keys(j).slice(0, 12) : [] }
  } catch { /* body not readable: ignore */ }
  return r
}
const ctx: Ctx = { fetch: wrapped, env, now: () => Date.now() }

interface Plan { id: string; label: string; cap: string; need: string[]; run: () => Promise<string>; note?: string }
const plans: Plan[] = []
const input: Record<string, unknown> = {
  search: { query: 'wikipedia', max: 1 }, fetch: { url: 'https://example.com/' }, llm: { prompt: 'Reply with the single word OK.', maxTokens: 64 },
  stock_video: { query: 'city', max: 1 }, stock_image: { query: 'city', max: 1 }, tts: { parts: ['Test.'] },
}
const costNote: Record<string, string> = { tavily: '1 search credit', exa: '1 search request', firecrawl: '1 credit', fetch_tavily: '1 extract credit', fetch_exa: '1 request', fetch_firecrawl: '1 credit', gemini: '1 request', groq: '1 request', openrouter: '1 request (counts toward the free-model daily cap)', workers_ai: 'a few neurons', gemini_tts: 'TTS quota (opt-in)' }
for (const [cap, list] of Object.entries(DEFAULT_CHAINS)) for (const a of list as Adapter[]) {
  if (cap === 'render' || a.localNoQuota) continue
  const optIn = a.id === 'gemini_tts'
  plans.push({ id: a.id, label: a.label, cap, need: [...a.envKeys, ...(a.id === 'openrouter' ? ['OPENROUTER_MODEL'] : [])], note: costNote[a.id] ?? (a.envKeys.length ? '1 request' : 'free, no key'),
    run: async () => {
      if (optIn && !flag('tts')) throw Object.assign(new Error('skipped: pass --tts to test'), { skip: true })
      if (a.id === 'gemini_tts') env.GEMINI_TTS_CONFIRMED = '1'
      const ac = new AbortController(); const t = setTimeout(() => ac.abort(), (a.timeoutMs ?? 30_000) + 5_000)
      try { const r = await a.call(input[cap] as never, ctx, ac.signal); if (a.isEmpty?.(r.output)) throw new ProviderError('empty', 'call succeeded but the response parsed to nothing: the response SHAPE may differ from the adapter (run with --verbose to see its top-level keys)'); return summarize(r.output) } finally { clearTimeout(t) }
    } })
}
const summarize = (o: unknown) => Array.isArray(o) ? `${o.length} item(s)` : o && typeof o === 'object' ? `ok (${Object.keys(o).slice(0, 4).join(', ')})` : 'ok'
// render: read-only checks, never dispatches
plans.push({ id: 'github_render', label: 'GitHub Actions (read-only check)', cap: 'render', need: ['GH_DISPATCH_TOKEN', 'GH_REPO'], note: 'read-only GET, nothing is dispatched',
  run: async () => {
    const h = { authorization: `Bearer ${env.GH_DISPATCH_TOKEN}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2026-03-10' }
    const r = await wrapped(`https://api.github.com/repos/${env.GH_REPO}/actions/workflows`, { headers: h })
    if (!r.ok) throw new ProviderError(r.status === 401 || r.status === 403 ? 'auth' : 'server', `HTTP ${r.status}: token needs Actions: read/write on ${env.GH_REPO}`, { status: r.status })
    const j: any = await r.json(); const names = (j.workflows ?? []).map((w: any) => w.path).join(', ')
    return `workflows visible: ${names || 'none yet (render.yml is added in Phase 5)'}`
  } })
plans.push({ id: 'github_runners', label: 'Self-hosted runner list (read-only, optional)', cap: 'render', need: ['GH_DISPATCH_TOKEN', 'GH_REPO'], note: 'needs Administration: read; only matters if you use a self-hosted runner',
  run: async () => {
    const r = await wrapped(`https://api.github.com/repos/${env.GH_REPO}/actions/runners`, { headers: { authorization: `Bearer ${env.GH_DISPATCH_TOKEN}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2026-03-10' } })
    if (!r.ok) throw new ProviderError('auth', `HTTP ${r.status}: expected unless the token has Administration: read`, { status: r.status })
    const j: any = await r.json(); return `${(j.runners ?? []).length} runner(s)`
  } })

const selected = plans.filter((p) => !only.length || only.includes(p.id))
const col = (s: string, n: number) => s.padEnd(n).slice(0, n)
console.log(`\nReelwright smoke test${file ? ` (keys from ${file.replace(/^.*[\\/]/, '')})` : ' (NO .env file found: copy .env.example to .env at the repo root)'}\n`)
let pass = 0, fail = 0, skip = 0
for (const p of selected) {
  if (p.id === 'openverse' && !only.includes('openverse')) { skip++; console.log(`${col('SKIP', 5)} ${col(p.id, 18)} ${col(p.cap, 12)} anonymous use is limited to ~10 searches per day: run with --only openverse to test it`); continue }
  const missing = p.need.filter((k) => !env[k])
  if (missing.length) { skip++; console.log(`${col('SKIP', 5)} ${col(p.id, 18)} ${col(p.cap, 12)} missing ${missing.join(', ')}`); continue }
  if (flag('list')) { console.log(`${col('READY', 5)} ${col(p.id, 18)} ${col(p.cap, 12)} would use ${p.note}`); continue }
  seen = { limits: [] }; const started = performance.now(); const took = () => `${((performance.now() - started) / 1000).toFixed(1)}s`
  try {
    const out = await p.run(); pass++
    console.log(`${col('PASS', 5)} ${col(p.id, 18)} ${col(p.cap, 12)} HTTP ${seen.status ?? '-'}  ${took()}  ${mask(out)}${seen.limits.length ? `  [${mask(seen.limits.join(' '))}]` : ''}`)
    if (flag('verbose') && seen.keys) console.log(`      response keys: ${seen.keys.join(', ')}`)
  } catch (e) {
    const err = e as Error & { skip?: boolean }
    if (err.skip) { skip++; console.log(`${col('SKIP', 5)} ${col(p.id, 18)} ${col(p.cap, 12)} ${err.message}`); continue }
    fail++; const kind = e instanceof ProviderError ? e.kind : 'error'; const status = (e instanceof ProviderError && e.opts.status) || seen.status
    console.log(`${col('FAIL', 5)} ${col(p.id, 18)} ${col(p.cap, 12)} HTTP ${status ?? '-'}  ${took()}  ${kind}: ${mask(err.message).replace(/\s+/g, ' ').slice(0, 220)}`)
    const cz = (err as { cause?: { code?: string; message?: string } }).cause; if (cz) console.log(`      cause: ${mask(`${cz.code ?? ''} ${cz.message ?? ''}`.trim())}`)
    if (flag('verbose')) { if (seen.body) console.log(`      body: ${seen.body.replace(/\s+/g, ' ')}`); if (seen.limits.length) console.log(`      headers: ${mask(seen.limits.join(' '))}`); if (seen.keys) console.log(`      response keys: ${seen.keys.join(', ')}`) }
  }
}
console.log(`\n${pass} passed, ${fail} failed, ${skip} skipped${flag('list') ? ' (list mode: no calls made)' : ''}`)
if (fail) console.log('Failures: re-run with --verbose --only <id> and send me that output (it contains no keys).')
process.exit(fail ? 1 : 0)
