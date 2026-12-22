// @ts-nocheck
/**
 * Phase 4 live run: ONE real true-crime topic through research (spread over Gemini + the three Groq models), the script generator and the checks. Never prints a key.
 *   npm run live:crime -- "topic"
 * Writes core/runs/crime1.json (git-ignored). Rendering is never started: the approval gate is only exercised as a dry run.
 */
/* (harness copied from live-research.ts)
 * ONE real topic through search -> fetch -> claim extraction -> verification, with live keys from .env. Never prints a key.
 *   npm run live -- "topic text"        full run (Gemini first, then Groq/others as the router decides)
 * Then a separate Groq-only probe on the first fetched page (so Groq's real token cost and limits are measured even when Gemini answers everything).
 * Writes core/runs/<slug>.json (git-ignored: it contains real page text).
 */
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MemoryStore, ManualInputRequired, ApprovalBlocked, ApprovalRequired, STARTER_PRESETS, approveScript, buildScript, createRouter, makeAsk, newCache, runResearch, supportByParagraph, TIER_LABEL, type RawReply, type RouterEvent } from '../src'

const topic = process.argv.slice(2).join(' ') || 'The collapse of MoviePass and its parent company Helios and Matheson Analytics'
const SEED = ['https://business.ftc.gov/system/files/documents/cases/1923000_-_moviepass_order_final.pdf','https://www.ftc.gov/news-events/news/press-releases/2021/10/ftc-finalizes-settlement-operators-moviepass-related-allegations-they-blocked-subscribers-using','https://search.ftc.gov/news-events/news/press-releases/2021/06/operators-moviepass-subscription-service-agree-settle-ftc-allegations-they-limited-usage-failed','https://www.justice.gov/criminal/criminal-vns/case/united-states-v-theodore-farnsworth-and-j-michell-lowe','https://www.sec.gov/enforcement-litigation/litigation-releases/lr-26207','https://fortune.com/2022/11/08/how-the-demise-of-moviepasss-first-rendition-turned-into-a-scandal/','https://variety.com/2021/film/news/moviepass-ftc-settlement-deceptive-practices-1234990526'].concat(process.env.EDGAR ? ['https://www.sec.gov/Archives/edgar/data/1040792/000121390018004551/f10k2017_heliosandmatheson.htm','https://www.sec.gov/Archives/edgar/data/1040792/000121390019004481/f10q0918a1_heliosandmath.htm','https://www.sec.gov/Archives/edgar/data/1040792/000121390019004323/extf10k2018_heliosandmath.htm'] : [])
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


const RUN = process.env.RUN_NAME ?? 'moviepass'; if (process.env.GROQ_ONLY) delete env.GEMINI_API_KEY
const t0 = performance.now(); const router = mkRouter(env); const cache = newCache(); const raw: RawReply[] = []
const ask = makeAsk(router, cache, { jobId: 'moviepass', onRaw: (r) => raw.push(r) })
const niche = STARTER_PRESETS.find((p) => p.id === 'starter-business-collapse')!
console.log(`\nTOPIC: ${topic}\nkeys present: ${['TAVILY_API_KEY', 'GEMINI_API_KEY', 'GROQ_API_KEY'].map((k) => `${k.split('_')[0]}=${env[k] ? 'yes' : 'NO'}`).join(' ')}\n`)
let table; let draft: any; let tResearch = 0; let tScript = 0
try {
  if (process.env.RESUME) { // RESUME=1: rebuild the research OFFLINE from the saved run (pages + model answers), then make live calls for the script only
    const saved = JSON.parse(readFileSync(resolve(process.cwd(), 'runs', (process.env.RESUME_FROM ?? 'moviepass') + '.json'), 'utf8')); cache.hits = saved.cache.hits; cache.pages = saved.cache.pages; cache.answers = saved.cache.answers; if (process.env.REGEN) for (const k of Object.keys(cache.answers)) if (/^(packaging|outline|script)/.test(k)) delete cache.answers[k]; console.log('RESUME: research rebuilt from runs/crime1.json, no research calls')
    table = await runResearch(router, ask, cache, { topic, urls: SEED, primaryQueries: false, maxSources: 20, jobId: 'moviepass' })
  } else table = await runResearch(router, ask, cache, { topic, urls: SEED, maxSources: 16, jobId: 'moviepass', spread: { providers: process.env.GROQ_ONLY ? ['groq', 'groq_120b', 'groq_qwen'] : ['gemini', 'groq', 'groq_120b', 'groq_qwen'], weights: { gemini: 3 }, workers: { gemini: 2 }, gapMs: { groq: 35_000, groq_120b: 35_000, groq_qwen: 35_000 }, charsFor: { groq: 6000, groq_120b: 6000, groq_qwen: 6000 } } })
  tResearch = Math.round((performance.now() - t0) / 1000)
  const t1 = performance.now(); draft = undefined as any /* research only: no script is written */; tScript = Math.round((performance.now() - t1) / 1000)
} catch (e) { console.log('\nSTOPPED:', mask((e as Error).message), e instanceof ManualInputRequired ? `(manual input needed at ${e.key})` : '') }
const total = Math.round((performance.now() - t0) / 1000)
mkdirSync(resolve(process.cwd(), 'runs'), { recursive: true }); writeFileSync(resolve(process.cwd(), 'runs', `${RUN}.json`), JSON.stringify({ topic, table, draft, cache: { hits: cache.hits, pages: cache.pages, answers: cache.answers }, raw }, null, 1))

