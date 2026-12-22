// @ts-nocheck
/** Find topics, one batch, live. Prints the cost BEFORE running and the searches actually used AFTER. Never prints a key. vidIQ is never called.
 *   npx tsx scripts/topics.ts --channel "Went Dark" --niche starter-business-collapse --covered "MoviePass" [--exclude "title;title"] [--cap 12] [--out ../app/src/data/topics-wentdark.json]
 */
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const f = [resolve(process.cwd(), '../.env'), resolve(process.cwd(), '.env')].find(existsSync); const env: Record<string, string> = {}
if (f) for (const l of readFileSync(f, 'utf8').split(/\r?\n/)) { const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(l); if (m && m[2]) env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2') }
const secrets = Object.entries(env).filter(([k, v]) => v.length >= 6 && /(KEY|TOKEN|SECRET|ACCOUNT_ID)/i.test(k)).map(([, v]) => v)
const mask = (s: string) => secrets.reduce((o, v) => o.split(v).join('***'), s)


import { createRouter, MemoryStore, makeAsk, newCache, STARTER_PRESETS, findTopics, estimateTopics, budgetWarnings } from '../src'
const arg = (n: string, d = '') => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1] }
const channel = arg('channel', 'Went Dark'); const nicheId = arg('niche', 'starter-business-collapse'); const covered = arg('covered').split(';').map((x) => x.trim()).filter(Boolean); const exclude = arg('exclude').split(';').map((x) => x.trim()).filter(Boolean); const cap = +arg('cap', '12')
const niche = STARTER_PRESETS.find((p) => p.id === nicheId)!
const est = estimateTopics(5, cap); console.log('COST BEFORE RUNNING:', JSON.stringify(est), 'warnings:', budgetWarnings(est).join(' | ') || 'none')
let searches = 0, llm = 0
const counting: typeof fetch = async (input, init) => { const h = new URL(String(input)).host; if (h.includes('tavily')) searches++; if (/groq|googleapis|openrouter/.test(h)) llm++; return fetch(input, init) }
const router = createRouter({ store: new MemoryStore(), ctx: { fetch: counting, env, now: () => Date.now() }, onEvent: (e) => console.log('  [router]', mask(JSON.stringify(e)).slice(0, 160)) })
const raw = []; const ask = makeAsk(router, newCache(), { jobId: 'topics', onRaw: (r) => raw.push(r) })
const run = await findTopics(router, ask, { niche: { name: niche.name, audience: niche.audience, tone: niche.tone, visualLanguage: niche.visualLanguage }, channel: { name: channel, about: 'tech and business collapse documentaries, long form' }, covered, exclude, count: 5, maxSearches: cap, jobId: 'topics' })
console.log('\nHTTP calls counted: Tavily searches', searches, '| model requests', llm, '| findTopics reports searchesUsed', run.searchesUsed, 'of cap', run.searchCap)
for (const c of run.candidates) console.log(`${c.rank}. ${c.title} [${c.strength.verdict}] ${c.strength.basis}`)
for (const d of run.dropped) console.log('dropped:', d.title, '-', d.reason)
const outFile = arg('out'); const strip = (r) => ({ ...r, candidates: r.candidates.map(({ hits, ...c }) => c) }); const payload = { channel, niche: { id: nicheId, name: niche.name }, covered, exclude, ranAt: new Date().toISOString(), estimate: est, httpSearches: searches, httpModelRequests: llm, run: strip(run) }; const full = { ...payload, hitsByTopic: run.candidates.map((c) => ({ title: c.title, hits: c.hits })) }
mkdirSync(resolve(process.cwd(), 'runs'), { recursive: true }); writeFileSync(resolve(process.cwd(), 'runs', `topics-${Date.now()}.json`), JSON.stringify({ ...full, raw }, null, 1))
if (outFile) writeFileSync(resolve(process.cwd(), outFile), JSON.stringify(payload))
