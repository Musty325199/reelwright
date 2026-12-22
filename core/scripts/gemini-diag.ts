/** Gemini diagnosis. Reads GEMINI_API_KEY from .env, never prints it. Steps: adapter settings, DNS, TCP per address, ListModels, one generate call with timing. */
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import dns from 'node:dns/promises'
import net from 'node:net'
import { gemini } from '../src'

const envFile = [resolve(process.cwd(), '../.env'), resolve(process.cwd(), '.env')].find(existsSync)
const env: Record<string, string> = {}
if (envFile) for (const l of readFileSync(envFile, 'utf8').split(/\r?\n/)) { const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(l); if (m) env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2') }
const key = env.GEMINI_API_KEY ?? ''; const mask = (s: string) => (key ? s.split(key).join('***') : s)
const HOST = 'generativelanguage.googleapis.com'
const t0 = () => performance.now(); const ms = (a: number) => `${Math.round(performance.now() - a)} ms`
const say = (...a: unknown[]) => console.log(mask(a.join(' ')))
const cause = (e: unknown) => { const x = e as { name?: string; message?: string; cause?: { code?: string; message?: string; name?: string; errors?: { code?: string; address?: string }[] } }; const c = x.cause; return `${x.name}: ${x.message}${c ? ` | cause: ${c.name ?? ''} ${c.code ?? ''} ${c.message ?? ''}${c.errors ? ` [${c.errors.map((q) => `${q.address}:${q.code}`).join(', ')}]` : ''}` : ''}` }

say('\n== 1. adapter settings (what the smoke test uses)')
say('adapter timeout:', gemini.timeoutMs, 'ms (router default 20000 if unset) | smoke test abort: 30000 ms')
say('default model:', env.GEMINI_MODEL ?? '(none set) -> adapter default gemini-3.8-flash', '| GEMINI_MODEL in .env:', env.GEMINI_MODEL ? 'yes' : 'no')
say('endpoint: https://' + HOST + '/v1beta/models/{model}:generateContent  header x-goog-api-key')
say('key present:', key ? `yes (${key.length} chars)` : 'NO: GEMINI_API_KEY missing from .env', '| Node', process.version)
if (!key) process.exit(1)

say('\n== 2. DNS')
let addrs: { address: string; family: number }[] = []
try { const a = t0(); addrs = await dns.lookup(HOST, { all: true }); say(addrs.map((x) => `${x.address} (IPv${x.family})`).join(', '), '|', ms(a)) } catch (e) { say('DNS failed:', cause(e)) }

say('\n== 3. TCP connect to each address (5 s cap)')
for (const a of addrs) await new Promise<void>((done) => { const s = t0(); const sock = net.connect({ host: a.address, port: 443, timeout: 5000 }); sock.on('connect', () => { say(a.address, 'connected', ms(s)); sock.destroy(); done() }); sock.on('timeout', () => { say(a.address, 'TIMEOUT after 5 s'); sock.destroy(); done() }); sock.on('error', (e) => { say(a.address, 'error', e.message); done() }) })

const call = async (path: string, init: RequestInit = {}, cap = 30000) => { const s = t0(); const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), cap)
  try { const r = await fetch(`https://${HOST}${path}`, { ...init, signal: ac.signal, headers: { 'x-goog-api-key': key, ...(init.headers ?? {}) } }); const body = await r.text(); return { status: r.status, body, took: ms(s) } }
  catch (e) { return { status: 0, body: '', took: ms(s), err: cause(e) } } finally { clearTimeout(tm) } }

say('\n== 4. ListModels with this key (30 s cap)')
const lm = await call('/v1beta/models?pageSize=200')
say('HTTP', lm.status, '|', lm.took, lm.err ? `| ${lm.err}` : '')
let usable: string[] = []
if (lm.status === 200) { const j = JSON.parse(lm.body) as { models?: { name: string; supportedGenerationMethods?: string[] }[] }
  usable = (j.models ?? []).filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name.replace(/^models\//, ''))
  say(`${usable.length} models support generateContent:`); say(usable.filter((n) => /gemini/.test(n)).join('\n')) }
else if (lm.body) say(lm.body.slice(0, 400).replace(/\s+/g, ' '))

say('\n== 5. one generate call per candidate (60 s cap each; DIAG_MODELS=a,b overrides the list)')
const forced = (process.env.DIAG_MODELS ?? '').split(',').filter(Boolean)
const prefer = forced.length ? forced : [env.GEMINI_MODEL, ...usable.filter((n) => /flash/.test(n) && !/(image|tts|live|audio|embedding|robotics|computer|preview-\d|exp)/.test(n)).slice(0, 3)].filter(Boolean) as string[]
for (const m of [...new Set(prefer.length ? prefer : ['gemini-3.8-flash'])]) {
  const r = await call(`/v1beta/models/${m}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Reply with the single word OK.' }] }], generationConfig: { maxOutputTokens: 64 } }) }, 60000)
  let text = ''; try { text = (JSON.parse(r.body).candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('').trim() } catch { /* not json */ }
  say(m.padEnd(34), 'HTTP', r.status, '|', r.took, r.err ? `| ${r.err}` : '', text ? `| reply: ${text.slice(0, 40)}` : '', r.status >= 400 ? `| ${r.body.slice(0, 200).replace(/\s+/g, ' ')}` : '')
}
