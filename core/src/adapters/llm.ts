/* Re-read from official references on 2026-12-22:
 *  Gemini      https://aistudio.google.com/api-reference/generate-content  (ai.google.dev redirects here). POST v1beta/models/{model}:generateContent, header x-goog-api-key,
 *              body contents/systemInstruction/generationConfig.maxOutputTokens/responseMimeType/responseJsonSchema. gemini-2.5-* are DEPRECATED; model is env-configurable.
 *  2026-12-22 live check with a real key: ListModels works; gemini-3.8/3.7/3.5-flash returned 503 "high demand" (one after 38 s); gemini-3.5-flash-lite and gemini-3.1-flash-lite answered in <1 s; gemini-2.5-flash is 404 for new keys. Default = gemini-3.5-flash-lite; the adapter retries once on a hang or 503.
 *  Groq        https://console.groq.com/docs/api-reference#chat-create  max_completion_tokens (max_tokens deprecated); headers x-ratelimit-*-requests = per DAY; retry-after on 429
 *  OpenRouter  https://openrouter.ai/docs/api-reference/chat-completion  max_completion_tokens; error {error:{code,message}}. Free model ids rotate: no default, pick from /collections/free-models
 *  Workers AI  https://developers.cloudflare.com/workers-ai/get-started/rest-api/ + /models/gpt-oss-20b/ + /platform/pricing/ : messages+max_tokens confirmed; response field not documented (parse accepts two shapes); some models are paid-only
 *  GitHub Models: RETIRED 2026-07-30 (https://docs.github.com/en/rest/models/inference). Removed from the chain.
 * Mock-tested only until keys exist. */
import { type HttpSpec, httpAdapter, num } from '../http'
import { type Adapter, type LlmIn, type LlmOut, ProviderError } from '../types'

const oaiBody = (model: string, i: LlmIn) => JSON.stringify({ model, max_completion_tokens: i.maxTokens ?? 2048, messages: [...(i.system ? [{ role: 'system', content: i.system }] : []), { role: 'user', content: i.prompt }] })
/** Groq: ask for JSON the way each model supports it (measured: without this, Groq models answered in markdown). gpt-oss: JSON Schema mode + low reasoning effort (reasoning tokens count against the 8K tokens/minute); others: JSON object mode. */
const groqBody = (model: string, i: LlmIn) => { const b = JSON.parse(oaiBody(model, i)); const oss = /gpt-oss/.test(model)
  if (oss) b.reasoning_effort = i.effort ?? 'low'
  if (i.jsonSchema) b.response_format = oss ? { type: 'json_schema', json_schema: { name: 'reply', schema: relaxSchema(i.jsonSchema) } } : { type: 'json_object' }
  return JSON.stringify(b) }
const oaiParse = (model: string) => (j: any): LlmOut => ({ text: String(j.choices?.[0]?.message?.content ?? ''), model: j.model ?? model })

// Model names change often; all are overridable by env. Defaults are unverified against live APIs until keys exist (Phase 3 smoke test).
/** Gemini rejects schemas with many size constraints ("too many states for serving"). Strip them for the request; our own Ajv validation still enforces them on the reply. */
export function relaxSchema(x: unknown): unknown {
  if (Array.isArray(x)) return x.map(relaxSchema)
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).filter(([k]) => !['minLength', 'maxLength', 'minItems', 'maxItems', 'pattern', 'additionalProperties'].includes(k)).map(([k, v]) => [k, relaxSchema(v)]))
  return x
}

