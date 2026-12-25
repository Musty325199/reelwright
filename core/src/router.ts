import { nextReset } from './time'
import {
  type Adapter, type BreakerState, type Capability, type Counter, type Ctx, type ErrorKind, type Provenance,
  type QuotaInfo, type RouterEvent, type StateStore, ProviderError, type Asset,
} from './types'

import { ApprovalRequired, approvalKey } from './approval'
import { PersonQueryBlocked, personWord } from './people'
export class AllProvidersExhausted extends Error {
  constructor(public capability: Capability, public attempts: { provider: string; reason: string }[], public resumeAt: number | null) {
    super(`All ${capability} providers failed or are unavailable`); this.name = 'AllProvidersExhausted'
  }
}
export class NoProviderConfigured extends Error {
  constructor(public capability: Capability) { super(`No ${capability} provider is configured (no keys set)`); this.name = 'NoProviderConfigured' }
}

export interface RouterOptions {
  store: StateStore
  ctx: Ctx
  onEvent?: (e: RouterEvent, jobId?: string) => void
  /** consecutive transient failures (timeout/5xx/network) before the breaker opens */
  transientThreshold?: number
  /** voiceover and render are refused unless an approval record exists for the job. Default true; only tests switch it off. */
  requireApproval?: boolean
  transientCooldownMs?: number
  defaultRateLimitMs?: number
  /** global timeout override (tests) */
  timeoutMs?: number
}
export interface RunResult<O> { output: O; provider: string; label: string; cached: boolean; fellBackFrom: string[]; messages: string[] }
export interface ProviderStatus {
  id: string; label: string; capability: Capability
  state: 'ok' | 'cooling' | 'no_key' | 'disabled'
  quota: QuotaInfo; lastError?: Counter['lastError']; coolingUntil?: number; calls: number; failures: number; cooldowns?: number; note?: string
}

async function hash(s: string): Promise<string> {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(b)].slice(0, 8).map((x) => x.toString(16).padStart(2, '0')).join('')
}
const REASON: Record<ErrorKind, string> = {
  rate_limit: 'rate limited', quota: 'limit reached', timeout: 'timed out', empty: 'returned nothing',
  auth: 'key rejected', server: 'server error', network: 'network error', bad_request: 'request rejected', unavailable: 'unavailable',
}

export class Router {
  private chains: Record<Capability, Adapter[]>
  constructor(chains: Partial<Record<Capability, Adapter[]>>, private o: RouterOptions) {
    this.chains = { search: [], fetch: [], llm: [], stock_video: [], stock_image: [], tts: [], render: [], ...chains }
  }
  private now() { return this.o.ctx.now() }
  private emit(e: RouterEvent, jobId?: string) { this.o.onEvent?.(e, jobId) }

  private configured(a: Adapter) { return a.envKeys.every((k) => !!this.o.ctx.env[k]) }

  private async counter(a: Adapter): Promise<Counter> {
    const c = (await this.o.store.get<Counter>(`counter:${a.id}`)) ?? { calls: 0, ok: 0, fail: 0, skipped: 0, periodStart: 0, usedInPeriod: 0 }
    if (a.limitHint) {
      const next = nextReset(a.limitHint, c.periodStart || this.now())
      if (c.periodStart === 0 || this.now() >= next) { c.periodStart = this.now(); c.usedInPeriod = 0 }
    }
    return c
  }
  private quotaFor(a: Adapter, c: Counter): QuotaInfo {
    if (a.localNoQuota) return { remaining: null, limit: null, source: 'none', resetAt: null }
    // a reported value wins while it is still current
    if (c.quota?.source === 'reported' && (c.quota.resetAt == null || c.quota.resetAt > this.now())) return c.quota
    if (a.limitHint) {
      const lim = a.limitHint.limit
      return { remaining: Math.max(lim - c.usedInPeriod, 0), limit: lim, source: 'estimated', resetAt: nextReset(a.limitHint, c.periodStart || this.now()) }
    }
    return { remaining: null, limit: null, source: 'unknown', resetAt: null }
  }

  private async openBreaker(a: Adapter, err: ProviderError) {
    const key = `breaker:${a.id}`; const prev = await this.o.store.get<BreakerState>(key)
    const now = this.now(); let until = 0
    const consecutive = (prev?.consecutive ?? 0) + 1
    switch (err.kind) {
      case 'rate_limit': until = now + (err.opts.retryAfterMs ?? this.o.defaultRateLimitMs ?? 60_000); break
      case 'quota': until = err.opts.retryAfterMs ? now + err.opts.retryAfterMs : a.limitHint ? nextReset(a.limitHint, now) : now + 60 * 60_000; break
      case 'auth': until = now + 60 * 60_000; break
      case 'timeout': case 'server': case 'network':
        if (err.opts.cooldownMs) { until = now + err.opts.cooldownMs; break }
        if (consecutive >= (this.o.transientThreshold ?? 2)) until = now + (this.o.transientCooldownMs ?? 2 * 60_000)
        break
      default: break // empty / bad_request / unavailable: try next, do not cool the provider
    }
    if (until > now) await this.o.store.set<BreakerState>(key, { openUntil: until, reason: REASON[err.kind], kind: err.kind, consecutive })
    else await this.o.store.set<BreakerState>(key, { openUntil: 0, reason: '', kind: err.kind, consecutive })
  }

