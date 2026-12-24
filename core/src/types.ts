export type Capability = 'search' | 'fetch' | 'llm' | 'stock_video' | 'stock_image' | 'tts' | 'render'
export type ErrorKind = 'rate_limit' | 'quota' | 'timeout' | 'empty' | 'auth' | 'server' | 'network' | 'bad_request' | 'unavailable'

export class ProviderError extends Error {
  constructor(public kind: ErrorKind, message: string, public opts: { status?: number; retryAfterMs?: number; /** open the provider's breaker for this long straight away (overloaded provider) */ cooldownMs?: number } = {}) { super(message); this.name = 'ProviderError' }
}

export type Period = 'minute' | 'hour' | 'day' | 'month'
/** Planning hint taken from docs/LIMITS.md. Never a guarantee. */
export interface LimitHint { limit: number; period: Period; tz?: 'utc' | 'pacific'; note?: string }

/** quota honesty: 'reported' = provider told us; 'estimated' = our own counter vs a documented limit; 'unknown'; 'none' = local, no quota */
export interface QuotaInfo { remaining: number | null; limit: number | null; source: 'reported' | 'estimated' | 'unknown' | 'none'; resetAt: number | null }

export interface Ctx {
  fetch: typeof fetch
  env: Record<string, string | undefined>
  now: () => number
  /** local (non-HTTP) handlers, e.g. kokoro/piper/engine graphics run inside the render job */
  local?: Record<string, (input: any, signal?: AbortSignal) => Promise<any>>
}

export interface CallResult<O> { output: O; quota?: Partial<QuotaInfo> }

export interface Adapter<I = any, O = any> {
  id: string
  label: string
  capability: Capability
  /** env vars that must all be set; empty = no key needed */
  envKeys: string[]
  limitHint?: LimitHint
  localNoQuota?: boolean
  cacheTtlMs?: number
  timeoutMs?: number
  /** extra enable switch, e.g. Gemini TTS stays off until limits are confirmed */
  enabled?: (env: Ctx['env']) => boolean
  disabledReason?: string
  call: (input: I, ctx: Ctx, signal: AbortSignal) => Promise<CallResult<O>>
  isEmpty?: (o: O) => boolean
}

// ---- normalized outputs
export interface SearchHit { title: string; url: string; snippet: string; publishedAt?: string }
export interface LlmOut { text: string; model: string }
export interface Asset {
  id: string; kind: 'video' | 'image' | 'engine'; url: string; pageUrl?: string; thumb?: string
  creator?: string; creatorUrl?: string; license: string; licenseUrl?: string; attribution: string
  width?: number; height?: number; duration?: number
  /** short human label for the contact sheet and provenance log, e.g. "Wikimedia Commons · CC BY-SA 4.0 · Jane Doe". A label, never a block. */
  label?: string
  /** what the file is called / tagged at its source, used to check it really shows what the shot needs */
  title?: string; tags?: string[]
}
export interface TtsPart { text: string; start: number; end: number }
export interface TtsOut { parts: TtsPart[]; sampleRate: number; audioRef: string; voice: string }
export interface RenderOut { dispatched: boolean; runner: 'github-hosted' | 'self-hosted'; runRef?: string }

export type SearchIn = { query: string; max?: number; /** links the user supplied or primary-source URLs; used by the direct-fetch fallback */ urls?: string[]; /** Tavily only: restrict results to these domains (hard filter) */ includeDomains?: string[]; excludeDomains?: string[]; topic?: 'general' | 'news' }
export type LlmIn = { /** how hard a reasoning model thinks; default low */ effort?: 'low' | 'medium' | 'high'; system?: string; prompt: string; maxTokens?: number; /** JSON schema for structured output (Gemini responseJsonSchema); other providers rely on the prompt + our own validation */ jsonSchema?: object }
export type StockIn = { query: string; orientation?: 'landscape' | 'portrait'; max?: number }
export type TtsIn = { parts: string[]; voice?: string }
export type RenderIn = { jobId: string; runner?: 'auto' }
export type FetchIn = { url: string }
export interface FetchOut { url: string; title?: string; text: string }

// ---- state
export interface StateStore { get<T>(k: string): Promise<T | undefined>; set<T>(k: string, v: T): Promise<void> }
export interface BreakerState { openUntil: number; reason: string; kind: ErrorKind; consecutive: number }
export interface Counter {
  calls: number; ok: number; fail: number; skipped: number
  periodStart: number; usedInPeriod: number
  lastError?: { kind: ErrorKind; message: string; at: number }
  lastOkAt?: number; quota?: QuotaInfo
  /** times the provider was put on cooldown at once (second 503 in a row) and until when the latest one lasts */
  cooldowns?: number; lastCooldownUntil?: number
}
export interface Provenance {
  at: number; jobId?: string; capability: Capability; provider: string; ok: boolean
  fromProvider?: string; reason?: string; kind?: ErrorKind; cached?: boolean; ms: number; inputHash: string
  assets?: Asset[]
}
export type RouterEvent =
  | { type: 'skip'; provider: string; label: string; reason: 'no_key' | 'disabled' | 'breaker_open'; until?: number }
  | { type: 'fail'; provider: string; label: string; kind: ErrorKind; message: string }
  | { type: 'fallback'; from: string; to: string; message: string }
  | { type: 'ok'; provider: string; label: string; cached: boolean }
