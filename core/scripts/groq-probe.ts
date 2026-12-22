/** Groq limits probe: lists the models your key can use, then ONE tiny call per candidate model and prints the real rate-limit headers. Key never printed. */
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
const f = [resolve(process.cwd(), '../.env'), resolve(process.cwd(), '.env')].find(existsSync); const env: Record<string, string> = {}
if (f) for (const l of readFileSync(f, 'utf8').split(/\r?\n/)) { const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(l); if (m) env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2') }
const key = env.GROQ_API_KEY; if (!key) { console.log('GROQ_API_KEY missing'); process.exit(1) }
const H = { authorization: `Bearer ${key}`, 'content-type': 'application/json' }; const mask = (s: string) => s.split(key).join('***')
const lm = await fetch('https://api.groq.com/openai/v1/models', { headers: H }); console.log('GET /models HTTP', lm.status)
const ids: string[] = lm.ok ? ((await lm.json()) as { data: { id: string }[] }).data.map((m) => m.id).sort() : []; console.log(ids.join('\n'))
const cand = (process.env.PROBE_MODELS ?? 'openai/gpt-oss-20b,openai/gpt-oss-120b,llama-3.1-8b-instant,llama-3.3-70b-versatile').split(',').filter((m) => ids.includes(m))
console.log('\nmodel'.padEnd(30), 'HTTP  RPD(limit/left)   TPM(limit/left)   used tokens   ms   reset-req')
for (const model of cand) {
  const t = performance.now(); const r = await fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: H, body: JSON.stringify({ model, messages: [{ role: 'user', content: 'Reply OK.' }], max_completion_tokens: 16 }) })
  const h = (k: string) => r.headers.get(k) ?? '-'; let used = '-'; let err = ''
  try { const j: any = await r.json(); used = j.usage ? `${j.usage.prompt_tokens}+${j.usage.completion_tokens}` : '-'; if (!r.ok) err = mask(JSON.stringify(j).slice(0, 200)) } catch { /* not json */ }
  console.log(model.padEnd(29), String(r.status).padEnd(5), `${h('x-ratelimit-limit-requests')}/${h('x-ratelimit-remaining-requests')}`.padEnd(20), `${h('x-ratelimit-limit-tokens')}/${h('x-ratelimit-remaining-tokens')}`.padEnd(17), used.padEnd(13), `${Math.round(performance.now() - t)}`.padEnd(5), h('x-ratelimit-reset-requests'), err)
}
