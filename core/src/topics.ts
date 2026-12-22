/**
 * "Find topics": propose candidate topics for a channel, then check how well each can be SOURCED.
 * This ranks sourcing strength, NOT how a video will perform. Nothing here predicts views, demand or income.
 *
 * Cost per batch (stated before it runs, see estimateTopics): 1 model call (2 if the reply needs a repair) and 2 searches per candidate
 * (one general, one restricted to official domains). The search check reads search RESULTS only (titles, links, snippets); pages are not opened,
 * so the counts are "found in search", not "read and verified". The real research run does the reading.
 * vidIQ is never called here (demand check OFF by default; any use needs a quoted cost and the owner's yes first).
 */
import type { Router } from './router'
import type { SearchHit } from './types'
import type { Ask } from './research'
import { classifySource, topicRelevance, PRIMARY_DOMAINS, SOCIAL_DOMAINS, TIER_RANK, type Tier } from './sources'
import { registrableDomain } from './text'

export interface TopicRequest { niche: { name: string; audience: string; tone: string; visualLanguage?: string }; channel: { name: string; about?: string }; /** topics the channel already covered (editable list) */ covered: string[]
  count?: number; /** titles already shown in an earlier batch ("give me 5 more") */ exclude?: string[]; /** hard cap on search calls for this batch */ maxSearches?: number; jobId?: string }
export interface FoundLink { host: string; title: string; tier: string }
export interface Strength { found: FoundLink[]; /** trusted separate sites: official, major outlet or reference (counted); other sites are only listed */ other: number; primary: number; origins: number; major: number; reference: number; hits: number; verdict: 'strong' | 'workable' | 'thin'; basis: string; primaryExamples: string[] }
export interface TopicCandidate { /** the raw search hits (kept for offline re-scoring; not shown in the app) */ hits?: SearchHit[]; id: string; title: string; story: string; whyFits: string; strength: Strength; rank: number }
export interface TopicRun { candidates: TopicCandidate[]; dropped: { title: string; reason: string }[]; searchesUsed: number; searchCap: number; modelCalls: number; basis: string; vidiq: 'off' }
export interface Estimate { candidatesChecked: number; searches: number; tavilyCredits: number; modelCalls: number }
export interface Usage { tavilyUsedThisMonth?: number; modelCallsToday?: number }
export const LIMITS = { tavilyPerMonth: 1000, modelCallsPerDayPerProvider: 100 } as const // docs/LIMITS.md

export const SEARCHES_PER_CANDIDATE = 2
export function estimateTopics(count = 5, maxSearches = 12): Estimate {
  const checked = Math.max(1, Math.min(count + 1, Math.floor(maxSearches / SEARCHES_PER_CANDIDATE)))
  return { candidatesChecked: checked, searches: checked * SEARCHES_PER_CANDIDATE, tavilyCredits: checked * SEARCHES_PER_CANDIDATE, modelCalls: 1 }
}
/** Warn BEFORE running when the batch would take a noticeable share of a free limit. */
export function budgetWarnings(e: Estimate, u: Usage = {}): string[] {
  const out: string[] = []
  const t = (u.tavilyUsedThisMonth ?? 0) + e.tavilyCredits; if (u.tavilyUsedThisMonth != null && t > LIMITS.tavilyPerMonth * 0.8) out.push(`Search: this batch would bring this month's use to about ${t} of ${LIMITS.tavilyPerMonth}.`)
  const m = (u.modelCallsToday ?? 0) + e.modelCalls; if (u.modelCallsToday != null && m > LIMITS.modelCallsPerDayPerProvider * 0.8) out.push(`Model: this batch would bring today's calls to about ${m} of ${LIMITS.modelCallsPerDayPerProvider}.`)
  if (u.tavilyUsedThisMonth == null) out.push('Search use so far this month is not known to the app, so the limit check could not run. One batch is small (see the cost above).')
  return out
}

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim()
const words = (s: string) => new Set(norm(s).split(' ').filter((w) => w.length >= 4))
/** A candidate is "covered" when its words overlap a covered title strongly, or it contains the covered name. */
export function isCovered(title: string, covered: string[]): string | undefined {
  const a = words(title)
  return covered.find((c) => { const nc = norm(c); if (!nc) return false; if (norm(title).includes(nc) || nc.includes(norm(title))) return true; const b = words(c); const inter = [...a].filter((w) => b.has(w)).length; return b.size > 0 && inter / Math.min(a.size, b.size) >= 0.6 })
}

