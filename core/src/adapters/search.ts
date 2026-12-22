/* Request/response shapes re-read from the official API references on 2026-12-22:
 *  Tavily   https://docs.tavily.com/documentation/api-reference/endpoint/search  (+ /extract)  POST /search, Bearer; max_results 0-20; 429 has Retry-After; 432 plan limit, 433 pay-go limit
 *  Exa      https://docs.exa.ai/reference/search  (+ /get-contents)  POST /search, x-api-key; numResults 1-100; error envelope {requestId,error,tag}; 402 = out of credits
 *  Firecrawl https://docs.firecrawl.dev/api-reference/endpoint/search  POST /v2/search; results at data.web; 429 body {"error": "..."}  (search 402/429 bodies not shown on page)
 *  Diffbot  https://www.diffbot.com/docs/web-search/  (read 2026-12-21)
 * Still mock-tested only; first live call happens when keys exist (Phase 3 smoke test). */
import { httpAdapter } from '../http'
import { type Adapter, type SearchHit, type SearchIn, ProviderError } from '../types'
const cut = (s: unknown, n = 600) => String(s ?? '').replace(/\s+/g, ' ').slice(0, n)

export const tavily = httpAdapter<SearchIn, SearchHit[]>({
  id: 'tavily', label: 'Tavily', capability: 'search', envKeys: ['TAVILY_API_KEY'],
  limitHint: { limit: 1000, period: 'month', note: '1,000 credits/month; basic search = 1 credit' },
  build: (i, env) => ({ url: 'https://api.tavily.com/search', init: { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${env.TAVILY_API_KEY}` }, body: JSON.stringify({ query: i.query, max_results: Math.min(i.max ?? 8, 20), search_depth: 'basic', include_published_date: true, ...(i.includeDomains?.length ? { include_domains: i.includeDomains.slice(0, 300) } : {}), ...(i.excludeDomains?.length ? { exclude_domains: i.excludeDomains.slice(0, 150) } : {}), ...(i.topic ? { topic: i.topic } : {}) }) } }),
  parse: (j) => (j.results ?? []).map((r: any) => ({ title: cut(r.title, 200), url: r.url, snippet: cut(r.content), publishedAt: r.published_date })),
})
export const exa = httpAdapter<SearchIn, SearchHit[]>({
  id: 'exa', label: 'Exa', capability: 'search', envKeys: ['EXA_API_KEY'],
  limitHint: { limit: 2500, period: 'month', note: '$10 credit/month, about 2,500 Lite searches' },
  build: (i, env) => ({ url: 'https://api.exa.ai/search', init: { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': env.EXA_API_KEY! }, body: JSON.stringify({ query: i.query, numResults: Math.min(i.max ?? 8, 100), contents: { text: { maxCharacters: 800 } } }) } }),
  parse: (j) => (j.results ?? []).map((r: any) => ({ title: cut(r.title, 200), url: r.url, snippet: cut(r.text), publishedAt: r.publishedDate })),
})
export const firecrawl = httpAdapter<SearchIn, SearchHit[]>({
  id: 'firecrawl', label: 'Firecrawl', capability: 'search', envKeys: ['FIRECRAWL_API_KEY'],
  limitHint: { limit: 500, period: 'month', note: '1,000 credits/month; search = 2 credits per 10 results' },
  build: (i, env) => ({ url: 'https://api.firecrawl.dev/v2/search', init: { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${env.FIRECRAWL_API_KEY}` }, body: JSON.stringify({ query: i.query, limit: i.max ?? 8 }) } }),
  parse: (j) => (j.data?.web ?? []).map((r: any) => ({ title: cut(r.title, 200), url: r.url, snippet: cut(r.description ?? r.markdown) })),
})
// Endpoint, param `text` and fields pageUrl/content read from https://www.diffbot.com/docs/web-search/ on 2026-12-21
export const diffbot = httpAdapter<SearchIn, SearchHit[]>({
  id: 'diffbot', label: 'Diffbot', capability: 'search', envKeys: ['DIFFBOT_TOKEN'],
  limitHint: { limit: 9500, period: 'month', note: '10,000 credits/month (pricing table sums to 9,500), 60 requests/min, 1 credit per query' },
  build: (i, env) => ({ url: `https://llm.diffbot.com/api/v1/web_search?text=${encodeURIComponent(i.query)}&size=${Math.min(i.max ?? 8, 10)}`, init: { headers: { authorization: `Bearer ${env.DIFFBOT_TOKEN}` } } }),
  parse: (j) => (j.search_results ?? []).map((r: any) => ({ title: cut(r.title, 200), url: r.pageUrl, snippet: cut(r.content), publishedAt: r.date })),
})
export const searxng = httpAdapter<SearchIn, SearchHit[]>({
  id: 'searxng', label: 'SearXNG', capability: 'search', envKeys: ['SEARXNG_URL'],
  build: (i, env) => ({ url: `${env.SEARXNG_URL!.replace(/\/$/, '')}/search?format=json&q=${encodeURIComponent(i.query)}` }),
  parse: (j, i) => (j.results ?? []).slice(0, i.max ?? 8).map((r: any) => ({ title: cut(r.title, 200), url: r.url, snippet: cut(r.content) })),
})
/** Primary sources: Wikipedia API. No key. Etiquette still to be verified (docs/LIMITS.md). */
export const wikipedia = httpAdapter<SearchIn, SearchHit[]>({
  id: 'wikipedia', label: 'Wikipedia (direct)', capability: 'search', envKeys: [],
  build: (i) => ({ url: `https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=${i.max ?? 8}&srsearch=${encodeURIComponent(i.query)}`, init: { headers: { 'api-user-agent': 'Reelwright/0.1 (research tool)' } } }),
  parse: (j) => (j.query?.search ?? []).map((r: any) => ({ title: r.title, url: `https://en.wikipedia.org/?curid=${r.pageid}`, snippet: cut(String(r.snippet).replace(/<[^>]+>/g, '')) })),
})
/** Fetch user-supplied / primary-source URLs directly. Needs input.urls; with none it is 'unavailable', never a silent empty. */
export const directFetch: Adapter<SearchIn, SearchHit[]> = {
  id: 'direct', label: 'Direct fetch', capability: 'search', envKeys: [], localNoQuota: true,
  async call(i, ctx, signal) {
    const urls = (i.urls ?? []).filter((u) => /^https?:\/\//.test(u)).slice(0, 5)
    if (!urls.length) throw new ProviderError('unavailable', 'Direct fetch needs URLs (none supplied for this project)')
    const out: SearchHit[] = []
    for (const u of urls) {
      try { const r = await ctx.fetch(u, { signal }); if (r.ok) out.push({ title: u, url: u, snippet: cut((await r.text()).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/g, ' '), 1200) }) } catch { /* skip */ }
    }
    return { output: out }
  },
}
export const SEARCH_CHAIN: Adapter[] = [tavily, exa, firecrawl, diffbot, searxng, wikipedia, directFetch]
