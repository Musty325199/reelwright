import type { LimitHint, Period } from './types'
const MIN = 60_000
export const PERIOD_MS: Record<Period, number> = { minute: MIN, hour: 60 * MIN, day: 24 * 60 * MIN, month: 30 * 24 * 60 * MIN }

function pacificOffsetMs(ts: number): number {
  // offset (ms) to add to UTC to get Pacific wall time at ts
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(ts))
  const g = (t: string) => Number(parts.find((p) => p.type === t)!.value)
  return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - Math.floor(ts / 1000) * 1000
}
/** start of the period containing ts */
export function periodStart(h: LimitHint, ts: number): number {
  if (h.period === 'minute' || h.period === 'hour') return Math.floor(ts / PERIOD_MS[h.period]) * PERIOD_MS[h.period]
  if (h.period === 'day') {
    if (h.tz === 'pacific') { const off = pacificOffsetMs(ts); return Math.floor((ts + off) / PERIOD_MS.day) * PERIOD_MS.day - off }
    return Math.floor(ts / PERIOD_MS.day) * PERIOD_MS.day
  }
  const d = new Date(ts); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)
}
export function nextReset(h: LimitHint, ts: number): number {
  const s = periodStart(h, ts)
  if (h.period === 'month') { const d = new Date(s); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) }
  if (h.period === 'day' && h.tz === 'pacific') {
    // handle DST: next midnight Pacific after ts
    let t = s + PERIOD_MS.day; const off = pacificOffsetMs(t); return Math.floor((t + off) / PERIOD_MS.day) * PERIOD_MS.day - off
  }
  return s + PERIOD_MS[h.period]
}