  private async log(p: Provenance) {
    const k = `prov:${p.jobId ?? '_'}`; const list = (await this.o.store.get<Provenance[]>(k)) ?? []
    list.push(p); await this.o.store.set(k, list)
  }
  async provenance(jobId?: string) { return (await this.o.store.get<Provenance[]>(`prov:${jobId ?? '_'}`)) ?? [] }

  async run<I, O>(cap: Capability, input: I, opts: { jobId?: string; /** try these provider ids first (in this order), then the rest of the chain */ prefer?: string[]; /** try these provider ids last (a repair attempt should not go back to the model that just failed) */ avoid?: string[]; /** use these provider ids and no others: better no answer than a weak one */ only?: string[] } = {}): Promise<RunResult<O>> {
    if (cap === 'stock_image' || cap === 'stock_video') { const q = (input as { query?: string })?.query ?? ''; const w = personWord(q); if (w) throw new PersonQueryBlocked(q, w) }
    if ((cap === 'tts' || cap === 'render') && this.o.requireApproval !== false) { if (!opts.jobId || !(await this.o.store.get(approvalKey(opts.jobId)))) throw new ApprovalRequired(cap, opts.jobId) }
    const all = this.chains[cap] as Adapter<I, O>[], base = opts.only ? opts.only.map((id) => all.find((a) => a.id === id)).filter((a): a is Adapter<I, O> => !!a) : all
    const ordered = opts.prefer?.length ? [...opts.prefer.map((id) => base.find((a) => a.id === id)).filter((a): a is Adapter<I, O> => !!a), ...base.filter((a) => !opts.prefer!.includes(a.id))] : base
    const chain = opts.avoid?.length ? [...ordered.filter((a) => !opts.avoid!.includes(a.id)), ...ordered.filter((a) => opts.avoid!.includes(a.id))] : ordered
    const inputHash = await hash(JSON.stringify(input))
    const attempts: { provider: string; reason: string }[] = []
    const failed: Adapter[] = []; const messages: string[] = []
    let usable = 0; let earliest: number | null = null

    for (const a of chain) {
      const c = await this.counter(a)
      if (!this.configured(a)) { c.skipped++; await this.o.store.set(`counter:${a.id}`, c); this.emit({ type: 'skip', provider: a.id, label: a.label, reason: 'no_key' }, opts.jobId); continue }
      if (a.enabled && !a.enabled(this.o.ctx.env)) { this.emit({ type: 'skip', provider: a.id, label: a.label, reason: 'disabled' }, opts.jobId); continue }
      usable++
      const br = await this.o.store.get<BreakerState>(`breaker:${a.id}`)
      if (br && br.openUntil > this.now()) {
        attempts.push({ provider: a.id, reason: `cooling until ${new Date(br.openUntil).toISOString()} (${br.reason})` })
        earliest = earliest == null ? br.openUntil : Math.min(earliest, br.openUntil)
        this.emit({ type: 'skip', provider: a.id, label: a.label, reason: 'breaker_open', until: br.openUntil }, opts.jobId)
        failed.push(a); continue
      }
      // 24h cache where the provider requires it
      if (a.cacheTtlMs) {
        const hit = await this.o.store.get<{ at: number; output: O }>(`cache:${a.id}:${inputHash}`)
        if (hit && this.now() - hit.at < a.cacheTtlMs) {
          await this.log({ at: this.now(), jobId: opts.jobId, capability: cap, provider: a.id, ok: true, cached: true, ms: 0, inputHash, fromProvider: failed.at(-1)?.id })
          this.emit({ type: 'ok', provider: a.id, label: a.label, cached: true }, opts.jobId)
          return { output: hit.output, provider: a.id, label: a.label, cached: true, fellBackFrom: failed.map((f) => f.id), messages }
        }
      }
      const t0 = this.now(); const ac = new AbortController()
      const timeoutMs = this.o.timeoutMs ?? a.timeoutMs ?? 20_000
      let timer: ReturnType<typeof setTimeout> | undefined
      try {
        const res = await Promise.race([
          a.call(input, this.o.ctx, ac.signal),
          new Promise<never>((_, rej) => { timer = setTimeout(() => { ac.abort(); rej(new ProviderError('timeout', `${a.label} timed out after ${timeoutMs} ms`)) }, timeoutMs) }),
        ])
        if (a.isEmpty ? a.isEmpty(res.output) : defaultEmpty(res.output)) throw new ProviderError('empty', `${a.label} returned an empty result`)
        c.calls++; c.ok++; c.usedInPeriod++; c.lastOkAt = this.now()
        if (res.quota && res.quota.source === 'reported') c.quota = { remaining: res.quota.remaining ?? null, limit: res.quota.limit ?? null, source: 'reported', resetAt: res.quota.resetAt ?? null }
        await this.o.store.set(`counter:${a.id}`, c)
        await this.o.store.set<BreakerState>(`breaker:${a.id}`, { openUntil: 0, reason: '', kind: 'empty', consecutive: 0 })
        if (a.cacheTtlMs) await this.o.store.set(`cache:${a.id}:${inputHash}`, { at: this.now(), output: res.output })
        const prev = failed.at(-1)
        if (prev) {
          const why = (await this.o.store.get<Counter>(`counter:${prev.id}`))?.lastError
          const msg = `${prev.label} ${why ? REASON[why.kind] : 'unavailable'} -> using ${a.label}`
          messages.push(msg); this.emit({ type: 'fallback', from: prev.id, to: a.id, message: msg }, opts.jobId)
        }
        await this.log({ at: this.now(), jobId: opts.jobId, capability: cap, provider: a.id, ok: true, fromProvider: prev?.id, ms: this.now() - t0, inputHash, assets: assetsOf(res.output) })
        this.emit({ type: 'ok', provider: a.id, label: a.label, cached: false }, opts.jobId)
        return { output: res.output, provider: a.id, label: a.label, cached: false, fellBackFrom: failed.map((f) => f.id), messages }
      } catch (e) {
        const err = e instanceof ProviderError ? e : new ProviderError(isAbort(e) ? 'timeout' : 'network', (e as Error)?.message ?? String(e))
        c.calls++; c.fail++; c.lastError = { kind: err.kind, message: err.message, at: this.now() }
        if (err.kind === 'rate_limit' || err.kind === 'quota') c.usedInPeriod++ // a 429 still consumed a slot on most providers
        if (err.opts.cooldownMs) { c.cooldowns = (c.cooldowns ?? 0) + 1; c.lastCooldownUntil = this.now() + err.opts.cooldownMs }
        await this.o.store.set(`counter:${a.id}`, c)
        await this.openBreaker(a, err)
        await this.log({ at: this.now(), jobId: opts.jobId, capability: cap, provider: a.id, ok: false, kind: err.kind, reason: err.message, ms: this.now() - t0, inputHash })
        this.emit({ type: 'fail', provider: a.id, label: a.label, kind: err.kind, message: err.message }, opts.jobId)
        attempts.push({ provider: a.id, reason: `${err.kind}: ${err.message}` })
        const br2 = await this.o.store.get<BreakerState>(`breaker:${a.id}`)
        if (br2 && br2.openUntil > this.now()) earliest = earliest == null ? br2.openUntil : Math.min(earliest, br2.openUntil)
        failed.push(a)
      } finally { if (timer) clearTimeout(timer) }
    }
    if (usable === 0) throw new NoProviderConfigured(cap)
    throw new AllProvidersExhausted(cap, attempts, earliest)
  }