const GEMINI: HttpSpec<LlmIn, LlmOut> = {
  id: 'gemini', label: 'Gemini', capability: 'llm', envKeys: ['GEMINI_API_KEY'], timeoutMs: 100_000, retry: { perAttemptMs: 45_000, backoffMs: 2_000 },
  limitHint: { limit: 20, period: 'day', tz: 'pacific', note: 'free text limits are not published on the docs page; learn from 429s. Free-tier prompts may be used by Google: public content only' },
  build: (i, env) => {
    const model = env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite'
    return { url: `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, init: { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY! }, body: JSON.stringify({ ...(i.system ? { systemInstruction: { parts: [{ text: i.system }] } } : {}), contents: [{ role: 'user', parts: [{ text: i.prompt }] }], generationConfig: { maxOutputTokens: i.maxTokens ?? 2048, ...(i.jsonSchema ? { responseMimeType: 'application/json', responseJsonSchema: relaxSchema(i.jsonSchema) } : {}) } }) } }
  },
  // both limits say "exceeded your current quota"; only the quota id tells the minute from the day
  classify: (status, body) => (status === 429 ? (/PerDay/i.test(body) ? 'quota' : 'rate_limit') : undefined),
  parse: (j, _i, env) => ({ text: (j.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? '').join(''), model: env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite' }),
}
export const gemini = httpAdapter<LlmIn, LlmOut>(GEMINI)
const thinker = httpAdapter<LlmIn, LlmOut>({ ...GEMINI, timeoutMs: 180_000, retry: undefined })
/** Groq. Measured on a real free key 2026-12-22: EVERY chat model it lists has its OWN limit of 100 requests/day and 6-8K tokens/minute (gpt-oss-20b, gpt-oss-120b, qwen3.8-27b 8K TPM; allam-2-7b 6K). Llama models are not on the key. Each model is its own provider here, so rotating gives about 300 requests/day. Headers: x-ratelimit-*-requests = per DAY, *-tokens = per MINUTE. */
const groqModel = (suffix: string, label: string, model: string, envOverride?: string) => httpAdapter<LlmIn, LlmOut>({
  id: suffix ? `groq_${suffix}` : 'groq', label: `Groq ${label}`, capability: 'llm', envKeys: ['GROQ_API_KEY'], timeoutMs: 45_000,
  limitHint: { limit: 100, period: 'day', note: 'measured: 100 requests/day per model on the free key, 8K tokens/minute' },
  build: (i, env) => ({ url: 'https://api.groq.com/openai/v1/chat/completions', init: { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${env.GROQ_API_KEY}` }, body: groqBody((envOverride && env[envOverride]) || model, i) } }),
  parse: (j, _i, env) => oaiParse((envOverride && env[envOverride]) || model)(j),
  quota: (h) => ({ remaining: num(h, 'x-ratelimit-remaining-requests'), limit: num(h, 'x-ratelimit-limit-requests'), resetAt: null }),
})
export const groq = groqModel('', 'gpt-oss-20b', 'openai/gpt-oss-20b', 'GROQ_MODEL')
export const groq120 = groqModel('120b', 'gpt-oss-120b', 'openai/gpt-oss-120b')
export const groqQwen = groqModel('qwen', 'qwen3.8-27b', 'qwen/qwen3.8-27b')
export const openrouter = httpAdapter<LlmIn, LlmOut>({
  id: 'openrouter', label: 'OpenRouter (free)', capability: 'llm', envKeys: ['OPENROUTER_API_KEY'], timeoutMs: 60_000,
  enabled: (env) => !!env.OPENROUTER_MODEL, disabledReason: 'Set OPENROUTER_MODEL to a :free model id listed at openrouter.ai/collections/free-models (the list rotates)',
  limitHint: { limit: 50, period: 'day', tz: 'utc', note: '50 requests/day on :free models without purchased credits; failed requests count' },
  build: (i, env) => ({ url: 'https://openrouter.ai/api/v1/chat/completions', init: { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${env.OPENROUTER_API_KEY}` }, body: oaiBody(env.OPENROUTER_MODEL!, i) } }),
  parse: (j, _i, env) => oaiParse(env.OPENROUTER_MODEL!)(j),
})
/** 10,000 neurons/day free, resets 00:00 UTC. Unit is neurons, not requests, so the quota stays honestly unknown. */
const CF_MODEL = '@cf/openai/gpt-oss-20b' // messages format + max_tokens confirmed on its model page 2026-12-22; not in the paid-only list; ~18k/27k neurons per M tokens in/out
export const workersAi = httpAdapter<LlmIn, LlmOut>({
  id: 'workers_ai', label: 'Cloudflare Workers AI', capability: 'llm', envKeys: ['CF_ACCOUNT_ID', 'CF_API_TOKEN'], timeoutMs: 60_000,
  build: (i, env) => ({ url: `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/ai/run/${env.WORKERS_AI_MODEL ?? CF_MODEL}`, init: { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${env.CF_API_TOKEN}` }, body: JSON.stringify({ max_tokens: i.maxTokens ?? 2048, messages: [...(i.system ? [{ role: 'system', content: i.system }] : []), { role: 'user', content: i.prompt }] }) } }),
  // The docs do not show which field carries the text (result.response vs OpenAI-style choices): accept either, empty otherwise. UNVERIFIED until a live call.
  parse: (j, _i, env) => { if (j.success === false) throw new ProviderError('server', `Workers AI: ${JSON.stringify(j.errors ?? []).slice(0, 200)}`); const r = j.result ?? {}; return { text: String(r.response ?? r.choices?.[0]?.message?.content ?? ''), model: env.WORKERS_AI_MODEL ?? CF_MODEL } },
  classify: (s, b) => (s === 403 && /5035|upgrade|paid/i.test(b) ? 'unavailable' : undefined),
})
/** Bigger Gemini models for the film studio's writing. Often busy (503), so each is its own provider and the next one takes over. Not in the default chain. */
export const geminiModel = (id: string, model: string): Adapter<LlmIn, LlmOut> => { const as = (env: Record<string, string | undefined>) => ({ ...env, GEMINI_MODEL: model }) as never; return { ...gemini, id, label: `Gemini ${model}`, call: (i, ctx, signal) => gemini.call(i, { ...ctx, env: as(ctx.env as never) }, signal) } }
/** The writers that think before they answer. One patient request instead of two short ones: a request cut off while it thinks still counts against the day.
 * Their thinking comes out of the same allowance as the answer, so they get extra room, or the answer comes back empty. */
