/** Normalisation used for every "literally appears" check: case-insensitive, whitespace collapsed, typographic quotes/dashes flattened. No fuzzy matching. */
export const norm = (s: string) => s
  .replace(/[\u2018\u2019\u201B]/g, "'").replace(/[\u201C\u201D\u201E]/g, '"').replace(/[\u2013\u2014\u2212]/g, '-')
  .replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase()
export const includesLiteral = (haystack: string, needle: string) => norm(needle).length > 0 && norm(haystack).includes(norm(needle))

/** all anchors occur within `window` characters of the first anchor (stops a stray "2012" elsewhere on the page counting as support) */
export function anchorsCoOccur(text: string, anchors: string[], window = 400): boolean {
  const t = norm(text); const a = anchors.map(norm).filter(Boolean)
  if (!a.length) return false
  const pos = (needle: string) => { const out: number[] = []; let i = t.indexOf(needle); while (i >= 0 && out.length < 200) { out.push(i); i = t.indexOf(needle, i + 1) } return out }
  const first = pos(a[0]); if (!first.length) return false
  const rest = a.slice(1).map(pos); if (rest.some((r) => !r.length)) return false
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
export const numbersIn = (s: string) => (s.match(/[$€£]?\d[\d,]*(?:\.\d+)?%?(?:\s?(?:million|billion|thousand|m|bn|k))?/gi) ?? []).map((x) => x.trim())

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
  const t = norm(text); const first = norm(anchors[0]); let ok = false; let i = t.indexOf(first)
  while (i >= 0 && !ok) { const w = t.slice(Math.max(0, i - window), i + first.length + window); ok = words.filter((x) => w.includes(x)).length / words.length >= minShare; i = t.indexOf(first, i + 1) }
  return ok
}
