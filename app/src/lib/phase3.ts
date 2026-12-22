import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ManualInputRequired, MemoryStore, PresetStore, Router, STARTER_PRESETS, buildScript, checkScript, makeAsk, newCache, runResearch, submitManualReply,
  type FactsTable, type RawReply, type ScriptDraft, type ManualRequest, type ScriptSentence, type StateStore, type NicheProfile,
} from '@core'
import { BUSINESS, TRUE_CRIME, ctx, fixtureChains, type FixtureNiche } from '@fixtures'
import antwerpRun from '../data/antwerp.json'
import moviepassRun from '../data/moviepass.json'

export type NicheKey = 'business' | 'crime' | 'antwerp' | 'moviepass'
/** `fx` is set for the invented practice examples. `real` is the saved live run on the Antwerp diamond heist (no model or website is called when it is shown). */
export const NICHES: Record<NicheKey, { fx?: FixtureNiche; real?: boolean; topic: string; name: string; sub: string; safety: 'standard' | 'true_crime' }> = {
  business: { fx: BUSINESS, topic: BUSINESS.topic, name: 'Business collapse', sub: 'Practice example: invented company "StreamNest"', safety: 'standard' },
  crime: { fx: TRUE_CRIME, topic: TRUE_CRIME.topic, name: 'True crime', sub: 'Practice example: invented case "Harlow Creek"', safety: 'true_crime' },
  moviepass: { real: true, topic: moviepassRun.topic, name: 'MoviePass collapse', sub: 'Real run, saved 22 Dec 2026 · research only, no script yet', safety: 'standard' },
  antwerp: { real: true, topic: antwerpRun.topic, name: 'Antwerp diamond heist', sub: 'Real run, saved 22 Dec 2026: real pages and a real model', safety: 'true_crime' },
}
/** The saved real run (core/runs/crime1.json, page text removed). */
export const ANTWERP = antwerpRun as unknown as { topic: string; table: FactsTable; draft: ScriptDraft }
export const MOVIEPASS = moviepassRun as unknown as { topic: string; table: FactsTable; draft: ScriptDraft | null }
export const REAL_RUNS: Partial<Record<NicheKey, { table: FactsTable; draft: ScriptDraft | null }>> = { antwerp: ANTWERP, moviepass: MOVIEPASS }

export type ResearchState =
  | { phase: 'loading' } | { phase: 'ready'; table: FactsTable }
  | { phase: 'manual'; request: ManualRequest; key: string; reason: string; done: number } | { phase: 'error'; message: string }

/** Runs the REAL research pipeline in the browser against the labelled fixture. Manual mode pauses at every model step. */
export function useResearch(niche: NicheKey, manual: boolean) {
  const [state, setState] = useState<ResearchState>({ phase: 'loading' })
  const cache = useRef(newCache()); const router = useRef<Router | null>(null); const seq = useRef(0)
  const run = useCallback(async () => {
    const my = ++seq.current; const fx = NICHES[niche].fx
    if (!fx) { setState({ phase: 'ready', table: REAL_RUNS[niche]!.table }); return }
    router.current ??= new Router(fixtureChains(fx), { store: new MemoryStore(), ctx: ctx() })
    try {
      const table = await runResearch(router.current, makeAsk(router.current, cache.current, { manual }), cache.current, { topic: fx.topic, fixture: true, publishers: fx.publishers })
      if (my === seq.current) setState({ phase: 'ready', table })
    } catch (e) {
      if (my !== seq.current) return
      if (e instanceof ManualInputRequired) setState({ phase: 'manual', request: e.request, key: e.key, reason: e.reason, done: Object.keys(cache.current.answers).length })
      else setState({ phase: 'error', message: (e as Error).message })
    }
  }, [niche, manual])
  useEffect(() => { cache.current = newCache(); router.current = null; setState({ phase: 'loading' }); void run() }, [niche, manual, run])
  /** Validates a pasted reply with the same schema as a provider reply; on success the job continues from the cache. */
  const submit = useCallback((reply: string) => {
    if (state.phase !== 'manual') return { ok: false as const, errors: ['No reply is being waited for.'], hint: '' }
    const r = submitManualReply(state.request, reply)
    if (r.ok) { cache.current.answers[state.key] = r.value; setState({ phase: 'loading' }); void run() }
    return r
  }, [state, run])
  return { state, submit }
}

/** The "model" reply for a manual step, taken from the fixture (so the demo works without a chat model). Labelled as fixture in the UI. */
export function fixtureReplyFor(niche: NicheKey, request: ManualRequest): string {
  const fx = NICHES[niche].fx!; const url = /URL: (\S+)/.exec(request.input.prompt)?.[1] ?? ''; const sid = /sourceId: (\S+)/.exec(request.input.prompt)?.[1] ?? 'S1'
  const m = fx.model[url] ?? { claims: [] }
  return JSON.stringify({ ...m, claims: m.claims.map((c) => ({ ...c, sourceId: sid })) }, null, 2)
}

