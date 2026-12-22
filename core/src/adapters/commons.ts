/* Wikimedia Commons, read 2026-12-22 from mediawiki.org API:Search, API:Imageinfo, API:Etiquette, Extension:CommonsMetadata, Help:CirrusSearch,
 * Wikimedia APIs/Rate limits, Wikimedia Foundation User-Agent Policy.
 *  - GET https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=<q> filetype:bitmap|video&gsrlimit<=500
 *    &prop=imageinfo&iiprop=url|size|mime|mediatype|extmetadata&iiurlwidth<=3840&iiextmetadatafilter=<keys>&format=json
 *  - extmetadata keys (CommonsMetadata): LicenseShortName, LicenseUrl, UsageTerms, Artist (HTML), Credit, Attribution, AttributionRequired, Copyrighted, Restrictions (keywords: trademarked, personality, ...), Categories ("|"-separated), ObjectName.
 *  - No key. A meaningful User-Agent with contact info is REQUIRED (generic agents get 403). Limits: 10/min unidentified, 200/min with a compliant User-Agent; at most 3 concurrent requests.
 *  - Accepted licences only: CC BY, CC BY-SA, CC0, public domain. NC/ND are rejected. Per-file licence and author are captured as a label (not a block).
 *  - UNVERIFIED: the mediatype value list (we compare case-insensitively with "VIDEO"), whether origin=* is needed (server calls do not need it). */
import { ProviderError, type Adapter, type Asset, type StockIn } from '../types'
import { httpAdapter } from '../http'
import { PERSON_CATEGORY } from '../people'

const UA = 'Reelwright/0.1 (https://github.com/Musty325199/reelwright; video studio tool)'
const KEYS = 'LicenseShortName|LicenseUrl|UsageTerms|Artist|Credit|Attribution|AttributionRequired|Copyrighted|Restrictions|Categories|ObjectName'

/** Returns a normalised licence name when the file's licence is one of the accepted ones, else null. */
export function acceptLicense(short: string | undefined): string | null {
  const s = (short ?? '').trim(); if (!s) return null
  let m = /^CC[ -]BY[ -]SA[ -](\d\.\d)/i.exec(s); if (m) return `CC BY-SA ${m[1]}`
  m = /^CC[ -]BY[ -](\d\.\d)/i.exec(s); if (m) return `CC BY ${m[1]}`
  if (/^CC0/i.test(s) || /^CC[ -]Zero/i.test(s)) return 'CC0 1.0'
  if (/^(public domain|pd\b|pd-)/i.test(s)) return 'Public domain'
  return null
}
const text = (html: string | undefined) => (html ?? '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim()

export function parseCommons(j: any, kind: 'image' | 'video', max: number): Asset[] {
  const pages: any[] = Object.values(j?.query?.pages ?? {}).sort((a: any, b: any) => (a.index ?? 0) - (b.index ?? 0))
  const out: Asset[] = []
  for (const p of pages) {
    const ii = p.imageinfo?.[0]; if (!ii) continue
    const mt = String(ii.mediatype ?? '').toUpperCase()
    if (kind === 'video' ? mt !== 'VIDEO' : mt !== 'BITMAP') continue
    const md = ii.extmetadata ?? {}; const v = (k: string) => md[k]?.value as string | undefined
    const licence = acceptLicense(v('LicenseShortName')); if (!licence) continue
    if (/personality/i.test(v('Restrictions') ?? '')) continue // personality rights flagged on the file
    if (PERSON_CATEGORY.test(v('Categories') ?? '')) continue // best-effort: skip files categorised as people
    const author = text(v('Attribution')) || text(v('Artist')) || 'unknown author'
    const title = (p.title as string).replace(/^File:/, '')
    out.push({
      id: `commons:${p.pageid}`, kind, title: title.replace(/\.[a-z0-9]+$/i, '').replace(/[_]+/g, ' '), tags: (text(v('Categories')) ?? '').split('|').map((x) => x.trim()).filter(Boolean).concat(text(v('ImageDescription')) ? [text(v('ImageDescription')) as string] : []), url: kind === 'image' ? (ii.thumburl ?? ii.url) : ii.url, pageUrl: ii.descriptionurl, thumb: ii.thumburl, creator: author, license: licence, licenseUrl: v('LicenseUrl'),
      attribution: `${title.replace(/\.[a-z0-9]+$/i, '')} by ${author}, ${licence}, via Wikimedia Commons`, width: ii.thumbwidth ?? ii.width, height: ii.thumbheight ?? ii.height,
      label: `Wikimedia Commons · ${licence}${/SA/.test(licence) ? ' (share-alike)' : ''} · ${author.slice(0, 60)}`,
    })
    if (out.length >= max) break
  }
  return out
}
const build = (kind: 'image' | 'video') => (i: StockIn) => {
  const q = new URLSearchParams({ action: 'query', format: 'json', generator: 'search', gsrnamespace: '6', gsrsearch: `${i.query} filetype:${kind === 'image' ? 'bitmap' : 'video'}`, gsrlimit: String(Math.min(Math.max((i.max ?? 8) * 4, 12), 50)),
    prop: 'imageinfo', iiprop: 'url|size|mime|mediatype|extmetadata', iiextmetadatafilter: KEYS, ...(kind === 'image' ? { iiurlwidth: '3000' } : {}) })
  return { url: `https://commons.wikimedia.org/w/api.php?${q}`, init: { headers: { 'user-agent': UA, 'api-user-agent': UA } } }
}
const mk = (kind: 'image' | 'video'): Adapter<StockIn, Asset[]> => httpAdapter<StockIn, Asset[]>({
  id: `commons_${kind}`, label: `Wikimedia Commons (${kind})`, capability: kind === 'image' ? 'stock_image' : 'stock_video', envKeys: [],
  limitHint: { limit: 200, period: 'minute', note: 'with a compliant User-Agent; 10/min without; max 3 concurrent' }, cacheTtlMs: 24 * 3600_000,
  build: (i) => build(kind)(i), parse: (j, i) => { if (j?.error) throw new ProviderError('server', `Commons API error: ${j.error.code}`); return parseCommons(j, kind, i.max ?? 8) },
})
export const commonsImage = mk('image'), commonsVideo = mk('video')
