/** Optional demand check (OFF by default). Shows whether people look for the topic before a script is written. Free sources first; vidIQ only with per-use approval and a quoted cost. */
export interface DemandSignal { source: string; label: string; value: number | null; unit: string; note: string; free: boolean }
export interface DemandConfig { enabled: boolean }
export const DEFAULT_DEMAND: DemandConfig = { enabled: false }

export class VidiqNotApproved extends Error { constructor() { super('vidIQ was not approved for this use: a quoted cost and your explicit approval are required each time.'); this.name = 'VidiqNotApproved' } }
export interface VidiqApproval { quotedCredits: number; approvedAt: number; approvedFor: string }
/** Gate: the vidIQ step can only be built by passing an approval that carries the quoted cost. */
export function requireVidiqApproval(a: VidiqApproval | undefined, topic: string): VidiqApproval {
  if (!a || !(a.quotedCredits >= 0) || !a.approvedAt || a.approvedFor !== topic) throw new VidiqNotApproved()
  return a
}

/** Wikimedia pageviews (free, no key). Endpoint pattern and the mandatory User-Agent come from the Wikimedia AQS docs (read 2026-12-22); response field names were NOT shown there, so `items[].views` is UNVERIFIED until a live call. */
export async function wikipediaPageviews(fetchFn: typeof fetch, article: string, end: Date, days = 90): Promise<DemandSignal> {
  const d = (x: Date) => x.toISOString().slice(0, 10).replace(/-/g, ''); const start = new Date(end.getTime() - days * 86400000)
  const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia.org/all-access/user/${encodeURIComponent(article.replace(/ /g, '_'))}/daily/${d(start)}/${d(end)}`
  try {
    const r = await fetchFn(url, { headers: { 'user-agent': 'Reelwright/0.1 (research tool)' } })
    if (!r.ok) return { source: 'wikipedia_pageviews', label: 'Wikipedia page views', value: null, unit: 'views', note: `Unavailable (HTTP ${r.status})`, free: true }
    const j: any = await r.json(); const items: any[] = j.items ?? []
    return { source: 'wikipedia_pageviews', label: `Wikipedia page views, last ${days} days`, value: items.reduce((n, x) => n + (Number(x.views) || 0), 0), unit: 'views', note: items.length ? 'Shows interest in the topic, not YouTube demand.' : 'No data returned for that article title.', free: true }
  } catch (e) { return { source: 'wikipedia_pageviews', label: 'Wikipedia page views', value: null, unit: 'views', note: `Unavailable: ${(e as Error).message}`, free: true } }
}