console.log(`=== TIMING: research ${tResearch}s, script ${tScript}s, total ${total}s; ${rows.length} HTTP requests`)
const by: Record<string, { n: number; fail: number; ms: number; tin: number; tout: number }> = {}
for (const r of rows) { const b = (by[r.host] ??= { n: 0, fail: 0, ms: 0, tin: 0, tout: 0 }); b.n++; if (r.status === 0 || r.status >= 400) b.fail++; b.ms += r.ms; const m = /in (\d+) \/ out (\d+)/.exec(r.tokens ?? ''); if (m) { b.tin += +m[1]; b.tout += +m[2] } }
console.log('\n=== per host'); for (const [h, b] of Object.entries(by)) console.log(`${h.padEnd(40)} ${String(b.n).padStart(3)} req ${String(b.fail).padStart(2)} failed  avg ${String(Math.round(b.ms / b.n)).padStart(5)} ms  tokens in ${b.tin} / out ${b.tout}`)
const prov = await router.provenance('moviepass'); const byProv: Record<string, { ok: number; fail: number }> = {}
for (const p of prov) { const b = (byProv[`${p.capability}:${p.provider}`] ??= { ok: 0, fail: 0 }); p.ok ? b.ok++ : b.fail++ }
console.log('\n=== router: who answered'); for (const [k, v] of Object.entries(byProv)) console.log(`${k.padEnd(26)} ok ${v.ok}  failed ${v.fail}`)
console.log('failures:'); for (const p of prov.filter((x) => !x.ok)) console.log(`  ${p.capability} ${p.provider} ${p.kind ?? ''} ${mask(p.reason ?? '').slice(0, 130)}`)
console.log(`\nGroq headers seen (last per model):`); for (const r of rows.filter((x) => x.host.includes('groq')).slice(-4)) console.log(`  ${r.note}`)
console.log(`\nllm calls (answers kept): ${Object.keys(cache.answers).length}; raw replies logged: ${raw.length}; invalid replies: ${raw.filter((r) => !r.ok).length}`)
for (const r of raw.filter((x) => !x.ok)) console.log(`  INVALID ${r.key} via ${r.provider}: ${(r.errors ?? []).join('; ').slice(0, 160)}`)

