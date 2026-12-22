import { registrableDomain } from './text'

/**
 * Source quality tiers. The lists are DATA (edit or extend them per channel via `ResearchOptions.tiers`), not logic.
 *  primary   company filings, court documents, official statements, government
 *  major     established news outlets
 *  reference encyclopaedias (prefer the sources they cite)
 *  unrated   not on any list: counts as an independent origin, labelled "not rated"
 *  low       content farms, thin/SEO sites, user-generated or social pages: visible and labelled, never an independent origin, never confirms alone
 */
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
export const primaryQueries = (topic: string) => [`${topic} official press release OR statement`, `${topic} SEC filing OR court records OR government report`]

/** Pages shorter than this are flagged and never count as an origin (paywall stubs, cookie walls, script-rendered shells). */
export const MIN_USEFUL_CHARS = 500
