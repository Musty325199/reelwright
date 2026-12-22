/**
 * ONE real topic through search -> fetch -> claim extraction -> verification, with live keys from .env. Never prints a key.
 *   npm run live -- "topic text"        full run (Gemini first, then Groq/others as the router decides)
 * Then a separate Groq-only probe on the first fetched page (so Groq's real token cost and limits are measured even when Gemini answers everything).
 * Writes core/runs/<slug>.json (git-ignored: it contains real page text).
 */
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MemoryStore, ManualInputRequired, createRouter, makeAsk, newCache, runResearch, type RouterEvent } from '../src'

const topic = process.argv.slice(2).join(' ') || 'Why Kodak filed for bankruptcy in January 2012'
const f = [resolve(process.cwd(), '../.env'), resolve(process.cwd(), '.env')].find(existsSync); const env: Record<string, string> = {}
if (f) for (const l of readFileSync(f, 'utf8').split(/\r?\n/)) { const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(l); if (m && m[2]) env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2') }
const secrets = Object.entries(env).filter(([k, v]) => v.length >= 6 && /(KEY|TOKEN|SECRET|ACCOUNT_ID)/i.test(k)).map(([, v]) => v)
const mask = (s: string) => secrets.reduce((o, v) => o.split(v).join('***'), s)

type Row = { host: string; path: string; status: number; ms: number; tokens?: string; note?: string }
const rows: Row[] = []
const rec: typeof fetch = async (input, init) => {
  const u = new URL(String(input)); const t = performance.now(); let r: Response
  try { r = await fetch(input, init) } catch (e) { rows.push({ host: u.host, path: u.pathname, status: 0, ms: Math.round(performance.now() - t), note: mask((e as Error).message) }); throw e }
  const row: Row = { host: u.host, path: u.pathname, status: r.status, ms: Math.round(performance.now() - t) }
  try {
    if ((r.headers.get('content-type') ?? '').includes('json')) {
      const j: any = await r.clone().json()
      if (j.usageMetadata) row.tokens = `in ${j.usageMetadata.promptTokenCount ?? 0} / out ${j.usageMetadata.candidatesTokenCount ?? 0} / thinking ${j.usageMetadata.thoughtsTokenCount ?? 0}`
      else if (j.usage?.prompt_tokens != null) row.tokens = `in ${j.usage.prompt_tokens} / out ${j.usage.completion_tokens}`
      else if (j.usage) row.tokens = `usage ${JSON.stringify(j.usage)}`
      if (u.host.includes('groq')) row.note = `RPD left ${r.headers.get('x-ratelimit-remaining-requests')}/${r.headers.get('x-ratelimit-limit-requests')}, TPM left ${r.headers.get('x-ratelimit-remaining-tokens')}/${r.headers.get('x-ratelimit-limit-tokens')}`
      if (!r.ok) row.note = mask(JSON.stringify(j).slice(0, 160))
    } else if (!r.ok) row.note = `${r.statusText}`
  } catch { /* not json */ }
  rows.push(row); return r
}
const events: string[] = []
const onEvent = (e: RouterEvent) => { const m = mask(JSON.stringify(e)); events.push(m); console.log('  [router]', m.slice(0, 200)) }
const mkRouter = (e: Record<string, string>) => createRouter({ store: new MemoryStore(), ctx: { fetch: rec, env: e, now: () => Date.now() }, onEvent })

const t0 = performance.now(); const router = mkRouter(env); const cache = newCache(); const ask = makeAsk(router, cache, { jobId: 'live1' })
console.log(`\nTOPIC: ${topic}\nkeys present: ${['TAVILY_API_KEY', 'GEMINI_API_KEY', 'GROQ_API_KEY'].map((k) => `${k.split('_')[0]}=${env[k] ? 'yes' : 'NO'}`).join(' ')}\n`)
let table
try { table = await runResearch(router, ask, cache, { topic, maxSources: 6, maxChars: 8000, jobId: 'live1' }) }
catch (e) { console.log('\nRESEARCH STOPPED:', mask((e as Error).message), e instanceof ManualInputRequired ? `(manual input needed at ${e.key})` : ''); }
const total = Math.round((performance.now() - t0) / 1000)

console.log(`\n=== requests (${rows.length}) total ${total}s`)
for (const r of rows) console.log(`${String(r.status).padEnd(4)} ${String(r.ms).padStart(6)} ms  ${r.host}${r.path}  ${r.tokens ?? ''} ${r.note ?? ''}`)
const by: Record<string, { n: number; fail: number; ms: number; max: number }> = {}
for (const r of rows) { const b = (by[r.host] ??= { n: 0, fail: 0, ms: 0, max: 0 }); b.n++; if (r.status === 0 || r.status >= 400) b.fail++; b.ms += r.ms; b.max = Math.max(b.max, r.ms) }
console.log('\n=== per provider host'); for (const [h, b] of Object.entries(by)) console.log(`${h.padEnd(42)} ${b.n} req, ${b.fail} failed, avg ${Math.round(b.ms / b.n)} ms, slowest ${b.max} ms`)
const prov = await router.provenance('live1'); console.log('\n=== providers that answered (router log)'); for (const p of prov) console.log(`${p.capability.padEnd(7)} ${p.provider.padEnd(14)} ${p.ok ? 'ok ' : 'FAIL'} ${String(p.ms).padStart(6)} ms ${p.kind ?? ''} ${p.fromProvider ? `(after ${p.fromProvider})` : ''} ${p.reason ? mask(p.reason).slice(0, 100) : ''}`)

if (table) {
  const c = (s: string) => table!.facts.filter((x) => x.status === s).length
  console.log(`\n=== result: ${table.sources.length} pages read, ${table.facts.length} facts: ${c('confirmed')} confirmed, ${c('single_source')} single-source, ${c('unverified')} unverified; ${table.rejected.length} claims rejected by the check; ${table.fetchFailures.length} fetch failures; ${table.disputes.length} disputes`)
  console.log('\n--- sources'); for (const s of table.sources) console.log(`${s.id} ${s.kind.padEnd(7)} origin ${s.group} ${String(s.text.length).padStart(6)} chars${s.thin ? ' THIN' : ''}  ${s.url.slice(0, 90)}`)
  console.log('\n--- fetch failures'); for (const x of table.fetchFailures) console.log(`${x.url.slice(0, 80)}  ->  ${mask(x.reason).slice(0, 140)}`)
  console.log('\n--- facts'); for (const x of table.facts) console.log(`${x.id} [${x.status}] (${new Set(x.support.map((s) => s.group)).size} origin) ${x.claim.slice(0, 110)}\n     anchors: ${x.anchors.join(' | ')}   <- ${x.reportedBy}`)
  console.log('\n--- rejected by the check'); for (const x of table.rejected) console.log(`${x.sourceId}: ${x.claim.slice(0, 90)}  => ${x.reason}`)
  console.log('\n--- disputes'); for (const d of table.disputes) console.log(`${d.topic}: ${d.values.map((v) => v.anchors.join('/')).join(' vs ')}`)
  console.log('\n--- risks'); for (const r of table.risks) console.log(`[${r.kind}] ${r.message.slice(0, 150)}`)
  mkdirSync(resolve(process.cwd(), 'runs'), { recursive: true }); writeFileSync(resolve(process.cwd(), 'runs', 'live1.json'), JSON.stringify({ topic, table, cache: { hits: cache.hits, pages: cache.pages, answers: cache.answers } }, null, 1))

  // Groq-only probe on the first fetched page: real token cost + limits for one extraction call
  const page = table.sources.find((s) => s.kind === 'page')
  if (page && env.GROQ_API_KEY) {
    console.log('\n=== Groq-only probe (same prompt as research, first page)'); const before = rows.length
    const e2 = { ...env }; delete e2.GEMINI_API_KEY; const r2 = mkRouter(e2); const c2 = newCache(); c2.hits = [{ title: page.title ?? '', url: page.url, snippet: '' }]; c2.pages[page.url] = { url: page.url, title: page.title, text: page.text }
    try { const t1 = await runResearch(r2, makeAsk(r2, c2, { jobId: 'probe' }), c2, { topic, maxSources: 1, maxChars: 8000, jobId: 'probe' }); console.log(`facts from Groq alone: ${t1.facts.length}, rejected ${t1.rejected.length}`) } catch (e) { console.log('Groq probe failed:', mask((e as Error).message).slice(0, 300)) }
    for (const r of rows.slice(before)) console.log(`${String(r.status).padEnd(4)} ${String(r.ms).padStart(6)} ms  ${r.host}${r.path}  ${r.tokens ?? ''} ${r.note ?? ''}`)
    for (const p of await r2.provenance('probe')) console.log(`${p.capability.padEnd(7)} ${p.provider.padEnd(14)} ${p.ok ? 'ok ' : 'FAIL'} ${p.ms} ms ${p.kind ?? ''} ${p.reason ? mask(p.reason).slice(0, 120) : ''}`)
  }
}
