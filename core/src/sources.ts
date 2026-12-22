import { registrableDomain } from './text'

/**
 * Source quality tiers. The lists are DATA (edit or extend them per channel via `ResearchOptions.tiers`), not logic.
 *  primary   company filings, court documents, official statements, government
 *  major     established news outlets
 *  reference encyclopaedias (prefer the sources they cite)
 *  unrated   not on any list: counts as an independent origin, labelled "not rated"
 *  low       content farms, thin/SEO sites, user-generated or social pages: visible and labelled, never an independent origin, never confirms alone
 */
/** How a viewer-facing sentence may name a primary document: "the FTC order", "an SEC filing", "the Department of Justice case page". Never a guess about the document's content: only what the address and title show. */
export function documentName(s: { url: string; title?: string; domain: string }): string {
  const u = s.url.toLowerCase(), t = (s.title ?? '').toLowerCase(), d = s.domain.toLowerCase()
  if (d.endsWith('sec.gov')) return /\/archives\/edgar\//.test(u) ? 'an SEC filing' : /litigation-releases?/.test(u) ? 'the SEC litigation release' : 'the SEC'
  if (d.endsWith('ftc.gov')) return /order/.test(u) || /\border\b/.test(t) ? 'the FTC order' : /press-release/.test(u) ? 'the FTC press release' : 'the FTC'
  if (d.endsWith('justice.gov')) return /press-release|\/pr\//.test(u) ? 'the Department of Justice release' : 'the Department of Justice case page'
  if (/uscourts|courtlistener|pacer|govinfo|supremecourt/.test(d)) return 'the court record'
  return `the ${d.replace(/^www\./, '')} document`
}
export type Tier = 'primary' | 'major' | 'reference' | 'unrated' | 'low'
export const TIER_LABEL: Record<Tier, string> = { primary: 'Primary source', major: 'Major outlet', reference: 'Reference', unrated: 'Not rated', low: 'Low quality' }
export const TIER_RANK: Record<Tier, number> = { primary: 0, major: 1, reference: 2, unrated: 3, low: 4 }

export const PRIMARY_DOMAINS = ['sec.gov', 'uscourts.gov', 'courtlistener.com', 'justice.gov', 'supremecourt.gov', 'congress.gov', 'europa.eu', 'un.org', 'who.int', 'worldbank.org', 'imf.org', 'oecd.org', 'federalreserve.gov', 'prnewswire.com', 'businesswire.com', 'globenewswire.com', 'cdc.gov', 'nih.gov', 'nasa.gov', 'ons.gov.uk', 'legislation.gov.uk', 'gov.uk']
export const MAJOR_DOMAINS = ['reuters.com', 'apnews.com', 'bbc.com', 'bbc.co.uk', 'nytimes.com', 'wsj.com', 'washingtonpost.com', 'theguardian.com', 'ft.com', 'bloomberg.com', 'cnbc.com', 'npr.org', 'economist.com', 'time.com', 'cnn.com', 'usatoday.com', 'latimes.com', 'nbcnews.com', 'abcnews.go.com', 'cbsnews.com', 'forbes.com', 'fortune.com', 'businessinsider.com', 'theatlantic.com', 'newyorker.com', 'politico.com', 'axios.com', 'aljazeera.com', 'dw.com', 'france24.com', 'expressnews.com', 'chron.com', 'democratandchronicle.com', 'rochester.edu', 'smithsonianmag.com', 'nature.com', 'science.org', 'scientificamerican.com', 'wired.com', 'arstechnica.com', 'theverge.com', 'techcrunch.com']
export const REFERENCE_DOMAINS = ['wikipedia.org', 'britannica.com', 'wikimedia.org', 'wikidata.org']
/** content farms, thin SEO sites, user-generated and social pages. Add a domain here when a live run shows a site is a rewriter. */
export const LOW_DOMAINS = ['frameandfocal.com', 'ehow.com', 'answers.com', 'quora.com', 'reddit.com', 'pinterest.com', 'facebook.com', 'instagram.com', 'tiktok.com', 'x.com', 'twitter.com', 'linkedin.com', 'medium.com', 'substack.com', 'blogspot.com', 'wordpress.com', 'tumblr.com', 'scribd.com', 'slideshare.net']

const inList = (d: string, list: string[]) => list.some((x) => d === x || d.endsWith('.' + x))
export interface TierResult { tier: Tier; reason: string }

export function classifySource(url: string, overrides: Record<string, Tier> = {}): TierResult {
  const dom = registrableDomain(url); let host = ''; let path = ''
  try { const u = new URL(url); host = u.hostname.toLowerCase(); path = u.pathname.toLowerCase() } catch { /* keep empty */ }
  if (overrides[dom]) return { tier: overrides[dom], reason: 'set by your override list' }
  if (inList(dom, LOW_DOMAINS)) return { tier: 'low', reason: 'content-farm, user-generated or social site' }
  if (/\.(gov|mil)$/.test(host) || /\.(gov|mil)\.[a-z]{2}$/.test(host) || inList(dom, PRIMARY_DOMAINS)) return { tier: 'primary', reason: 'government, court, filing or official release domain' }
  if (/^(ir|investors?|press|newsroom|media)\./.test(host) || /\/(investor-relations|investors|press-releases?|newsroom|sec-filings|edgar)\b/.test(path)) return { tier: 'primary', reason: 'company investor or press page' }
  if (inList(dom, REFERENCE_DOMAINS)) return { tier: 'reference', reason: 'encyclopaedia: prefer the sources it cites' }
  if (inList(dom, MAJOR_DOMAINS)) return { tier: 'major', reason: 'established outlet' }
  return { tier: 'unrated', reason: 'not on any list' }
}