export const writerModel = (id: string, model: string, live = { first: 75_000, quiet: 50_000 }): Adapter<LlmIn, LlmOut> => ({ ...thinker, id, label: `Gemini ${model}`, timeoutMs: 330_000, call: async (i0, ctx0, signal) => {
  const i = { ...i0, maxTokens: (i0.maxTokens ?? 2048) + 24_000 }, ctx = { ...ctx0, env: { ...ctx0.env, GEMINI_MODEL: model } as never }
  // It sends its notes while it thinks. So a writer that is really working may take minutes, and one that hangs is dropped after about a minute instead of three.
  const { url, init } = GEMINI.build(i, { ...ctx0.env, GEMINI_MODEL: model } as never), body = JSON.parse(String(init!.body)); body.generationConfig.thinkingConfig = { includeThoughts: true }
  const ac = new AbortController(), off = () => ac.abort(); signal.addEventListener('abort', off); let t: ReturnType<typeof setTimeout> | undefined, quiet = false; const alive = (ms: number) => { clearTimeout(t); t = setTimeout(() => { quiet = true; ac.abort() }, ms) }
  try { alive(live.first); const r = await ctx0.fetch(url.replace(':generateContent', ':streamGenerateContent?alt=sse'), { ...init, body: JSON.stringify(body), signal: ac.signal })
    if (r.status === 400) return thinker.call(i, ctx, signal) // this model does not stream its thinking: ask the plain way
    if (!r.ok) { const full = await r.text().catch(() => ''), q = /"quotaId":\s*"([^"]+)"/.exec(full)?.[1], kind = GEMINI.classify?.(r.status, full) ?? (r.status >= 500 ? 'server' : r.status === 429 ? 'rate_limit' : r.status === 401 || r.status === 403 ? 'auth' : 'unavailable'); throw new ProviderError(kind, `Gemini HTTP ${r.status}${q ? ` [${q}]` : ''}: ${full.slice(0, 300)}`, { status: r.status }) }
    let text = '', buf = '', all = ''; const eat = (s: string) => { try { for (const p of JSON.parse(s).candidates?.[0]?.content?.parts ?? []) if (!p.thought) text += p.text ?? '' } catch { /* a keep-alive */ } }
    const dec = new TextDecoder(), rd = r.body!.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; alive(live.quiet); const s = dec.decode(value, { stream: true }); all += all.length < 200_000 ? s : ''; buf += s; const L = buf.split('\n'); buf = L.pop() ?? ''; for (const l of L) if (l.startsWith('data:')) eat(l.slice(5)) } if (buf.startsWith('data:')) eat(buf.slice(5)); if (!text && !/^data:/m.test(all)) eat(all)
    return { output: { text, model } }
  } catch (e) { if (e instanceof ProviderError) throw e; if (quiet) throw new ProviderError('timeout', `Gemini ${model} went quiet`); if (signal.aborted) throw new ProviderError('timeout', `Gemini ${model} aborted`); throw new ProviderError('network', `Gemini ${model}: ${(e as Error).message}`) } finally { clearTimeout(t); signal.removeEventListener('abort', off) }
} })
/** Groq's free models refill every minute: when it says "try again in N seconds" (up to 75), wait and ask the same model again instead of dropping to a weaker one. */
export const patient = (a: Adapter<LlmIn, LlmOut>, wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)), maxMs = 75_000): Adapter<LlmIn, LlmOut> => ({ ...a, timeoutMs: (a.timeoutMs ?? 20_000) * 2 + maxMs, call: async (i, ctx, sig) => {
  try { return await a.call(i, ctx, sig) } catch (e) { const ms = e instanceof ProviderError && (e.kind === 'rate_limit' || e.kind === 'quota') ? e.opts.retryAfterMs : undefined; if (!ms || ms > maxMs) throw e; await wait(ms + 1500); return a.call(i, ctx, sig) }
} })
/** The studio's own model on the same machine (film/ci/own-ai.sh). `start` downloads and starts it the first time it is needed. Streams, because it is slow and a silent connection would be dropped. */
export const ownAi = (start: () => Promise<void>, base = 'http://127.0.0.1:8099'): Adapter<LlmIn, LlmOut> => { let up: Promise<void> | null = null; return { id: 'own_ai', label: 'Own AI', capability: 'llm', envKeys: [], localNoQuota: true, timeoutMs: 25 * 60_000, call: async (i, ctx, sig) => {
  try { await (up ??= start()) } catch (e) { up = null; throw new ProviderError('unavailable', `Own AI did not start: ${(e as Error).message}`) }
  const r = await ctx.fetch(`${base}/v1/chat/completions`, { method: 'POST', signal: sig, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ stream: true, temperature: 0.7, top_p: 0.9, max_tokens: i.maxTokens ?? 2048, chat_template_kwargs: { enable_thinking: false }, messages: [...(i.system ? [{ role: 'system', content: i.system }] : []), { role: 'user', content: i.prompt }], ...(i.jsonSchema ? { response_format: { type: 'json_schema', json_schema: { name: 'reply', schema: i.jsonSchema } } } : {}) }) })
  if (!r.ok || !r.body) throw new ProviderError('server', `Own AI HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`)
  let text = '', buf = ''; const dec = new TextDecoder(); for await (const c of r.body as unknown as AsyncIterable<Uint8Array>) { buf += dec.decode(c, { stream: true }); const L = buf.split('\n'); buf = L.pop() ?? ''; for (const l of L) if (l.startsWith('data: ') && !l.includes('[DONE]')) { try { text += JSON.parse(l.slice(6)).choices?.[0]?.delta?.content ?? '' } catch { /* a keep-alive */ } } }
  return { output: { text, model: 'own' } }
} } }
export const LLM_CHAIN: Adapter[] = [gemini, groq, groq120, groqQwen, openrouter, workersAi]