/** Count what a set of search hits says about a topic. Pure. */
export function strengthOf(title: string, hits: SearchHit[]): Strength {
  const rel = hits.filter((h) => topicRelevance(title, h)); const seen = new Set<string>(); const uniq = rel.filter((h) => { const k = h.url.replace(/[#?].*$/, '').replace(/\/$/, ''); if (seen.has(k)) return false; seen.add(k); return true })
  // press-release wires carry what a company chose to announce (often about something else): they count as neither an official document nor a separate site
  const tiered = uniq.map((h) => ({ h, tier: classifySource(h.url).tier as Tier, dom: registrableDomain(h.url) })).filter((x) => x.tier !== 'low' && !WIRES.test(x.dom) && !NOT_SITES.test(x.dom))
  const social = new Set(SOCIAL_DOMAINS.map((d) => registrableDomain(`https://${d}`))); const clean = tiered.filter((x) => !social.has(x.dom)).sort((a, b) => TIER_RANK[a.tier] - TIER_RANK[b.tier])
  const primary = clean.filter((x) => x.tier === 'primary'); const trusted = clean.filter((x) => x.tier === 'primary' || x.tier === 'major' || x.tier === 'reference'); const origins = new Set(trusted.map((x) => x.dom)); const other = new Set(clean.filter((x) => !trusted.includes(x)).map((x) => x.dom)).size
  const major = new Set(tiered.filter((x) => x.tier === 'major').map((x) => x.dom)).size; const reference = new Set(tiered.filter((x) => x.tier === 'reference').map((x) => x.dom)).size
  const p = primary.length, o = origins.size
  const verdict: Strength['verdict'] = p >= 2 && o >= 4 ? 'strong' : (p >= 1 && o >= 2) || o >= 4 ? 'workable' : 'thin'
  return { other, found: clean.slice(0, 8).map((x) => ({ host: x.dom, title: x.h.title.slice(0, 90), tier: x.tier })), primary: p, origins: o, major, reference, hits: uniq.length, verdict, primaryExamples: primary.slice(0, 3).map((x) => x.dom + new URL(x.h.url).pathname.slice(0, 40)),
    basis: `${p} official document${p === 1 ? '' : 's'} and ${o} trusted separate site${o === 1 ? '' : 's'} (official, major outlet or reference), plus ${other} other site${other === 1 ? '' : 's'} not rated, found in search results about this topic (pages not opened).` }
}
const NOT_SITES = /^(youtube|youtu|vimeo|dailymotion|tiktok|facebook|instagram|twitter|x|reddit|pinterest|quora|linkedin)\./i // video and social pages: listed by search, never a counted site
const WIRES = /^(prnewswire|businesswire|globenewswire|accesswire|einpresswire|newswire)\./i
export const scoreOf = (s: Strength) => s.primary * 3 + Math.min(s.origins, 8) + (s.verdict === 'thin' ? -10 : 0)

export function topicPrompt(r: TopicRequest, n: number): string {
  return `You suggest video topics for the YouTube channel "${r.channel.name}"${r.channel.about ? ` (${r.channel.about})` : ''}.\nNiche: ${r.niche.name}. Audience: ${r.niche.audience}. Tone: ${r.niche.tone}.\n` +
    `Already covered, do NOT suggest these or close variants: ${[...r.covered, ...(r.exclude ?? [])].join('; ') || 'nothing yet'}.\n` +
    `Suggest ${n} DIFFERENT real, well-documented events or stories that fit the niche exactly (${r.niche.name}: the subject itself must be a ${r.niche.name.toLowerCase()} case, not a neighbouring topic). Each must be a real event you are confident happened; name the main company, case or place and the year or period in the title. Do not invent events. Do not predict views or popularity.\n` +
    `For each give: title (short, names the subject), story (one line: what happened), whyFits (one line: why it fits this niche and channel). Reply as JSON: {"topics":[{"title","story","whyFits"}]}.`
}

export async function findTopics(router: Router, ask: Ask, r: TopicRequest): Promise<TopicRun> {
  const count = r.count ?? 5; const cap = r.maxSearches ?? 12; const est = estimateTopics(count, cap)
  const got = await ask<{ topics: { title: string; story: string; whyFits: string }[] }>(`topics:${r.channel.name}:${[...r.covered, ...(r.exclude ?? [])].join('|').slice(0, 80)}`, 'topicIdeas', { prompt: topicPrompt(r, est.candidatesChecked), maxTokens: 1500 })
  const dropped: TopicRun['dropped'] = []; const fresh: typeof got.topics = []
  for (const t of got.topics) { const c = isCovered(t.title, [...r.covered, ...(r.exclude ?? [])]); if (c) { dropped.push({ title: t.title, reason: `already covered (matches "${c}")` }); continue } if (fresh.some((f) => isCovered(t.title, [f.title]))) { dropped.push({ title: t.title, reason: 'duplicate of another suggestion' }); continue } fresh.push(t) }
  let used = 0; const checked: TopicCandidate[] = []
  for (const t of fresh.slice(0, est.candidatesChecked)) {
    if (used + SEARCHES_PER_CANDIDATE > cap) { dropped.push({ title: t.title, reason: 'not checked: search cap reached' }); continue }
    const hits: SearchHit[] = []
    for (const q of [{ query: t.title, excludeDomains: SOCIAL_DOMAINS }, { query: t.title, includeDomains: PRIMARY_DOMAINS.slice(0, 300) }]) {
      used++; try { hits.push(...(await router.run<unknown, SearchHit[]>('search', { ...q, max: 10 }, { jobId: r.jobId })).output) } catch { /* a failed search counts as used and adds no hits */ }
    }
    checked.push({ hits, id: '', title: t.title, story: t.story, whyFits: t.whyFits, strength: strengthOf(t.title, hits), rank: 0 })
  }
  checked.sort((a, b) => scoreOf(b.strength) - scoreOf(a.strength))
  const candidates = checked.slice(0, count).map((c, i) => ({ ...c, id: `T${i + 1}`, rank: i + 1 }))
  for (const c of checked.slice(count)) dropped.push({ title: c.title, reason: 'checked, ranked below the top ' + count })
  return { candidates, dropped, searchesUsed: used, searchCap: cap, modelCalls: 1, vidiq: 'off', basis: 'Ranked by how well the topic can be SOURCED (official documents and separate sites found in search results). It does not predict how a video will perform.' }
}
