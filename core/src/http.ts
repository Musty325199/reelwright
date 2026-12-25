import { type Adapter, type Capability, type Ctx, type ErrorKind, type LimitHint, type QuotaInfo, ProviderError } from './types'

export function parseRetryAfter(h: Headers, now: number): number | undefined {
  const v = h.get('retry-after'); if (!v) return undefined
  const s = Number(v); if (!Number.isNaN(s)) return s * 1000
  const d = Date.parse(v); return Number.isNaN(d) ? undefined : Math.max(d - now, 0)
}

/** A provider that answers 503 twice in a row (original try + the one retry) is overloaded: skip it for this long instead of paying two more slow tries on every call. */
export const OVERLOAD_COOLDOWN_MS = 90_000
export interface HttpSpec<I, O> {
  id: string; label: string; capability: Capability; envKeys: string[]
  limitHint?: LimitHint; cacheTtlMs?: number; timeoutMs?: number
  /** one extra attempt when the first one hangs past perAttemptMs or the provider says it is overloaded (503). Other errors are never retried here: the router's failover handles them. `timeoutMs` must cover both attempts. */
  retry?: { perAttemptMs: number; backoffMs: number }
  enabled?: Adapter['enabled']; disabledReason?: string
  build: (input: I, env: Ctx['env']) => { url: string; init?: RequestInit }
  parse: (json: any, input: I, env: Ctx['env']) => O
  isEmpty?: (o: O) => boolean
  quota?: (h: Headers, now: number) => Partial<QuotaInfo> | undefined
  /** provider-specific: decide 429/403 bodies that actually mean a hard quota */
  classify?: (status: number, body: string) => ErrorKind | undefined
}

export function classifyStatus(status: number, body: string): ErrorKind {
  if (status === 429) return /per[- ]day|daily|quota|exceeded your current|insufficient|credits/i.test(body) ? 'quota' : 'rate_limit'
  if (status === 402 || status === 432 || status === 433) return 'quota' // 402 credits (Exa/Firecrawl/OpenRouter); 432/433 Tavily plan / pay-go limit
  if (status === 434) return 'unavailable' // Tavily flex capacity
  if (status === 401) return 'auth'
  if (status === 403) return /quota|limit|credit|exceed/i.test(body) ? 'quota' : 'auth'
  if (status === 408 || status === 504) return 'timeout'
  if (status >= 500) return 'server'
  if (status >= 400) return 'bad_request'
  return 'server'
}

/** Google puts the wait in the body: "retryDelay": "37s" */
export const retryInBody = (b: string): number | undefined => { const m = /"retryDelay":\s*"(\d+(?:\.\d+)?)s"/.exec(b); return m ? Math.ceil(Number(m[1]) * 1000) : undefined }
/** One place that turns a non-OK response into a ProviderError (used by hand-written adapters too). */
export async function errorFromResponse(res: Response, label: string, now: number): Promise<ProviderError> {
  const body = (await res.text().catch(() => '')).slice(0, 300)
  return new ProviderError(classifyStatus(res.status, body), `${label} HTTP ${res.status}${body ? `: ${body}` : ''}`, { status: res.status, retryAfterMs: parseRetryAfter(res.headers, now) })
}

export function httpAdapter<I, O>(s: HttpSpec<I, O>): Adapter<I, O> {
  return {
    id: s.id, label: s.label, capability: s.capability, envKeys: s.envKeys, limitHint: s.limitHint, cacheTtlMs: s.cacheTtlMs, timeoutMs: s.timeoutMs,
    enabled: s.enabled, disabledReason: s.disabledReason, isEmpty: s.isEmpty,
    async call(input, ctx, signal) {
      const { url, init } = s.build(input, ctx.env)
      const attempt = async (): Promise<Response> => {
        const ac = new AbortController(); const onAbort = () => ac.abort(); signal.addEventListener('abort', onAbort)
        const timer = s.retry ? setTimeout(() => ac.abort(), s.retry.perAttemptMs) : undefined
        try { return await ctx.fetch(url, { ...init, signal: ac.signal }) }
        catch (e) {
          if (signal.aborted) throw new ProviderError('timeout', `${s.label} aborted`)
          if ((e as { name?: string })?.name === 'AbortError') throw new ProviderError('timeout', `${s.label} gave no answer within ${s.retry?.perAttemptMs ?? '?'} ms`)
          const c = (e as { cause?: { code?: string; message?: string } }).cause
          throw new ProviderError('network', `${s.label}: ${(e as Error).message}${c ? ` (${c.code ?? c.message ?? 'cause'})` : ''}`)
        } finally { clearTimeout(timer); signal.removeEventListener('abort', onAbort) }
      }
      let res: Response
      try { res = await attempt() }
      catch (e) { if (s.retry && e instanceof ProviderError && e.kind === 'timeout' && !signal.aborted) { await new Promise((r) => setTimeout(r, s.retry!.backoffMs)); res = await attempt() } else throw e }
      if (s.retry && res.status === 503 && !signal.aborted) { await res.text().catch(() => ''); await new Promise((r) => setTimeout(r, s.retry!.backoffMs)); res = await attempt() }
      if (!res.ok) {
        const full = await res.text().catch(() => ''), body = full.slice(0, 300)
        const kind = s.classify?.(res.status, full) ?? classifyStatus(res.status, body)
        throw new ProviderError(kind, `${s.label} HTTP ${res.status}${/"quotaId":\s*"([^"]+)"/.exec(full)?.[1] ? ` [${/"quotaId":\s*"([^"]+)"/.exec(full)![1]}]` : ''}${body ? `: ${body}` : ''}`, { status: res.status, retryAfterMs: parseRetryAfter(res.headers, ctx.now()) ?? (kind === 'rate_limit' ? retryInBody(full) : undefined), ...(s.retry && res.status === 503 ? { cooldownMs: OVERLOAD_COOLDOWN_MS } : {}) })
      }
      let json: any
      try { json = await res.json() } catch { throw new ProviderError('server', `${s.label} returned invalid JSON`) }
      const q = s.quota?.(res.headers, ctx.now())
      return { output: s.parse(json, input, ctx.env), quota: q ? { ...q, source: 'reported' } : undefined }
    },
  }
}
export const num = (h: Headers, k: string) => { const v = h.get(k); return v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v) }