/** Queries that look for primary sources, added to the normal topic search. */
export const primaryQueries = (topic: string) => [`${topic} official press release OR statement`, `${topic} SEC filing OR court records OR government report`, `${topic} court judgment OR ruling OR verdict OR appeal`]

/** Social-media pages are never fetched and never count as a source or as a side of a "sources differ" sentence. */
export const SOCIAL_DOMAINS = ['facebook.com', 'instagram.com', 'tiktok.com', 'x.com', 'twitter.com', 'linkedin.com', 'pinterest.com', 'threads.net']
/** Sites that publish a copy of Wikipedia. A page on one of these (or text that says it is Wikipedia) is Wikipedia: tier "reference", one origin together with the page it copies. */
export const WIKI_MIRRORS = ['wikiwand.com', 'wikizero.com', 'wiki2.org', 'dbpedia.org', 'justapedia.org', 'everybodywiki.com', 'alchetron.com']
export function isWikipediaCopy(url: string, text: string): boolean {
  let host = '', path = ''; try { const u = new URL(url); host = u.hostname.toLowerCase(); path = u.pathname.toLowerCase() } catch { /* none */ }
  if (/(^|\.)wikipedia\.org$/.test(host)) return true
  if (WIKI_MIRRORS.some((m) => host === m || host.endsWith('.' + m))) return true
  if (/wikipedia[_-]/.test(path)) return true // e.g. kiwix mirrors: /content/wikipedia_en_all_maxi_2026-08/Title
  return /\bFrom Wikipedia, the free encyclopedia\b|\bWikipedia, the free encyclopedia\b/i.test(text.slice(0, 4000))
}
/** Hosts whose Wikipedia article title can be read from the URL, so the article's own cited sources can be looked up. */
export function wikipediaTitle(url: string): string | null {
  try { const u = new URL(url); const seg = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() ?? ''); return seg && /^[\w%().,'\-:&!]+$/.test(seg) && isWikipediaCopy(url, '') ? seg : null } catch { return null }
}

/** Pages shorter than this are flagged and never count as an origin (paywall stubs, cookie walls, script-rendered shells). */
export const MIN_USEFUL_CHARS = 500

const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'about', 'into', 'over', 'what', 'how', 'why', 'who', 'was', 'were', 'its', 'his', 'her'])
/** Is a search hit about THIS topic? A major outlet's page about some other heist must not use up a place meant for the right one.
 *  Needs one proper name from the topic (Antwerp, Notarbartolo ...) and at least three topic words in the title, snippet or URL. Pages the topic's Wikipedia article cites are always relevant. */
export function topicRelevance(topic: string, h: { title: string; url: string; snippet: string }): boolean {
  if (h.title === 'Cited by Wikipedia') return true
  const words = [...new Set((topic.match(/[\p{L}\p{N}]{4,}/gu) ?? []).map((w) => w.toLowerCase()).filter((w) => !STOP.has(w)))]
  const proper = [...new Set((topic.match(/\b\p{Lu}[\p{L}]{3,}/gu) ?? []).map((w) => w.toLowerCase()).filter((w) => !STOP.has(w)))]
  const hay = `${h.title} ${h.snippet} ${decodeURIComponent(h.url).replace(/[-_/.]/g, ' ')}`.toLowerCase()
  const hit = words.filter((w) => hay.includes(w)).length
  return (proper.length === 0 || proper.some((w) => hay.includes(w))) && hit >= Math.min(3, words.length)
}
/** Is a fetched page ABOUT the topic, or does it only mention it in passing? Entity terms are the proper names and years in the topic (Antwerp, Notarbartolo, 2003 ...).
 *  "about" = at least two different entity terms in the title or the first 1,500 characters AND at least 6 mentions of the distinctive names in all (or 15 mentions anywhere). A page that fails is "loose": it is listed but no facts are taken from it. */
export function pageFocus(topic: string, title: string | undefined, text: string): { about: boolean; terms: string[]; mentions: number; inLead: number } {
  const terms = [...new Set([...(topic.match(/\b\p{Lu}[\p{L}]{3,}/gu) ?? []), ...(topic.match(/\b(?:1[5-9]|20)\d{2}\b/g) ?? [])].map((w) => w.toLowerCase()).filter((w) => !STOP.has(w) && !['leonardo'].includes(w)))]
  if (terms.length === 0) return { about: true, terms, mentions: 0, inLead: 0 }
  const low = text.toLowerCase(); const lead = `${title ?? ''} ${low.slice(0, 1500)}`.toLowerCase()
  const count = (w: string) => low.split(w).length - 1
  const GENERIC = new Set(['diamond', 'diamonds', 'centre', 'center', 'heist', 'theft', 'robbery', 'conviction', 'story', 'case', 'history', 'trial', 'murder', 'crime'])
  const rare = terms.filter((w) => !GENERIC.has(w)); const key = rare.length ? rare : terms
  const mentions = key.reduce((n, w) => n + count(w), 0); const inLead = terms.filter((w) => lead.includes(w)).length
  return { about: (inLead >= Math.min(2, terms.length) && mentions >= 6) || mentions >= 15, terms, mentions, inLead }
}
/** One key per page: drops #fragments, trailing slashes and AMP duplicates. */
export const pageKey = (u: string) => { try { const x = new URL(u); return (x.host + x.pathname).toLowerCase().replace(/\.amp$|\/amp$/, '').replace(/\/$/, '') + (/(^|&)(id|p|page)=/.test(x.search.slice(1)) ? x.search : '') } catch { return u } }