  /** Honest status for the Providers screen. */
  async status(): Promise<ProviderStatus[]> {
    const out: ProviderStatus[] = []
    for (const cap of Object.keys(this.chains) as Capability[]) for (const a of this.chains[cap]) {
      const c = await this.counter(a); const br = await this.o.store.get<BreakerState>(`breaker:${a.id}`)
      const cooling = !!br && br.openUntil > this.now()
      const state: ProviderStatus['state'] = !this.configured(a) ? 'no_key' : a.enabled && !a.enabled(this.o.ctx.env) ? 'disabled' : cooling ? 'cooling' : 'ok'
      out.push({ id: a.id, label: a.label, capability: cap, state, quota: this.quotaFor(a, c), lastError: c.lastError, coolingUntil: cooling ? br!.openUntil : undefined, calls: c.calls, failures: c.fail, cooldowns: c.cooldowns, note: state === 'disabled' ? a.disabledReason : a.limitHint?.note })
    }
    return out
  }
}

function isAbort(e: unknown) { return (e as { name?: string })?.name === 'AbortError' }
function defaultEmpty(o: unknown) {
  if (o == null) return true
  if (Array.isArray(o)) return o.length === 0
  if (typeof o === 'object' && 'text' in (o as object)) return !String((o as { text: string }).text).trim()
  return false
}
function assetsOf(o: unknown): Asset[] | undefined { return Array.isArray(o) && o.length && typeof o[0] === 'object' && o[0] && 'license' in (o[0] as object) ? (o as Asset[]) : undefined }
