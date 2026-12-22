import { anchorPositions } from './values'

/** Normalisation used for every "literally appears" check: case-insensitive, whitespace collapsed, typographic quotes/dashes flattened. No fuzzy matching. */
export const norm = (s: string) => s
  .replace(/[\u2018\u2019\u201B]/g, "'").replace(/[\u201C\u201D\u201E]/g, '"').replace(/[\u2013\u2014\u2212]/g, '-')
  .replace(/[\u2010\u2011\u2012]/g, '-')
  .replace(/\s*\[\s*(?:\d{1,3}|[a-z])\s*\]/gi, '') // footnote markers such as "[ 6 ]" or "[a]" in copied encyclopedia text
  .replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase()
/** Page text from HTML often has a space before punctuation ("filing ."); that is an artefact of conversion, not a different wording. */
const tight = (s: string) => norm(s).replace(/\s+([.,;:!?)\]”"'])/g, '$1').replace(/([(\[“"'])\s+/g, '$1').replace(/[\u00AD\u200B-\u200D\uFEFF]/g, '')
/**
 * A quote is literal when its words appear contiguously and in order in the page. Allowed differences, and only these: case, quote/dash style, footnote markers, runs of whitespace,
 * a stray space before punctuation, and the quote's own final . , ; : (a model closes a clause that the page continues). Rearranged, dropped or added words never match.
 */
export const includesLiteral = (haystack: string, needle: string) => {
  const n = norm(needle); if (!n.length) return false; const h = norm(haystack); if (h.includes(n)) return true
  const tn = tight(needle).replace(/[.,;:]+$/, '').trim(); return tn.length > 0 && tight(haystack).includes(tn)
}

/** all anchors occur within `window` characters of the first anchor (stops a stray "2012" elsewhere on the page counting as support). An anchor matches literally or as an equivalent value ("$6.75 billion" = "6.751 billion dollars"). */
export function anchorsCoOccur(text: string, anchors: string[], window = 400): boolean {
  const t = norm(text); const a = anchors.filter((x) => norm(x))
  if (!a.length) return false
  const first = anchorPositions(t, a[0], norm); if (!first.length) return false
  const rest = a.slice(1).map((x) => anchorPositions(t, x, norm)); if (rest.some((r) => !r.length)) return false
  return first.some((p) => rest.every((r) => r.some((q) => Math.abs(q - p) <= window)))
}

export function shingles(text: string, k = 6): Set<string> {
  const w = norm(text).replace(/[^a-z0-9$%.,' -]/g, ' ').split(/\s+/).filter(Boolean); const out = new Set<string>()
  for (let i = 0; i + k <= w.length; i++) out.add(w.slice(i, i + k).join(' '))
  return out
}
/** share of the smaller document's shingles that also occur in the other (1 = one is a copy of the other) */
export function overlap(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0; let n = 0; const [s, l] = a.size <= b.size ? [a, b] : [b, a]
  for (const x of s) if (l.has(x)) n++
  return n / s.size
}
const TWO_LEVEL = new Set(['co.uk', 'org.uk', 'com.au', 'co.jp', 'com.br', 'co.in', 'co.nz', 'com.cn'])
export function registrableDomain(url: string): string {
  let h = ''; try { h = new URL(url).hostname.toLowerCase().replace(/^www\./, '') } catch { return url }
  const p = h.split('.'); if (p.length <= 2) return h
  return TWO_LEVEL.has(p.slice(-2).join('.')) ? p.slice(-3).join('.') : p.slice(-2).join('.')
}
export const numbersIn = (s: string) => (s.match(/[$€£]?\d[\d,]*(?:\.\d+)?%?(?:\s?(?:million|billion|thousand|m|bn|k))?/gi) ?? []).map((x) => x.trim().replace(/,+$/, ''))

const WORD_STOP = new Set(['that', 'this', 'with', 'from', 'were', 'have', 'been', 'their', 'there', 'which', 'would', 'about', 'after', 'before', 'into', 'than', 'then', 'when', 'what', 'also', 'over', 'under'])
/** content words (4+ letters, not stop words, not part of the anchors) of a claim sentence */
export function contentWords(claim: string, anchors: string[]): string[] {
  const a = norm(anchors.join(' '))
  return [...new Set(norm(claim).replace(/[^a-z0-9' -]/g, ' ').split(/\s+/).filter((w) => w.length >= 4 && !WORD_STOP.has(w) && !/^\d/.test(w) && !a.includes(w)))]
}
/**
 * A page supports a claim only if the anchors co-occur AND most of the claim's own words sit in the same window.
 * Stops a bare number such as "2021" being "confirmed" by any page that mentions that year somewhere.
 */
export function supports(text: string, claim: string, anchors: string[], window = 400, minShare = 0.6): boolean {
  if (!anchorsCoOccur(text, anchors, window)) return false
  const words = contentWords(claim, anchors); if (!words.length) return true
  const t = norm(text); let ok = false
  for (const i of anchorPositions(t, anchors[0], norm)) { if (ok) break; const w = t.slice(Math.max(0, i - window), i + norm(anchors[0]).length + window); ok = words.filter((x) => w.includes(x)).length / words.length >= minShare }
  return ok
}
