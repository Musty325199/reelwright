import { httpAdapter, num } from '../http'
import { type Adapter, type LlmIn, type LlmOut, ProviderError } from '../types'

const oaiBody = (model: string, i: LlmIn) => JSON.stringify({ model, max_tokens: i.maxTokens ?? 2048, messages: [...(i.system ? [{ role: 'system', content: i.system }] : []), { role: 'user', content: i.prompt }] })
const oaiParse = (model: string) => (j: any): LlmOut => ({ text: String(j.choices?.[0]?.message?.content ?? ''), model: j.model ?? model })

// Model names change often; all are overridable by env. Defaults are unverified against live APIs until keys exist (Phase 3 smoke test).
export const gemini = httpAdapter<LlmIn, LlmOut>({
  id: 'gemini', label: 'Gemini', capability: 'llm', envKeys: ['GEMINI_API_KEY'], timeoutMs: 60_000,
  limitHint: { limit: 20, period: 'day', tz: 'pacific', note: 'free text limits are not published on the docs page; learn from 429s. Free-tier prompts may be used by Google: public content only' },
  build: (i, env) => {
    const model = env.GEMINI_MODEL ?? 'gemini-2.5-flash'
    return { url: `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, init: { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY! }, body: JSON.stringify({ ...(i.system ? { systemInstruction: { parts: [{ text: i.system }] } } : {}), contents: [{ role: 'user', parts: [{ text: i.prompt }] }], generationConfig: { maxOutputTokens: i.maxTokens ?? 2048 } }) } }
  },
  parse: (j, _i, env) => ({ text: (j.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? '').join(''), model: env.GEMINI_MODEL ?? 'gemini-2.5-flash' }),
})
export const groq = httpAdapter<LlmIn, LlmOut>({
  id: 'groq', label: 'Groq', capability: 'llm', envKeys: ['GROQ_API_KEY'], timeoutMs: 45_000,
  limitHint: { limit: 100, period: 'day', note: 'published table shows 100 requests/day; plan not stated on the page' },
  build: (i, env) => ({ url: 'https://api.groq.com/openai/v1/chat/completions', init: { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${env.GROQ_API_KEY}` }, body: oaiBody(env.GROQ_MODEL ?? 'openai/gpt-oss-20b', i) } }),
  parse: (j, _i, env) => oaiParse(env.GROQ_MODEL ?? 'openai/gpt-oss-20b')(j),
  quota: (h) => ({ remaining: num(h, 'x-ratelimit-remaining-requests'), limit: num(h, 'x-ratelimit-limit-requests'), resetAt: null }),
})
export const openrouter = httpAdapter<LlmIn, LlmOut>({
  id: 'openrouter', label: 'OpenRouter (free)', capability: 'llm', envKeys: ['OPENROUTER_API_KEY'], timeoutMs: 60_000,
  limitHint: { limit: 50, period: 'day', tz: 'utc', note: '50 requests/day on :free models without purchased credits; failed requests count' },
  build: (i, env) => ({ url: 'https://openrouter.ai/api/v1/chat/completions', init: { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${env.OPENROUTER_API_KEY}` }, body: oaiBody(env.OPENROUTER_MODEL ?? 'meta-llama/llama-3.3-70b-instruct:free', i) } }),
  parse: (j, _i, env) => oaiParse(env.OPENROUTER_MODEL ?? 'meta-llama/llama-3.3-70b-instruct:free')(j),
})
/** 10,000 neurons/day free, resets 00:00 UTC. Unit is neurons, not requests, so the quota stays honestly unknown. */
export const workersAi = httpAdapter<LlmIn, LlmOut>({
  id: 'workers_ai', label: 'Cloudflare Workers AI', capability: 'llm', envKeys: ['CF_ACCOUNT_ID', 'CF_API_TOKEN'], timeoutMs: 60_000,
  build: (i, env) => ({ url: `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/ai/run/${env.WORKERS_AI_MODEL ?? '@cf/meta/llama-3.1-8b-instruct'}`, init: { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${env.CF_API_TOKEN}` }, body: JSON.stringify({ max_tokens: i.maxTokens ?? 2048, messages: [...(i.system ? [{ role: 'system', content: i.system }] : []), { role: 'user', content: i.prompt }] }) } }),
  parse: (j, _i, env) => { if (j.success === false) throw new ProviderError('server', `Workers AI: ${JSON.stringify(j.errors ?? []).slice(0, 200)}`); return { text: String(j.result?.response ?? ''), model: env.WORKERS_AI_MODEL ?? '@cf/meta/llama-3.1-8b-instruct' } },
  classify: (s, b) => (s === 403 && /5035|upgrade/i.test(b) ? 'unavailable' : undefined),
})
/** 50-150 requests/day depending on model tier; 8k input / 4k output tokens per request. Needs a fine-grained token with models access. */
export const githubModels = httpAdapter<LlmIn, LlmOut>({
  id: 'github_models', label: 'GitHub Models', capability: 'llm', envKeys: ['GITHUB_MODELS_TOKEN'], timeoutMs: 60_000,
  limitHint: { limit: 50, period: 'day', note: 'conservative end of 50-150/day; 8k in / 4k out tokens per request' },
  build: (i, env) => ({ url: 'https://models.github.ai/inference/chat/completions', init: { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${env.GITHUB_MODELS_TOKEN}`, 'x-github-api-version': '2022-11-28' }, body: oaiBody(env.GITHUB_MODELS_MODEL ?? 'openai/gpt-4.1-mini', { ...i, maxTokens: Math.min(i.maxTokens ?? 2048, 4000) }) } }),
  parse: (j, _i, env) => oaiParse(env.GITHUB_MODELS_MODEL ?? 'openai/gpt-4.1-mini')(j),
})
export const LLM_CHAIN: Adapter[] = [gemini, groq, openrouter, workersAi, githubModels]
