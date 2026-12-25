/**
 * Who may write a script, and what happens when they cannot.
 * Only the three strongest free writers write, edit and judge. When Google says "busy" (it does, right after the daily refill, when everyone comes back) the
 * studio waits and asks again. When the day's free requests are really gone it stops with WaitForBest: the film is parked and started again later by itself.
 * A weaker model never writes a script.
 */
import type { Ask } from './research'
import type { SchemaName } from './schemas'
import { AllProvidersExhausted } from './router'
export const TOP_WRITERS = ['gemini_38', 'gemini_4h', 'gemini_37']
/** the parts of a script; everything else (choices, fact checks, scene plans) keeps its own models */
const WRITING: SchemaName[] = ['filmStory', 'filmOutline', 'filmLines', 'filmJudge']
export class WaitForBest extends Error { constructor(public why: 'busy' | 'used_up', public at: number) { super(why === 'busy' ? 'The best writers are busy' : "Today's requests for the best writers are used up"); this.name = 'WaitForBest' } }
/** Google's day turns at midnight in California: 9 AM in Lagos in winter, 8 AM when America is on summer time. */
export function nextRefill(now: number): number {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' })
  const p = Object.fromEntries(f.formatToParts(new Date(now)).map((x) => [x.type, Number(x.value)])); let t = now + (86_400 - (p.hour * 3600 + p.minute * 60 + p.second)) * 1000
  // a clock change on that night moves midnight by an hour
  const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', hourCycle: 'h23' }).format(new Date(t))); if (h === 23) t += 3600_000; else if (h === 1) t -= 3600_000; return Math.floor(t / 1000) * 1000
}
const gone = (r: string) => /per day|limit reached|^quota/i.test(r)
export interface StrongOpts { now: () => number; wait: (ms: number) => Promise<void>; log?: (s: string) => void; /** seconds between tries while the writers are busy; one list for the whole run, so a busy day cannot eat the free minutes */ waits?: number[] }
export function strongAsk(ask: Ask, o: StrongOpts): Ask {
  const waits = [...(o.waits ?? [95, 120, 150, 180, 180, 180])]
  return async <T,>(key: string, schema: SchemaName, input: Parameters<Ask>[2], opts?: Parameters<Ask>[3]): Promise<T> => {
    if (!WRITING.includes(schema)) return ask<T>(key, schema, input, opts)
    // the judge should not be the model that wrote it
    const turn = schema === 'filmJudge' ? 1 : 0, only = [...TOP_WRITERS.slice(turn), ...TOP_WRITERS.slice(0, turn)]
    for (;;) {
      try { return await ask<T>(key, schema, input, { only, tries: 3 }) } catch (e) {
        if (!(e instanceof AllProvidersExhausted)) throw e
        if (e.attempts.length && e.attempts.every((a) => gone(a.reason))) throw new WaitForBest('used_up', nextRefill(o.now()))
        const s = waits.shift(); if (s == null) throw new WaitForBest('busy', o.now() + 30 * 60_000)
        o.log?.(`the best writers are busy, trying again in ${s} s`); await o.wait(s * 1000)
      }
    }
  }
}
