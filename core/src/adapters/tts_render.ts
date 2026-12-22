/* Re-read 2026-12-22: GitHub REST create-workflow-dispatch https://docs.github.com/en/rest/actions/workflows#create-a-workflow-dispatch-event (200 + workflow_run_id; classic token needs `repo`),
 * list self-hosted runners https://docs.github.com/en/rest/actions/self-hosted-runners (needs repo ADMIN access), X-GitHub-Api-Version 2026-03-10.
 * Gemini TTS: the current speech guide uses the Interactions API and returns 24 kHz mono 16-bit WAV; this generateContent form is UNVERIFIED and the adapter stays disabled (GEMINI_TTS_CONFIRMED). */
import { errorFromResponse } from '../http'
import { type Adapter, type RenderIn, type RenderOut, type TtsIn, type TtsOut, ProviderError } from '../types'

/** Local engines run inside the render job and are provided as ctx.local handlers (Phase 5/6). They must return exact per-part start/end seconds. */
const local = (id: string, label: string, extra: Partial<Adapter<TtsIn, TtsOut>> = {}): Adapter<TtsIn, TtsOut> => ({
  id, label, capability: 'tts', envKeys: [], localNoQuota: true, timeoutMs: 10 * 60_000, ...extra,
  async call(i, ctx, signal) {
    const h = ctx.local?.[id]
    if (!h) throw new ProviderError('unavailable', `${label} runs inside the render job; no local handler is attached here`)
    return { output: await h(i, signal) }
  },
  isEmpty: (o) => !o?.parts?.length,
})
/** Stays OFF until its free limits are confirmed from the official page (docs/LIMITS.md). Set GEMINI_TTS_CONFIRMED=1 to enable. */
export const geminiTts: Adapter<TtsIn, TtsOut> = {
  id: 'gemini_tts', label: 'Gemini TTS', capability: 'tts', envKeys: ['GEMINI_API_KEY'],
  enabled: (env) => env.GEMINI_TTS_CONFIRMED === '1', disabledReason: 'Off until the free-tier TTS limits are confirmed',
  async call(i, ctx, signal) {
    const model = ctx.env.GEMINI_TTS_MODEL ?? 'gemini-3.1-flash-tts-preview'; const parts: TtsOut['parts'] = []; let t = 0; const rate = 24000
    for (const text of i.parts) {
      const res = await ctx.fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-goog-api-key': ctx.env.GEMINI_API_KEY! }, body: JSON.stringify({ contents: [{ parts: [{ text }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: i.voice ?? 'Kore' } } } } }) })
      if (!res.ok) throw await errorFromResponse(res, 'Gemini TTS', ctx.now())
      const j: any = await res.json(); const b64: string | undefined = j.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data
      if (!b64) throw new ProviderError('empty', 'Gemini TTS returned no audio')
      const secs = (b64.length * 3 / 4) / 2 / rate // 16-bit mono PCM at 24 kHz
      parts.push({ text, start: t, end: t + secs }); t += secs + 0.28
    }
    return { output: { parts, sampleRate: rate, audioRef: 'gemini:inline', voice: i.voice ?? 'Kore' } }
  },
  isEmpty: (o) => !o?.parts?.length,
}
export const kokoro = local('kokoro', 'Kokoro (local)')
/** Only voices whose own licence is verified permissive may be offered. */
export const piper = local('piper', 'Piper (local)', { enabled: (env) => !!env.PIPER_LICENSED_VOICES, disabledReason: 'Off until a voice with a verified permissive licence is configured' })
export const TTS_CHAIN: Adapter[] = [geminiTts, kokoro, piper]

// ---- render: workflow_dispatch against the public repo. The render workflow itself arrives in Phase 5.
const gh = (ctx: { env: Record<string, string | undefined> }) => ({ authorization: `Bearer ${ctx.env.GH_DISPATCH_TOKEN}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2026-03-10', 'content-type': 'application/json' })
async function dispatch(ctx: Parameters<Adapter['call']>[1], signal: AbortSignal, i: RenderIn, runner: 'github-hosted' | 'self-hosted'): Promise<RenderOut> {
  const r = await ctx.fetch(`https://api.github.com/repos/${ctx.env.GH_REPO}/actions/workflows/render.yml/dispatches`, { method: 'POST', signal, headers: gh(ctx), body: JSON.stringify({ ref: ctx.env.GH_REF ?? 'main', inputs: { job_id: i.jobId, runner } }) })
  // Current docs: 200 with { workflow_run_id, run_url, html_url } (older behaviour: 204). Accept both.
  if (r.status === 204) return { dispatched: true, runner }
  if (r.status === 200) { const j: any = await r.json().catch(() => ({})); return { dispatched: true, runner, runRef: j.html_url ?? (j.workflow_run_id ? String(j.workflow_run_id) : undefined) } }
  const e = await errorFromResponse(r, 'GitHub dispatch', ctx.now())
  // 404/422 means the render workflow is missing or inputs are invalid: not a transient failure
  throw e.opts.status === 404 || e.opts.status === 422 ? new ProviderError('unavailable', e.message, e.opts) : e
}
export const githubActions: Adapter<RenderIn, RenderOut> = {
  id: 'github_actions', label: 'GitHub Actions', capability: 'render', envKeys: ['GH_DISPATCH_TOKEN', 'GH_REPO'], timeoutMs: 30_000,
  call: async (i, ctx, s) => ({ output: await dispatch(ctx, s, i, 'github-hosted') }),
}
/** Used when hosted runners are unavailable: only if one of your runners labelled "reelwright" is online. */
export const selfHosted: Adapter<RenderIn, RenderOut> = {
  id: 'self_hosted', label: 'Self-hosted runner', capability: 'render', envKeys: ['GH_DISPATCH_TOKEN', 'GH_REPO'], timeoutMs: 30_000,
  async call(i, ctx, s) {
    const r = await ctx.fetch(`https://api.github.com/repos/${ctx.env.GH_REPO}/actions/runners`, { signal: s, headers: gh(ctx) })
    if (!r.ok) throw await errorFromResponse(r, 'GitHub runners', ctx.now())
    const j: any = await r.json()
    if (!(j.runners ?? []).some((x: any) => x.status === 'online' && (x.labels ?? []).some((l: any) => l.name === 'reelwright'))) throw new ProviderError('unavailable', 'No self-hosted runner labelled "reelwright" is online')
    return { output: await dispatch(ctx, s, i, 'self-hosted') }
  },
}
export const RENDER_CHAIN: Adapter[] = [githubActions, selfHosted]
