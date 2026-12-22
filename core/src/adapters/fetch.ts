/* Page fetching, so quotes come from the real page text (never from a search snippet).
 *  Direct HTTP: free, no quota, tried first. Falls through to extractors when the page is blocked, JS-only or paywalled (very short text).
 *  Tavily Extract  https://docs.tavily.com/documentation/api-reference/endpoint/extract  POST /extract {urls}, results[].raw_content, failed_results[] (HTTP 200 may carry an empty results array)
 *  Exa Contents    https://docs.exa.ai/reference/get-contents  POST /contents {urls, text}, results[].text, statuses[].status
 *  Firecrawl Scrape https://docs.firecrawl.dev/api-reference/endpoint/scrape  POST /v2/scrape {url, formats}, data.markdown
 * Read 2026-12-22; mock-tested only until keys exist. */
import { errorFromResponse, httpAdapter } from '../http'
import { type Adapter, type FetchIn, type FetchOut, ProviderError } from '../types'

const MIN_TEXT = 200
export const htmlToText = (html: string) => html
  .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>|<!--[\s\S]*?-->/gi, ' ')
  .replace(/<\/(p|div|li|h\d|br|tr)>/gi, '\n').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/[ \t\f\v]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim()
const title = (html: string) => html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim()

export const fetchDirect: Adapter<FetchIn, FetchOut> = {
  id: 'fetch_direct', label: 'Direct fetch', capability: 'fetch', envKeys: [], localNoQuota: true, timeoutMs: 25_000,
  async call(i, ctx, signal) {
    let res: Response
    try { res = await ctx.fetch(i.url, { signal, headers: { 'user-agent': 'Reelwright/0.1 (research tool)', accept: 'text/html,application/xhtml+xml,text/plain' } }) }
    catch (e) { if ((e as { name?: string })?.name === 'AbortError') throw new ProviderError('timeout', 'Direct fetch aborted'); throw new ProviderError('network', `Direct fetch: ${(e as Error).message}`) }
    // A site refusing US (403, bot walls) says nothing about OUR credentials: fail this URL and move on, never cool the whole provider.
    if ([401, 403, 404, 410, 451].includes(res.status)) throw new ProviderError('empty', `Direct fetch HTTP ${res.status}: the site refused or has no such page`)
    if (!res.ok) throw await errorFromResponse(res, 'Direct fetch', ctx.now())
    if (/pdf/i.test(res.headers.get('content-type') ?? '') || /\.pdf(\?|$)/i.test(i.url)) { // PDF: extract the text layer (no OCR); a scan with no text layer fails as "empty"
      try { const { extractText, getDocumentProxy } = await import('unpdf'); const pdf = await getDocumentProxy(new Uint8Array(await res.arrayBuffer())); const { text: pages } = await extractText(pdf, { mergePages: false }); const text = (pages as string[]).join('\n\n').replace(/[ \t]+/g, ' ').trim()
        if (text.length < MIN_TEXT) throw new ProviderError('empty', `PDF has no readable text layer (${text.length} chars)`)
        return { output: { url: i.url, title: undefined, text } } } catch (e) { if (e instanceof ProviderError) throw e; throw new ProviderError('empty', `PDF could not be read: ${(e as Error).message.slice(0, 80)}`) }
    }
    const raw = await res.text(); const text = /html/i.test(res.headers.get('content-type') ?? 'html') || raw.trimStart().startsWith('<') ? htmlToText(raw) : raw
    if (text.length < MIN_TEXT) throw new ProviderError('empty', `Page text too short (${text.length} chars): blocked, paywalled or script-rendered`)
    return { output: { url: i.url, title: title(raw), text } }
  },
}
const need = (text: unknown, what: string) => { const t = String(text ?? ''); if (t.length < MIN_TEXT) throw new ProviderError('empty', `${what} returned too little text (${t.length} chars)`); return t }
export const fetchTavily = httpAdapter<FetchIn, FetchOut>({
  id: 'fetch_tavily', label: 'Tavily Extract', capability: 'fetch', envKeys: ['TAVILY_API_KEY'], limitHint: { limit: 1000, period: 'month', note: 'shares the 1,000 credits/month with search' },
  build: (i, env) => ({ url: 'https://api.tavily.com/extract', init: { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${env.TAVILY_API_KEY}` }, body: JSON.stringify({ urls: [i.url], extract_depth: 'basic', format: 'text' }) } }),
  parse: (j, i) => ({ url: i.url, text: need(j.results?.[0]?.raw_content, 'Tavily Extract') }),
})
export const fetchExa = httpAdapter<FetchIn, FetchOut>({
  id: 'fetch_exa', label: 'Exa Contents', capability: 'fetch', envKeys: ['EXA_API_KEY'], limitHint: { limit: 2500, period: 'month' },
  build: (i, env) => ({ url: 'https://api.exa.ai/contents', init: { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': env.EXA_API_KEY! }, body: JSON.stringify({ urls: [i.url], text: true }) } }),
  parse: (j, i) => ({ url: i.url, title: j.results?.[0]?.title, text: need(j.results?.[0]?.text, 'Exa Contents') }),
})
export const fetchFirecrawl = httpAdapter<FetchIn, FetchOut>({
  id: 'fetch_firecrawl', label: 'Firecrawl Scrape', capability: 'fetch', envKeys: ['FIRECRAWL_API_KEY'], limitHint: { limit: 1000, period: 'month' },
  build: (i, env) => ({ url: 'https://api.firecrawl.dev/v2/scrape', init: { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${env.FIRECRAWL_API_KEY}` }, body: JSON.stringify({ url: i.url, formats: ['markdown'] }) } }),
  parse: (j, i) => ({ url: i.url, title: j.data?.metadata?.title, text: need(j.data?.markdown, 'Firecrawl Scrape') }),
})
export const FETCH_CHAIN: Adapter[] = [fetchDirect, fetchTavily, fetchExa, fetchFirecrawl]