// ---------- script drafts (fixtures): one clean, one with the kinds of problems the check must catch ----------
export type DraftKind = 'clean' | 'flawed'
const byAnchor = (t: FactsTable, a: string) => t.facts.find((f) => f.anchors.includes(a))
export function draftScript(niche: NicheKey, kind: DraftKind, t: FactsTable): ScriptSentence[] {
  const f = (a: string) => byAnchor(t, a); const id = (a: string) => (f(a) ? [f(a)!.id] : []); const by = (a: string) => f(a)?.reportedBy ?? 'the source'
  const C = (text: string, factIds: string[], beat = 'body'): ScriptSentence => ({ text, factIds, kind: 'claim', beat }); const F = (text: string): ScriptSentence => ({ text, factIds: [], kind: 'framing', beat: 'hook' })
  if (niche === 'business') return kind === 'clean' ? [
    F('So what actually happened to StreamNest?'),
    C(`Sources differ on the price: ${by('$480,000')} says $480,000 and ${by('$500,000')} says $500,000.`, [...id('$480,000'), ...id('$500,000')]),
    C(`The company laid off 310 employees, as reported by ${by('310')}.`, id('310')),
    C(`At its peak it had 2.4 million registered users, according to ${by('2.4 million')}.`, id('2.4 million')),
    F('That is the part the headlines skipped.'),
  ] : [
    F('In just 3 days everything changed.'),
    C('Lantern Holdings bought StreamNest for $520,000 on March 3, 2021.', id('$480,000')),
    C('Marcus Fenwick signed the deal.', id('$480,000')),
    C('The company laid off 310 employees.', id('310')),
    C('Sales rose 40% the next year.', []),
    C('The founders said "we never saw it coming at all".', id('$480,000')),
  ]
  return kind === 'clean' ? [
    F('This is a case about a missing museum piece.'),
    C('The brass astrolabe was stolen from the Harlow Creek Museum on October 14, 2021, and the museum valued it at $2.1 million.', id('October 14, 2021')),
    C(`Records show the alarm was disabled at 2:40 a.m., reported by ${by('2:40 a.m.')}.`, id('2:40 a.m.')),
    C(`According to ${by('June 9, 2022')}, Odalys Pemberton was convicted of grand theft on June 9, 2022 and sentenced to 4 years.`, id('June 9, 2022')),
    C(`According to ${by('July 1, 2022')}, Tobias Wrenfield was charged with conspiracy on July 1, 2022 and pleaded not guilty.`, id('July 1, 2022')),
    C(`Night guard Priya Anselm left her post for twenty minutes, according to ${by('twenty minutes')}.`, id('twenty minutes')),
    F('What the record shows, and what it does not, is where we begin.'),
  ] : [
    F('Picture this: the thief slips in at night.'),
    C('Tobias Wrenfield planned the whole thing on July 1, 2022.', id('July 1, 2022')),
    C('The scene was gory and graphic.', id('October 14, 2021')),
    C('She whispered that it was done.', []),
    C('The astrolabe was worth $3 million.', id('October 14, 2021')),
    C('Odalys Pemberton was convicted of grand theft on June 9, 2022 and sentenced to 4 years.', id('June 9, 2022')),
  ]
}
export { checkScript }

// ---------- Phase 4: the REAL generator, run in the browser against the labelled fixture model ----------
export type GenState = { phase: 'idle' | 'running' } | { phase: 'ready'; draft: ScriptDraft; raw: RawReply[] } | { phase: 'error'; message: string }
export function useGenerated(niche: NicheKey, table: FactsTable | null, enabled: boolean) {
  const [state, setState] = useState<GenState>({ phase: 'idle' })
  useEffect(() => {
    if (!enabled || !table) return; let live = true
    if (!NICHES[niche].fx) { const d = REAL_RUNS[niche]?.draft; if (d) setState({ phase: 'ready', draft: d, raw: [] }); else setState({ phase: 'error', message: 'No script has been written for this run. The facts come first: you review them, then I write the script.' }); return }
    setState({ phase: 'running' })
    const fx = NICHES[niche].fx!; const router = new Router(fixtureChains(fx), { store: new MemoryStore(), ctx: ctx() }); const raw: RawReply[] = []
    const ask = makeAsk(router, newCache(), { onRaw: (r) => raw.push(r) }); const profile = STARTER_PRESETS.find((p) => p.id === (niche === 'crime' ? 'starter-true-crime' : 'starter-business-collapse'))!
    buildScript(ask, table, profile, 'long').then((draft) => live && setState({ phase: 'ready', draft, raw }), (e: Error) => live && setState({ phase: 'error', message: e.message }))
    return () => { live = false }
  }, [niche, table, enabled])
  return state
}
/** What the Live screen shows for the fixture job: written by the Research and Script screens, read by Live. */
export interface JobRecord { niche: NicheKey; topic: string; research: boolean; script: boolean; approved: boolean; at: number }
export const JOB_KEY = 'rw.job'
export const writeJob = (p: Partial<JobRecord> & { niche: NicheKey }) => { try { const prev = JSON.parse(localStorage.getItem(JOB_KEY) ?? 'null') as JobRecord | null; const base = prev && prev.niche === p.niche ? prev : { niche: p.niche, topic: NICHES[p.niche].topic, research: false, script: false, approved: false, at: 0 }; localStorage.setItem(JOB_KEY, JSON.stringify({ ...base, ...p, at: Date.now() })) } catch { /* ignore */ } }
export const readJob = (): JobRecord | null => { try { return JSON.parse(localStorage.getItem(JOB_KEY) ?? 'null') } catch { return null } }

// ---------- preset storage (localStorage-backed StateStore) ----------
const LS = 'rw.store.'
export const localStore: StateStore = {
  async get<T>(k: string) { try { const v = localStorage.getItem(LS + k); return v == null ? undefined : (JSON.parse(v) as T) } catch { return undefined } },
  async set<T>(k: string, v: T) { try { if (v === undefined) localStorage.removeItem(LS + k); else localStorage.setItem(LS + k, JSON.stringify(v)) } catch { /* storage full or blocked */ } },
}
export const presets = new PresetStore(localStore)
export type { NicheProfile }
