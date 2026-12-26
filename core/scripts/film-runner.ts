// @ts-nocheck
/**
 * Runs inside the private jobs repo's film workflow. Keys come from its Actions secrets; the logic lives in src/film.ts and src/filmjob.ts (tested with fakes).
 *   film-runner.ts story <id> '<input json>' | rewrite <id> '{"note"}' | board <id> '{"hash","text"}' | fix <id> '{"fixes":[{scene,note}]}'
 *   film-runner.ts render <id> '{"boardRev","title"}'            prints parts= and seconds= to GITHUB_OUTPUT
 *   film-runner.ts board-ready <id> <project dir> [filesJson]    after the voice and the previews
 *   film-runner.ts done <id> <filesJson> [credits file] [minutes]  |  fail <id> <message>  |  index
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, appendFileSync, rmSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { spawn } from 'node:child_process'
import { Router, DEFAULT_CHAINS, geminiModel, patient, ownAi, MemoryStore, makeAsk, newCache, runResearch, filmStory, filmRewrite, filmResume, filmUseScript, filmStop, filmContinueBoard, filmBusy, writerModel, strongAsk, filmApproveScript, rankStart, rankReady, findStart, findReady, loadFilm, filmFix, filmRender, filmMade, filmBoardReady, filmDone, filmFail, filmIndex, ID_RE, runTopicSearch, realArticle, youtube } from '../src'
const ROOT = resolve(process.env.JOBS_ROOT ?? '.'), now = () => new Date().toISOString()
const fs = { read: async (p) => { const f = resolve(ROOT, p); return existsSync(f) ? readFileSync(f, 'utf8') : null }, write: async (p, t) => { const f = resolve(ROOT, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, t) } }
const env = {}; for (const k of ['TAVILY_API_KEY', 'GEMINI_API_KEY', 'GROQ_API_KEY', 'PIXABAY_API_KEY', 'YOUTUBE_API_KEY']) if (process.env[k]) env[k] = process.env[k]
const secrets = Object.values(env).filter((v) => v.length >= 6), mask = (s) => secrets.reduce((o, v) => o.split(v).join('***'), String(s))
const [cmd, id, a, b, c] = process.argv.slice(2); const out = (o) => { const t = Object.entries(o).map(([k, v]) => `${k}=${v}`).join('\n') + '\n'; if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, t); console.log(t.trim()) }
if (cmd === 'index') { const d = resolve(ROOT, 'films'); const L = existsSync(d) ? readdirSync(d).filter((x) => ID_RE.test(x) && existsSync(resolve(d, x, 'film.json'))).map((x) => JSON.parse(readFileSync(resolve(d, x, 'film.json'), 'utf8'))) : []; mkdirSync(d, { recursive: true }); writeFileSync(resolve(d, 'index.json'), JSON.stringify({ films: filmIndex(L) }) + '\n'); console.log(`${L.length} films`); process.exit(0) }
if (!id || !ID_RE.test(id)) { console.error('Bad film id.'); process.exit(2) }
const J = (s) => { try { return JSON.parse(s || '{}') } catch { console.error('Not JSON.'); process.exit(2) } }
// last in line: a model on this very machine, so the studio can always finish
const startOwn = () => new Promise((ok, no) => { console.log('Every free AI service is used up: starting the own AI'); const p = spawn('bash', [resolve(import.meta.dirname, '../../film/ci/own-ai.sh')], { stdio: ['ignore', 'inherit', 'inherit'] }); p.on('error', no); p.on('exit', (c) => (c ? no(new Error(`exit ${c}`)) : ok())) })
const router = new Router({ ...DEFAULT_CHAINS, llm: [...DEFAULT_CHAINS.llm.map((x) => (x.id.startsWith('groq') ? patient(x) : x)), writerModel('gemini_38', 'gemini-3.8-flash'), writerModel('gemini_37', 'gemini-3.7-flash'), writerModel('gemini_4h', 'gemini-4-hydrogen'), geminiModel('gemini_36', 'gemini-3.6-flash'), geminiModel('gemini_35', 'gemini-3.5-flash'), geminiModel('gemini_3f', 'gemini-3-flash-preview'), ownAi(startOwn)] }, { store: new MemoryStore(), ctx: { fetch: (i, o) => fetch(i, o), env, now: () => Date.now() }, onEvent: (e) => console.log('  [router]', mask(JSON.stringify(e)).slice(0, 200)) }); const cache = newCache(), ask0 = makeAsk(router, cache, { jobId: id, onRaw: (r) => console.log(`  [reply] ${r.key} ${r.provider} ok=${r.ok} ${r.ok ? '' : (r.errors ?? []).join('; ').slice(0, 200) + ' | ' + ((t, at) => (at ? t.slice(Math.max(0, at - 260), at + 200) : t.slice(0, 700)))(mask(r.text ?? ''), Number(/position (\d+)/.exec((r.errors ?? []).join(' '))?.[1] ?? 0)).replace(/\s+/g, ' ')}`) })
// Groq's free models allow 8,000 tokens a minute, so calls are spaced instead of failing over to a weaker model
let last = 0; const ask = async (k, s, i, o) => { const n = Date.now(), gap = Number(process.env.ASK_GAP_MS ?? 14000); if (n - last < gap) await new Promise((r) => setTimeout(r, gap - (n - last))); last = Date.now(); return ask0(k, s, i, o) }
const strong0 = strongAsk(ask, { onWait: (at) => filmBusy(fs, now, id, at), now: () => Date.now(), wait: (ms) => new Promise((r) => setTimeout(r, ms)), log: (s) => console.log('  [writer]', s), waits: [] })
// answers already paid for are kept while a film waits, and dropped once its script is there
const DRAFT = `films/${id}/draft.json`; if (cmd === 'resume' && existsSync(resolve(ROOT, DRAFT))) Object.assign(cache.answers, JSON.parse(readFileSync(resolve(ROOT, DRAFT), 'utf8')))
const saveDraft = () => fs.write(DRAFT, JSON.stringify(Object.fromEntries(Object.entries(cache.answers).filter(([k]) => /^(story|rewrite)/.test(k)))) + '\n')
// saved after every answer, so Stop never throws away writing that is already paid for
const strong = async (k, s, i, o) => { const r = await strong0(k, s, i, o); if (/^(story|rewrite)/.test(k) && /^(story|rewrite|resume)$/.test(cmd)) await saveDraft(); return r }
const keep = async (f) => { if (f?.state === 'paused' && f.stage === 'story') await saveDraft(); else if (existsSync(resolve(ROOT, DRAFT))) rmSync(resolve(ROOT, DRAFT)) }
const research = (topic) => runResearch(router, ask0, cache, { topic, maxSources: 9, jobId: id, spread: { providers: ['gemini', 'groq', 'groq_120b', 'groq_qwen'], weights: { gemini: 3 }, workers: { gemini: 2 }, gapMs: { groq: 35_000, groq_120b: 35_000, groq_qwen: 35_000 }, charsFor: { groq: 6000, groq_120b: 6000, groq_qwen: 6000 } } })
const deps = { fs, now, ask: strong, research, mask, log: (s) => console.log(mask(s)) }; const say = (f) => console.log(`film ${id}: ${f?.state} ${f?.stage}${f?.message ? ' - ' + f.message : ''}`)
// a recording that came before any script was already listened to by the workflow (own.py hear)
if (cmd === 'topics') { const inp = J(a), P = `topics/${id}.json`; try { inp.skip = [...(inp.skip ?? []), ...JSON.parse(await fs.read('films/index.json')).films.map((f) => f.title)] } catch { /* no films yet */ } const t = await runTopicSearch({ ask, check: realArticle(fetch), get: youtube(env.YOUTUBE_API_KEY, fetch), now: () => new Date(), write: (t) => fs.write(P, JSON.stringify(t, null, 1) + '\n'), mask }, id, inp); console.log(`topics ${t.state} ${t.message ?? ''} ${JSON.stringify(t.looked ?? {})} ideas=${t.ideas?.length ?? 0}`) }
else if (cmd === 'story') { const inp = J(a), H = process.env.HEARD; if (inp.recording && !inp.lines && H && existsSync(H)) { const t = readFileSync(H, 'utf8').trim(); if (t.startsWith('Error:')) inp.heardError = t.slice(6).trim(); else inp.lines = t } const f = await filmStory(deps, id, inp); await keep(f); say(f); out({ ok: f.state === 'waiting' }) }
else if (cmd === 'rewrite') { const f = await filmRewrite(deps, id, String(J(a).note ?? '')); await keep(f); say(f); out({ ok: true }) }
else if (cmd === 'resume' && J(a).made) { const r = await filmMade(fs, now, id, J(a).made); say(r.film); out({ ok: r.ok }) }
else if (cmd === 'resume' && typeof J(a).script === 'string') { const f = await filmUseScript(deps, id, J(a).script); await keep(f); say(f); out({ ok: true }) }
else if (cmd === 'resume') { const f = await filmResume(deps, id); await keep(f); say(f); out({ ok: true }) }
else if (cmd === 'stop') { say(await filmStop(fs, now, id)) }
else if (cmd === 'board' && J(a).find) { const r = await findStart(deps, id, J(a).find); say(r.film); out({ ok: r.ok, scenes: '' }) }
else if ((cmd === 'board' || cmd === 'fix') && J(a).rank) { const r = await rankStart(deps, id, J(a).rank); say(r.film); out({ ok: r.ok, scenes: r.ok && cmd === 'fix' ? 'all' : '' }) }
else if (cmd === 'board' && J(a).continue) { const r = await filmContinueBoard(deps, id); say(r.film); out({ ok: r.ok, scenes: '' }) }
else if (cmd === 'board') { const r = await filmApproveScript(deps, id, J(a)); say(r.film); out({ ok: r.ok, scenes: '' }) }
else if (cmd === 'fix') { const r = await filmFix(deps, id, J(a).fixes ?? []); say(r.film); out({ ok: true, scenes: r.changed.join(',') || 'none' }) }
else if (cmd === 'render') { const r = await filmRender(fs, now, id, J(a)); if (!r.ok) console.log(r.message); out({ ok: r.ok, parts: r.parts, list: JSON.stringify(Array.from({ length: r.parts }, (_, i) => i)), seconds: r.seconds }) }
else if (cmd === 'board-ready') { if ((await loadFilm(fs, id))?.find) { say(await findReady(fs, now, id, JSON.parse(readFileSync(resolve(a, 'found.json'), 'utf8')), b ? J(b) : {})); process.exit(0) } const L = JSON.parse(readFileSync(resolve(a, 'lines.json'), 'utf8')); if ((await loadFilm(fs, id))?.rank) say(await rankReady(fs, now, id, { seconds: L.duration, files: b ? J(b) : {} })); else say(await filmBoardReady(fs, now, id, { seconds: L.duration, files: b ? J(b) : {} })) }
else if (cmd === 'done') { say(await filmDone(fs, now, id, { files: J(a), credits: b && existsSync(b) ? readFileSync(b, 'utf8').trim() : undefined, tookMinutes: c ? Number(c) : undefined })) }
else if (cmd === 'fail') { await filmFail(fs, now, id, a ?? 'It stopped unexpectedly.') }
else { console.error('unknown command'); process.exit(2) }
process.exit(0)
