/**
 * Topic finder: a niche in, proven topics out. "Proven" is measured, never guessed: recent YouTube videos in the niche are read through YouTube's own data
 * service, and each one is compared with what its channel normally gets. A model only names the pattern and writes new ideas; every idea must point at real
 * videos from the list, and the order comes from their numbers. Past views show that a subject has worked for others. They do not promise anything.
 */
import type { Ask } from './research'
import type { FilmFormat, FilmInput } from './film'
import { SCHEMAS } from './schemas'
export interface Proof { id: string; title: string; channel: string; views: number; usual: number; times: number; subs?: number; days: number; seconds: number; score: number; /** the start of its description, for judging what it is */ text?: string }
export interface TopicIdea { idea: string; title: string; why: string; truth: FilmInput['truth']; proof: Proof[]; score: number; /** the article that shows a true topic really happened */ real?: { name: string; url: string } }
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
/** English letters are not enough: many Hindi or Spanish videos have an English title that names the language or uses a few give-away words. */
const OTHER_LANGUAGE = /\b(hindi|urdu|tamil|telugu|bangla|bengali|marathi|punjabi|malayalam|kannada|gujarati|nepali|bhojpuri|indonesia|tagalog|pinoy|espa[nñ]ol|portugu[eê]s|kahani(ya|yan)?|kahaniyan|bhoot|bhutiya|khooni|chudail|horror ki|historia|cerita|kisah|cuento|hist[oó]ria)\b/i
const inNiche = (p: Proof, niche: string) => { const T = `${p.title} ${p.text ?? ''}`.toLowerCase(); return [...words(niche)].some((w) => T.includes(w.replace(/(ies|s)$/, ''))) }
const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n))
export const SEARCH_BUDGET = 5

