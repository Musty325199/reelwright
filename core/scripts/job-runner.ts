// @ts-nocheck
/**
 * Runs inside the PRIVATE jobs repo's workflows (the public engine is checked out next to it). Keys come from that repo's Actions secrets as environment
 * variables; nothing is printed with a key in it. Files are read and written under JOBS_ROOT (the checkout of the jobs repo).
 *   tsx scripts/job-runner.ts run <id> <kind> '<payload json>'            topics | research | script
 *   tsx scripts/job-runner.ts approve <id> <facts|script> [hash] ['<reviewed json array>']
 *   tsx scripts/job-runner.ts render-prep <id> <scriptJobId> [captions]    writes jobs/<id>/job.json after re-checking the approval; exit 4 if refused
 *   tsx scripts/job-runner.ts status <id> <kind> <state> [message] [releaseJson]
 * The logic lives in src/jobs.ts and is tested with injected fakes (tests/jobs.test.ts); this file only wires the real router and the files.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { createRouter, MemoryStore, makeAsk, newCache, STARTER_PRESETS, findTopics, runResearch, buildScript, runJob, approveJob, buildRenderJob, setStatus, P, ID_RE, type JobFs, type JobKind } from '../src'

const ROOT = resolve(process.env.JOBS_ROOT ?? '.')
const fs: JobFs = { read: async (p) => { const f = resolve(ROOT, p); return existsSync(f) ? readFileSync(f, 'utf8') : null }, write: async (p, t) => { const f = resolve(ROOT, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, t) } }
const now = () => new Date().toISOString()
const KEYS = ['TAVILY_API_KEY', 'GEMINI_API_KEY', 'GROQ_API_KEY', 'PIXABAY_API_KEY']
const env: Record<string, string> = {}; for (const k of KEYS) if (process.env[k]) env[k] = process.env[k]!
const secrets = Object.values(env).filter((v) => v.length >= 6); const mask = (s: string) => secrets.reduce((o, v) => o.split(v).join('***'), String(s))
const [cmd, id, a3, a4, a5] = process.argv.slice(2)
if (!id || !ID_RE.test(id)) { console.error('Bad job id.'); process.exit(2) }

if (cmd === 'run') {
  const kind = a3 as JobKind; let input: Record<string, unknown> = {}; try { input = JSON.parse(a4 || '{}') } catch { console.error('The payload is not JSON.'); process.exit(2) }
  const router = createRouter({ store: new MemoryStore(), ctx: { fetch: (i, o) => fetch(i, o), env, now: () => Date.now() }, onEvent: (e) => console.log('  [router]', mask(JSON.stringify(e)).slice(0, 160)) })
  const cache = newCache(); const ask = makeAsk(router, cache, { jobId: id })
  const niche = () => STARTER_PRESETS.find((p) => p.id === (input.niche ?? 'starter-business-collapse')) ?? STARTER_PRESETS[0]
  const missing = KEYS.slice(0, 3).filter((k) => !env[k])
  if (missing && missing.length && kind !== 'render') { await setStatus(fs, now, id, kind, { state: 'failed', message: `Missing Actions secret(s): ${missing.join(', ')}. Add them in the jobs repo (Settings, Secrets and variables, Actions).` }); console.error('missing secrets'); process.exit(0) }
  const deps = {
    fs, now, mask,
    summarise: (t) => ({ factList: t.facts.map((f) => ({ id: f.id, claim: f.claim, status: f.metadata ? 'metadata' : f.status, reportedBy: f.reportedBy, url: f.url, quote: String(f.quote ?? '').slice(0, 240), dispute: f.dispute })) }),
    topics: async (i) => { const n = niche(); return findTopics(router, ask, { niche: { name: n.name, audience: n.audience, tone: n.tone, visualLanguage: n.visualLanguage }, channel: { name: String(i.channel), about: String(i.about ?? '') }, covered: (i.covered ?? []) as string[], exclude: (i.exclude ?? []) as string[], count: 5, maxSearches: Math.min(12, Number(i.cap ?? 12)), jobId: id }) },
    research: async (i) => runResearch(router, ask, cache, { topic: String(i.topic), urls: (i.urls ?? []) as string[], maxSources: Math.min(20, Number(i.maxSources ?? 16)), jobId: id, spread: { providers: ['gemini', 'groq', 'groq_120b', 'groq_qwen'], weights: { gemini: 3 }, workers: { gemini: 2 }, gapMs: { groq: 35_000, groq_120b: 35_000, groq_qwen: 35_000 }, charsFor: { groq: 6000, groq_120b: 6000, groq_qwen: 6000 } } }),
    script: async (table, i) => buildScript(ask, table, niche(), (i.format as 'long' | 'short') ?? 'long'),
  }
  const st = await runJob(deps, id, kind, input); console.log(`job ${id} ${kind}: ${st.state}${st.message ? ' - ' + st.message : ''}`)
} else if (cmd === 'approve') {
  const reviewed = a5 ? JSON.parse(a5) : []; const r = await approveJob(fs, now, { id, what: a3 as 'facts' | 'script', scriptHash: a4 || undefined, reviewed })
  if (!r.ok) { console.error(r.message); await setStatus(fs, now, id, (JSON.parse((await fs.read(P.status(id))) ?? '{"kind":"script"}').kind), { message: `Approval refused: ${r.message}` }); process.exit(0) } console.log(`approved ${a3} for ${id}`)
} else if (cmd === 'render-prep') {
  const r = await buildRenderJob(fs, id, a3, { captions: a4 || undefined })
  if (!r.ok) { await setStatus(fs, now, id, 'render', { state: 'failed', message: r.message }); console.error(r.message); process.exit(4) }
  await fs.write(P.job(id), JSON.stringify(r.job, null, 1) + '\n'); await setStatus(fs, now, id, 'render', { state: 'running', step: 'making the voice and the video' }); console.log('render job file written')
} else if (cmd === 'status') {
  const patch = { state: a4 as never, message: a5 || undefined, ...(process.argv[7] ? { release: JSON.parse(process.argv[7]) } : {}) }; await setStatus(fs, now, id, a3 as JobKind, patch); console.log(`status ${id}: ${a4}`)
} else { console.error('unknown command'); process.exit(2) }
