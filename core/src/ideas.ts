/**
 * Topic finder: a niche in, proven topics out. "Proven" is measured, never guessed: recent YouTube videos in the niche are read through YouTube's own data
 * service, and each one is compared with what its channel normally gets. A model only names the pattern and writes new ideas; every idea must point at real
 * videos from the list, and the order comes from their numbers. Past views show that a subject has worked for others. They do not promise anything.
 */
import type { Ask } from './research'
import type { FilmFormat, FilmInput } from './film'
export interface Proof { id: string; title: string; channel: string; views: number; usual: number; times: number; subs?: number; days: number; seconds: number; score: number }
export interface TopicIdea { idea: string; title: string; why: string; truth: FilmInput['truth']; proof: Proof[]; score: number }
export interface TopicSearch { id: string; niche: string; format: FilmFormat; state: 'running' | 'done' | 'failed'; step?: string; message?: string; at: string; ideas?: TopicIdea[]; looked?: { searches: number; videos: number; channels: number } }
export class YouTubeError extends Error { constructor(public code: 'no_key' | 'bad_key' | 'quota' | 'other', m: string) { super(m) } }
type Get = (path: string, q: Record<string, string>) => Promise<any>
/** One reader for YouTube's data service, with its failures turned into plain sentences. */
export function youtube(key: string | undefined, f: typeof fetch): Get {
  return async (path, q) => {
    if (!key) throw new YouTubeError('no_key', 'The free YouTube key is not added yet.')
    const r = await f(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams(q)}`, { headers: { 'x-goog-api-key': key } }); if (r.ok) return r.json()
    const t = await r.text(); if (/quotaExceeded|dailyLimit|rateLimitExceeded|RESOURCE_EXHAUSTED/i.test(t)) throw new YouTubeError('quota', "Today's free YouTube searches are used up. They refill at 9 AM Lagos time.")
    if (/accessNotConfigured|SERVICE_DISABLED|has not been used/i.test(t)) throw new YouTubeError('bad_key', 'The key works, but "YouTube Data API v3" is not switched on for it. Switch it on in Google Cloud, wait two minutes, then try again.')
    if (/API_KEY_INVALID|keyInvalid|not valid|API_KEY_SERVICE_BLOCKED|blocked/i.test(t) || r.status === 401) throw new YouTubeError('bad_key', 'YouTube did not accept the key. Copy it again from Google Cloud and save it again on GitHub.')
    throw new YouTubeError('other', `YouTube answered with an error (${r.status}). Try again in a few minutes.`)
  }
}
export const isoSeconds = (d: string): number => { const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(d ?? ''); return m ? +(m[1] ?? 0) * 86400 + +(m[2] ?? 0) * 3600 + +(m[3] ?? 0) * 60 + +(m[4] ?? 0) : 0 }
export const median = (a: number[]): number => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const fits = (sec: number, f: FilmFormat) => (f === 'short' ? sec > 5 && sec <= 180 : sec > 180 && sec <= 5400)
/** How strongly a video beats its channel, with a little extra when the channel is small (a new channel can do it too) and when it is recent. */
export const proofScore = (times: number, subs: number | undefined, days: number, views: number) => Math.log2(Math.max(1, Math.min(times, 200))) + (subs == null ? 0 : subs < 10_000 ? 2 : subs < 100_000 ? 1 : 0) + (days <= 30 ? 1 : days <= 60 ? 0.5 : 0) + Math.min(2, Math.log10(Math.max(1, views / 10_000)))
const latin = (t: string) => { const L = t.replace(/[^\p{L}]/gu, ''); return L.length > 3 && (L.match(/[A-Za-z]/g)?.length ?? 0) / L.length > 0.9 }
const NOT_NARRATED = /\b(official (music )?video|lyrics?|full movie|trailer|live ?stream|gameplay|full episode|podcast|karaoke|asmr|unboxing|vlog)\b/i
const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n))
export const SEARCH_BUDGET = 5

export async function findProof(get: Get, queries: string[], format: FilmFormat, now: Date): Promise<{ proof: Proof[]; videos: number; channels: number; searches: number }> {
  const after = new Date(now.getTime() - (format === 'short' ? 90 : 180) * 86400e3).toISOString().slice(0, 19) + 'Z', ids = new Set<string>(); let searches = 0
  const jobs = queries.slice(0, SEARCH_BUDGET - 1).map((q) => ({ q, order: 'viewCount', dur: format === 'short' ? 'short' : 'medium' })); if (queries[0]) jobs.push(format === 'short' ? { q: queries[0], order: 'relevance', dur: 'short' } : { q: queries[0], order: 'viewCount', dur: 'long' })
  for (const j of jobs) { const r = await get('search', { part: 'id', type: 'video', maxResults: '50', q: j.q, order: j.order, videoDuration: j.dur, publishedAfter: after, relevanceLanguage: 'en', safeSearch: 'moderate' }); searches++; for (const i of r.items ?? []) if (i.id?.videoId) ids.add(i.id.videoId) }
  const V: any[] = []; for (const c of chunk([...ids], 50)) V.push(...((await get('videos', { part: 'snippet,statistics,contentDetails', id: c.join(','), maxResults: '50' })).items ?? []))
  const min = format === 'short' ? 20_000 : 10_000, ok = V.filter((v) => { const lang = v.snippet?.defaultAudioLanguage ?? v.snippet?.defaultLanguage; return fits(isoSeconds(v.contentDetails?.duration), format) && Number(v.statistics?.viewCount ?? 0) >= min && latin(v.snippet?.title ?? '') && (!lang || /^en/i.test(lang)) && !NOT_NARRATED.test(v.snippet.title) && !['10', '20'].includes(v.snippet.categoryId) && v.snippet.liveBroadcastContent !== 'live' })
  const chan = new Map<string, any>(); for (const c of chunk([...new Set(ok.map((v) => v.snippet.channelId as string))], 50)) for (const x of (await get('channels', { part: 'statistics,contentDetails', id: c.join(','), maxResults: '50' })).items ?? []) chan.set(x.id, x)
  // the channels worth a closer look: the best of the rough guess (views against subscribers), one entry each
  const rough = ok.map((v) => { const c = chan.get(v.snippet.channelId), subs = c && !c.statistics?.hiddenSubscriberCount ? Number(c.statistics?.subscriberCount ?? 0) : undefined; return { v, c, subs, r: Number(v.statistics.viewCount) / Math.max(1000, subs ?? 50_000) } }).filter((x) => x.c).sort((a, b) => b.r - a.r)
  const look = [...new Set(rough.map((x) => x.c.id as string))].slice(0, 32), usual = new Map<string, number>()
  for (const id of look) { // what this channel normally gets: the middle of its last uploads of the same length, the video itself not counted
    try { const L = ((await get('playlistItems', { part: 'contentDetails', playlistId: chan.get(id).contentDetails.relatedPlaylists.uploads, maxResults: '30' })).items ?? []).map((i: any) => i.contentDetails.videoId) as string[]; const own = new Set(rough.filter((x) => x.c.id === id).slice(0, 1).map((x) => x.v.id)), U = ((await get('videos', { part: 'statistics,contentDetails,snippet', id: L.join(','), maxResults: '50' })).items ?? []).filter((v: any) => !own.has(v.id) && fits(isoSeconds(v.contentDetails?.duration), format) && now.getTime() - Date.parse(v.snippet?.publishedAt) > 2 * 86400e3); if (U.length >= 4) usual.set(id, median(U.map((v: any) => Number(v.statistics?.viewCount ?? 0)))) } catch (e) { if (e instanceof YouTubeError && e.code === 'quota') break }
  }
  const per = new Map<string, number>(), proof = rough.filter((x) => usual.has(x.c.id)).map(({ v, c, subs }): Proof => { const views = Number(v.statistics.viewCount), u = Math.max(1, Math.round(usual.get(c.id)!)), times = Math.round((views / u) * 10) / 10, days = Math.max(1, Math.round((now.getTime() - Date.parse(v.snippet.publishedAt)) / 86400e3)); return { id: v.id, title: v.snippet.title, channel: v.snippet.channelTitle, views, usual: u, times, subs, days, seconds: isoSeconds(v.contentDetails.duration), score: Math.round(proofScore(times, subs, days, views) * 100) / 100 } })
    .filter((p) => p.times >= 3).sort((a, b) => b.score - a.score).filter((p) => { const n = (per.get(p.channel) ?? 0) + 1; per.set(p.channel, n); return n <= 2 })
  return { proof: proof.slice(0, 24), videos: V.length, channels: usual.size, searches }
}
const num = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}K` : String(n))
const words = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3))
const same = (a: string, b: string) => { const A = words(a), B = words(b); let n = 0; for (const w of A) if (B.has(w)) n++; return n / Math.max(1, Math.min(A.size, B.size)) > 0.7 }
export interface IdeaDeps { ask: Ask; get: Get; now: () => Date; save: (p: Partial<TopicSearch>) => Promise<void> }
export function checkNiche(raw: unknown): { ok: true; niche: string; format: FilmFormat; skip: string[] } | { ok: false; message: string } { const o = (raw ?? {}) as Record<string, unknown>, niche = typeof o.niche === 'string' ? o.niche.replace(/\s+/g, ' ').trim().slice(0, 80) : ''; return niche.length < 3 ? { ok: false, message: 'Type a niche, like "true crime".' } : { ok: true, niche, format: o.format === 'long' ? 'long' : 'short', skip: (Array.isArray(o.skip) ? o.skip : []).filter((x): x is string => typeof x === 'string').map((x) => x.slice(0, 120)).slice(0, 40) } }
export async function findNicheTopics(d: IdeaDeps, a: { niche: string; format: FilmFormat; skip: string[] }): Promise<TopicSearch['ideas']> {
  await d.save({ step: 'Choosing what to search for' }); let Q: string[] = []
  try { Q = (await d.ask<{ queries: string[] }>('queries', 'topicQueries', { system: 'You know what people type into YouTube. Reply with ONE JSON object only.', prompt: `NICHE: ${a.niche}\nGive 4 different YouTube searches (2 to 5 words each, English) that surface popular narrated ${a.format === 'short' ? 'Shorts' : 'videos of 5 to 40 minutes'} in this niche. Cover different corners of the niche. No channel names, no years, no hashtags, no "viral" or "trending".`, maxTokens: 200 }, { prefer: ['groq_120b', 'gemini', 'groq'] })).queries } catch { /* the niche itself is searched */ }
  Q = [...new Set([a.niche, ...Q.map((q) => String(q).replace(/[#"|]/g, '').trim().slice(0, 60)).filter((q) => q.length > 2)])].slice(0, 4); if (Q.length < 2) Q.push(`${a.niche} story`, `${a.niche} explained`)
  await d.save({ step: 'Reading real views on YouTube' }); const f = await findProof(d.get, Q, a.format, d.now()), P = f.proof; await d.save({ looked: { searches: f.searches, videos: f.videos, channels: f.channels } })
  if (P.length < 3) throw new Error(`Only ${P.length} video${P.length === 1 ? '' : 's'} in "${a.niche}" did much better than normal for its channel lately. Try wider words for the niche, or the other length.`)
  await d.save({ step: 'Writing topics from what worked' })
  const r = await d.ask<{ topics: { idea: string; title: string; why: string; truth: string; from: number[] }[] }>('topics', 'nicheTopics', { system: 'You plan videos for a faceless narrated YouTube channel. You learn from proven videos without copying them. Reply with ONE JSON object only.', prompt: `NICHE: ${a.niche}\nFORMAT: ${a.format === 'short' ? 'Short, 35 to 55 seconds' : 'long video, 3 to 12 minutes'}\nThese recent videos did far better than normal for their own channel:\n${P.map((p, i) => `${i}. "${p.title}" | ${num(p.views)} views, ${p.times}x the channel's normal, ${p.subs == null ? 'subscribers hidden' : num(p.subs) + ' subscribers'}, ${p.days} days ago`).join('\n')}
${a.skip.length ? `\nALREADY MADE, do not repeat:\n${a.skip.map((s) => `- ${s}`).join('\n')}\n` : ''}
Write 7 NEW video topics.
- First find what the winners share: the kind of subject, the question in the title, the feeling. Use the same proven kind of subject and question with a different, specific case.
- "from" lists the numbers of the 1 to 3 videos each topic learns from. Only list a video when the topic truly shares its subject or question. Ignore videos that do not belong to the niche or that only work with the creator's own footage or face.
- "idea": one or two plain sentences that say exactly what happens or what is explained: who, where, what is strange. A stranger must understand it. Never copy a title from the list.
- "truth": "true" for real events (only events you are sure happened, with the real name, place and year in the idea), "story" for invented ones, "advice" for psychology, money, habits or how things work.
- "title": a working title under 60 characters. "why": one plain sentence naming what the proven videos have in common. Promise no views.
- Topics must differ from each other and work with narration over drawn, 3D or stock pictures. Nothing sexual, no real private people accused of anything.`, maxTokens: 2600 }, { prefer: ['gemini_36', 'groq_120b', 'gemini_35', 'gemini_37', 'gemini_3f', 'gemini'], tries: 4 })
  const out: TopicIdea[] = []; for (const t of r.topics ?? []) {
    const idea = String(t.idea ?? '').replace(/\s+/g, ' ').trim().slice(0, 500), title = String(t.title ?? '').replace(/["*]/g, '').trim().slice(0, 90), proof = [...new Set((t.from ?? []).filter((i) => Number.isInteger(i) && P[i]))].slice(0, 3).map((i) => P[i]).sort((x, y) => y.score - x.score)
    if (idea.length < 20 || !title || !proof.length || P.some((p) => p.title.toLowerCase().trim() === title.toLowerCase()) || a.skip.some((s) => same(s, title)) || out.some((o) => same(o.title, title))) continue
    out.push({ idea, title, why: String(t.why ?? '').trim().slice(0, 240), truth: (['true', 'story', 'advice'] as const).find((x) => x === t.truth) ?? 'story', proof, score: Math.round((proof.reduce((n, p) => n + p.score, 0) / proof.length + proof.length * 0.25) * 100) / 100 })
  }
  if (!out.length) throw new Error('Good videos were found, but no usable topics came out of them. Press the button again.')
  return out.sort((x, y) => y.score - x.score).slice(0, 5)
}
/** Runs a whole search and leaves a readable record whatever happens. */
export async function runTopicSearch(d: Omit<IdeaDeps, 'save'> & { write: (t: TopicSearch) => Promise<void>; mask?: (s: string) => string }, id: string, raw: unknown): Promise<TopicSearch> {
  const c = checkNiche(raw); let t: TopicSearch = { id, niche: c.ok ? c.niche : '', format: c.ok ? c.format : 'short', state: 'running', step: 'Starting', at: d.now().toISOString() }; const save = async (p: Partial<TopicSearch>) => { t = { ...t, ...p }; await d.write(t) }
  if (!c.ok) { await save({ state: 'failed', step: undefined, message: c.message }); return t }
  try { const ideas = await findNicheTopics({ ...d, save }, c); await save({ state: 'done', step: undefined, ideas }) } catch (e) { const m = (e as Error).message ?? String(e); await save({ state: 'failed', step: undefined, message: (d.mask ?? String)(/All llm providers failed/i.test(m) ? 'The free AI is busy right now. Try again in a few minutes.' : m).slice(0, 300) }) }
  return t
}