export async function findProof(get: Get, queries: string[], format: FilmFormat, now: Date): Promise<{ proof: Proof[]; videos: number; channels: number; searches: number }> {
  const after = new Date(now.getTime() - (format === 'short' ? 90 : 180) * 86400e3).toISOString().slice(0, 19) + 'Z', ids = new Set<string>(); let searches = 0
  const jobs = queries.slice(0, SEARCH_BUDGET - 1).map((q) => ({ q, order: 'viewCount', dur: format === 'short' ? 'short' : 'medium' })); if (queries[0]) jobs.push(format === 'short' ? { q: queries[0], order: 'relevance', dur: 'short' } : { q: queries[0], order: 'viewCount', dur: 'long' })
  for (const j of jobs) { const r = await get('search', { part: 'id', type: 'video', maxResults: '50', q: j.q, order: j.order, videoDuration: j.dur, publishedAfter: after, relevanceLanguage: 'en', regionCode: 'US', safeSearch: 'moderate' }); searches++; for (const i of r.items ?? []) if (i.id?.videoId) ids.add(i.id.videoId) }
  const V: any[] = []; for (const c of chunk([...ids], 50)) V.push(...((await get('videos', { part: 'snippet,statistics,contentDetails', id: c.join(','), maxResults: '50' })).items ?? []))
  const min = format === 'short' ? 20_000 : 10_000, ok = V.filter((v) => { const lang = v.snippet?.defaultAudioLanguage ?? v.snippet?.defaultLanguage; return fits(isoSeconds(v.contentDetails?.duration), format) && Number(v.statistics?.viewCount ?? 0) >= min && latin(v.snippet?.title ?? '') && (!lang || /^en/i.test(lang)) && !NOT_NARRATED.test(v.snippet.title) && !OTHER_LANGUAGE.test(`${v.snippet.title} ${v.snippet.channelTitle ?? ''} ${(v.snippet.tags ?? []).slice(0, 12).join(' ')} ${String(v.snippet.description ?? '').slice(0, 300)}`) && !['10', '20'].includes(v.snippet.categoryId) && v.snippet.liveBroadcastContent !== 'live' })
  const chan = new Map<string, any>(); for (const c of chunk([...new Set(ok.map((v) => v.snippet.channelId as string))], 50)) for (const x of (await get('channels', { part: 'statistics,contentDetails', id: c.join(','), maxResults: '50' })).items ?? []) chan.set(x.id, x)
  // the channels worth a closer look: the best of the rough guess (views against subscribers), one entry each
  const rough = ok.map((v) => { const c = chan.get(v.snippet.channelId), subs = c && !c.statistics?.hiddenSubscriberCount ? Number(c.statistics?.subscriberCount ?? 0) : undefined; return { v, c, subs, r: Number(v.statistics.viewCount) / Math.max(1000, subs ?? 50_000) } }).filter((x) => x.c).sort((a, b) => b.r - a.r)
  const look = [...new Set(rough.map((x) => x.c.id as string))].slice(0, 45), usual = new Map<string, number>()
  for (const id of look) { // what this channel normally gets: the middle of its last uploads of the same length, the video itself not counted
    try { const L = ((await get('playlistItems', { part: 'contentDetails', playlistId: chan.get(id).contentDetails.relatedPlaylists.uploads, maxResults: '30' })).items ?? []).map((i: any) => i.contentDetails.videoId) as string[]; const own = new Set(rough.filter((x) => x.c.id === id).slice(0, 1).map((x) => x.v.id)), U = ((await get('videos', { part: 'statistics,contentDetails,snippet', id: L.join(','), maxResults: '50' })).items ?? []).filter((v: any) => !own.has(v.id) && fits(isoSeconds(v.contentDetails?.duration), format) && now.getTime() - Date.parse(v.snippet?.publishedAt) > 2 * 86400e3); if (U.length >= 4) usual.set(id, median(U.map((v: any) => Number(v.statistics?.viewCount ?? 0)))) } catch (e) { if (e instanceof YouTubeError && e.code === 'quota') break }
  }
  const per = new Map<string, number>(), proof = rough.filter((x) => usual.has(x.c.id)).map(({ v, c, subs }): Proof => { const views = Number(v.statistics.viewCount), u = Math.max(1, Math.round(usual.get(c.id)!)), times = Math.round((views / u) * 10) / 10, days = Math.max(1, Math.round((now.getTime() - Date.parse(v.snippet.publishedAt)) / 86400e3)); return { id: v.id, title: v.snippet.title, channel: v.snippet.channelTitle, views, usual: u, times, subs, days, seconds: isoSeconds(v.contentDetails.duration), text: String(v.snippet.description ?? '').replace(/https?:\S+|#\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 160) || undefined, score: Math.round(proofScore(times, subs, days, views) * 100) / 100 } })
    .filter((p) => p.times >= 3).sort((a, b) => b.score - a.score).filter((p) => { const n = (per.get(p.channel) ?? 0) + 1; per.set(p.channel, n); return n <= 2 })
  return { proof: proof.slice(0, 32), videos: V.length, channels: usual.size, searches }
}
const num = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}K` : String(n))
const words = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3))
const same = (a: string, b: string) => { const A = words(a), B = words(b); let n = 0; for (const w of A) if (B.has(w)) n++; return n / Math.max(1, Math.min(A.size, B.size)) > 0.7 }
/** Did it really happen? A true topic must name a person, place or event that has its own Wikipedia article. Models invent cases with great confidence; this catches them. */
export function realArticle(f: typeof fetch) { return async (name: string): Promise<{ name: string; url: string } | null> => {
  const r = await f(`https://en.wikipedia.org/w/api.php?${new URLSearchParams({ action: 'query', list: 'search', srsearch: name, srlimit: '4', format: 'json', origin: '*' })}`, { headers: { 'user-agent': 'reelwright/1.0 (personal video studio)' } }); if (!r.ok) throw new Error('wiki'); const L = ((await r.json()) as { query?: { search?: { title: string; snippet: string }[] } }).query?.search ?? []
  const W = [...words(name)].filter((w) => !['murder', 'case', 'death', 'killing', 'disappearance', 'story', 'mystery', 'heist', 'robbery', 'trial', 'incident', 'fraud', 'scandal'].includes(w)); if (!W.length) return null
  const hit = L.find((x) => { const t = words(x.title); return W.filter((w) => t.has(w)).length / W.length >= 0.6 }); return hit ? { name: hit.title, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(hit.title.replace(/ /g, '_'))}` } : null
} }
const REAL_NICHE = /\b(true|real|history|historical|crimes?|criminal|documentar(y|ies)|biograph(y|ies)|science|space|nature|animals?|geography|business|compan(y|ies)|tech|war|ancient|disasters?|unsolved|facts?|news|sports?)\b/i
export interface IdeaDeps { /** finds the article behind a real event */ check?: (name: string) => Promise<{ name: string; url: string } | null>; ask: Ask; get: Get; now: () => Date; save: (p: Partial<TopicSearch>) => Promise<void> }
export function checkNiche(raw: unknown): { ok: true; niche: string; format: FilmFormat; skip: string[] } | { ok: false; message: string } { const o = (raw ?? {}) as Record<string, unknown>, niche = typeof o.niche === 'string' ? o.niche.replace(/\s+/g, ' ').trim().slice(0, 80) : ''; return niche.length < 3 ? { ok: false, message: 'Type a niche, like "true crime".' } : { ok: true, niche, format: o.format === 'long' ? 'long' : 'short', skip: (Array.isArray(o.skip) ? o.skip : []).filter((x): x is string => typeof x === 'string').map((x) => x.slice(0, 120)).slice(0, 40) } }
export async function findNicheTopics(d: IdeaDeps, a: { niche: string; format: FilmFormat; skip: string[] }): Promise<TopicSearch['ideas']> {
  await d.save({ step: 'Choosing what to search for' }); let Q: string[] = []
  try { Q = (await d.ask<{ queries: string[] }>('queries', 'topicQueries', { system: 'You know what people type into YouTube. Reply with ONE JSON object only.', prompt: `NICHE: ${a.niche}\nGive 4 different YouTube searches (2 to 5 words each, English) that surface popular narrated ${a.format === 'short' ? 'Shorts' : 'videos of 5 to 40 minutes'} in this niche. Cover different corners of the niche. No channel names, no years, no hashtags, no "viral" or "trending".`, maxTokens: 1500, jsonSchema: SCHEMAS.topicQueries }, { prefer: ['groq_120b', 'gemini', 'groq'] })).queries } catch { /* the niche itself is searched */ }
  Q = [...new Set([a.niche, ...Q.map((q) => String(q).replace(/[#"|]/g, '').trim().slice(0, 60)).filter((q) => q.length > 2)])].slice(0, 4); if (Q.length < 2) Q.push(`${a.niche} story`, `${a.niche} explained`)
  await d.save({ step: 'Reading real views on YouTube' }); const f = await findProof(d.get, Q, a.format, d.now()), P = f.proof; await d.save({ looked: { searches: f.searches, videos: f.videos, channels: f.channels } })
  if (P.length < 3) throw new Error(`Only ${P.length} video${P.length === 1 ? '' : 's'} in "${a.niche}" did much better than normal for its channel lately. Try wider words for the niche, or the other length.`)
  // numbers alone let strangers in (a meme that tagged itself #scary), so each video is read once: does it belong here, and what exactly made people click?
  await d.save({ step: 'Checking each video belongs to the niche' }); let keep: { i: number; about: string }[] = []
  try { const r = await d.ask<{ videos: { i: number; fits: boolean; about: string }[] }>('fit', 'topicFit', { system: 'You sort YouTube videos strictly and honestly. Reply with ONE JSON object only.', prompt: `NICHE: ${a.niche}\n\nVIDEOS:\n${P.map((p, i) => `${i}. "${p.title}" by ${p.channel}${p.text ? ` | says: ${p.text}` : ''}`).join('\n')}\n\nFor EVERY video give "i", "fits" and "about".\n"fits" is true only when the video clearly belongs to the niche "${a.niche}", is in English, and is a told story or an explanation that could be made with a narrator over pictures. False for memes, dances, makeup, music, gameplay, film or cartoon clips, reactions, personal vlogs, other languages, and anything that only borrows a hashtag.\n"about": when it fits, the exact subject and the curiosity in it, under 14 words. If you cannot tell what happens from the title and text, "fits" is false.`, maxTokens: 6000, jsonSchema: SCHEMAS.topicFit }, { prefer: ['gemini_35', 'groq_120b', 'gemini', 'gemini_3f'], tries: 3 }); keep = (r.videos ?? []).filter((v) => v.fits === true && Number.isInteger(v.i) && P[v.i]).map((v) => ({ i: v.i, about: String(v.about ?? '').slice(0, 140) })) } catch { keep = P.map((p, i) => ({ i, about: '' })).filter(({ i }) => inNiche(P[i], a.niche)) }
  keep = keep.filter((k, n) => keep.findIndex((x) => x.i === k.i) === n).sort((x, y) => x.i - y.i); if (keep.length < 2) throw new Error(`Many videos did well, but only ${keep.length} really belonged to "${a.niche}". Try a more exact niche, or the other length.`)
  await d.save({ step: 'Writing topics from what worked' }); const real = REAL_NICHE.test(a.niche)
  const r = await d.ask<{ topics: { idea: string; title: string; why: string; truth: string; from: number[]; about?: string }[] }>('topics', 'nicheTopics', { system: 'You are the head writer of a faceless narrated YouTube channel that people binge. You learn what made proven videos work and then write something new and better. Reply with ONE JSON object only.', prompt: `NICHE: ${a.niche}\nFORMAT: ${a.format === 'short' ? 'Short, 35 to 55 seconds' : 'long video, 3 to 12 minutes'}\nThese recent videos did far better than normal for their own channel:\n${keep.map(({ i, about }) => `${i}. "${P[i].title}"${about ? ` (${about})` : ''} | ${num(P[i].views)} views, ${P[i].times}x normal`).join('\n')}
${a.skip.length ? `\nALREADY MADE, do not repeat:\n${a.skip.map((s) => `- ${s}`).join('\n')}\n` : ''}
Write ${real ? 9 : 7} NEW video topics.
${real ? '- This niche is about REAL things. Every topic must be "true": a real, well documented case, person, place or event that has its own Wikipedia article. Never invent a case. For crime use only solved cases with a conviction, or famous unsolved ones. Give its Wikipedia article name in "about".\n' : ''}- Each topic starts from ONE proven video. Name its hook to yourself (a rule you must not break, a thing that should not be there, a person who is not who they seem, a fall from the top) and ${real ? 'find a different REAL case with the SAME hook.' : 'build a new case on the SAME hook: new people, new place, new object.'} Someone who liked that video must want this one too.
- "from": the number of that video first, then at most one more that uses the same hook. Never list a video that does not.
- "idea": two plain sentences. First: a named kind of person, a real place, and the exact strange or unfair thing that happens. Second: the turn that makes it worse or the question left open. Concrete things a camera could show. No "mysterious", "eerie", "dark secret", "nobody knows why", "goes viral".
- "truth": "true" for real events (only ones you are sure happened, with the real name, place and year in the idea), "story" for invented ones, "advice" for psychology, money, habits or how things work.
- "title": under 55 characters, plain words, says the strange thing itself. Every title must be built differently: at most one may be a question and at most one may start with the same word as another. Never copy a title from the list.
- "why": one plain sentence saying which hook it shares with the first video. Do not repeat that video's title. Promise no views.
- "about": for "true" topics, the exact Wikipedia article name of the real event or person. Otherwise leave it empty.
- It must work with narration over drawn, 3D or stock pictures. No real private people accused of anything, nothing sexual.
BAD idea: "A town reports a shadowy creature that only appears at dusk." (no person, nothing happens)
GOOD idea: "A toll booth worker on a mountain road is told to never count the people inside the grey van. On his last shift he counts them, and one of them is him."`, maxTokens: 7000, jsonSchema: SCHEMAS.nicheTopics }, { prefer: ['gemini_38', 'gemini_37', 'gemini_36', 'gemini_35', 'groq_120b', 'gemini_3f', 'gemini'], tries: 5 }); const allowed = new Set(keep.map((k) => k.i))
  const out: TopicIdea[] = []; for (const t of r.topics ?? []) {
    const idea = String(t.idea ?? '').replace(/\s+/g, ' ').trim().slice(0, 500), title = String(t.title ?? '').replace(/["*]/g, '').trim().slice(0, 90), proof = [...new Set((t.from ?? []).filter((i) => Number.isInteger(i) && allowed.has(i)))].slice(0, 2).map((i) => P[i])
    if (idea.length < 20 || !title || !proof.length || P.some((p) => p.title.toLowerCase().trim() === title.toLowerCase()) || a.skip.some((s) => same(s, title)) || out.some((o) => same(o.title, title))) continue
    const truth = (['true', 'story', 'advice'] as const).find((x) => x === t.truth) ?? 'story'; if (real && truth === 'story') continue; let found: TopicIdea['real']; if (truth === 'true' && d.check) { if (!t.about) continue; try { const w = await d.check(String(t.about).slice(0, 120)); if (!w || out.some((o) => o.real?.url === w.url)) continue; found = w } catch { /* Wikipedia is down: the research step still checks every fact */ } }
    out.push({ ...(found ? { real: found } : {}), idea, title, why: String(t.why ?? '').trim().slice(0, 240), truth, proof, score: Math.round((proof[0].score + (proof[1] ? 0.25 : 0)) * 100) / 100 })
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