if (table) {
  const c = (s: string) => table!.facts.filter((x) => x.status === s).length
  console.log(`\n=== RESEARCH: ${table.sources.length} pages, ${table.facts.length} facts: ${c('confirmed')} confirmed, ${c('disputed')} disputed, ${c('single_source')} single-source, ${c('low_quality')} low-quality, ${c('unverified')} unverified; ${table.rejected.length} rejected; ${table.fetchFailures.length} fetch failures; ${table.disputes.length} disputes (${table.disputes.filter((d) => d.blocking).length} blocking)`)
  console.log('\n--- sources'); for (const s of table.sources) console.log(`${s.id} ${s.kind.padEnd(7)} ${TIER_LABEL[s.tier].padEnd(14)} origin ${s.group} ${String(s.text.length).padStart(6)} chars${s.thin ? ' THIN' : ''}${s.counts ? '' : ' not counted'}  ${s.url.slice(0, 80)}`)
  console.log('\n--- fetch failures'); for (const x of table.fetchFailures) console.log(`${x.url.slice(0, 70)}  ->  ${mask(x.reason).slice(0, 110)}`)
  console.log('\n--- people (legal status as the PROGRAM recorded it)'); for (const p of table.people) console.log(`${p.name.padEnd(26)} ${p.role.padEnd(18)} ${p.legalStatus.padEnd(11)} "${p.quote.slice(0, 110)}"`)
  console.log('\n--- disputes'); for (const d of table.disputes) console.log(`${d.blocking ? 'BLOCKING' : 'note    '} ${d.topic}: ${d.values.map((v) => `${v.display} (${v.sources.map((s) => s.domain).join(',')})`).join(' vs ')}`)
  console.log('\n--- facts'); for (const x of table.facts) console.log(`${x.id} ${x.status.padEnd(13)} ${TIER_LABEL[x.tier].padEnd(13)} ${x.claim.slice(0, 120)}${x.contradictedBy?.length ? '  [' + x.contradictedBy[0].slice(0, 70) + ']' : ''}`)
  console.log('\n--- rejected by the check'); for (const x of table.rejected) console.log(`${x.sourceId}: ${x.claim.slice(0, 90)} => ${x.reason}`)
}
if (table && draft) {
  console.log('\n=== PACKAGING'); for (const [k, xs] of [['HOOK', draft.packaging.hooks], ['TITLE', draft.packaging.titles]] as const) for (const o of xs) console.log(`${k} ${o.ok ? 'ok     ' : 'FLAGGED'} [${o.factIds.join(',')}] ${o.text}${o.problems.length ? '\n        problems: ' + o.problems.map((p) => p.message).join(' | ') : ''}`)
  console.log('\n=== OUTLINE'); console.log('promise:', draft.outline.promise); for (const [i, ch] of draft.outline.chapters.entries()) console.log(`ch${i + 1} ${ch.title} [${ch.factIds.join(',')}] rehook: ${ch.rehook}`); console.log('payoff:', draft.outline.payoff)
  console.log(`\n=== SCRIPT (${draft.sentences.length} sentences, ${draft.repairs} repair round(s))`); draft.sentences.forEach((s, i) => console.log(`${String(i + 1).padStart(2)} [${(s.beat ?? '').padEnd(8)}] (${s.factIds.join(',')}) ${s.text}`))
  console.log(`\ncheck ok: ${draft.check.ok}; errors ${draft.check.errors.length}; warnings ${draft.check.warnings.length}; review flags: ${draft.check.reviewFlags.map((f) => `${f.name} (${f.legalStatus}, sentences ${f.sentences.join('/')})`).join('; ') || 'none'}`)
  for (const e of draft.check.errors) console.log(`  ERROR s${e.sentence} ${e.rule}: ${e.message.slice(0, 170)}`)
  for (const w of draft.check.warnings) console.log(`  WARN  s${w.sentence} ${w.rule}: ${w.message.slice(0, 170)}`)
  console.log(`structure: chapters ${draft.structure.chapters}, rehooks ${draft.structure.rehooks}, framing-filler ${Math.round(draft.structure.framingShare * 100)}%, used ${draft.structure.usedFacts}/${draft.structure.usableFacts} usable facts; warnings: ${draft.structure.warnings.map((w) => w.rule).join(', ') || 'none'}`)
  console.log('\n=== approval gate (dry run, nothing is voiced or rendered)')
  const store = new MemoryStore(); const r2 = createRouter({ store, ctx: { fetch: rec, env: {}, now: () => Date.now() } })
  try { await r2.run('tts', { text: 'x' }, { jobId: 'moviepass' }) } catch (e) { console.log('tts before approval ->', e instanceof ApprovalRequired ? 'REFUSED (ApprovalRequired)' : String(e)) }
  try { await approveScript(store, 'moviepass', draft.sentences, table, { safety: 'true_crime' }); console.log('approve without review ->', 'APPROVED (no flagged people)') } catch (e) { console.log('approve without review ->', e instanceof ApprovalBlocked ? `BLOCKED: ${e.message}` : String(e)) }
}
