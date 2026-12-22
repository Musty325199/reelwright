/**
 * Number, date and percentage normalisation. "$6.75 billion", "6.751 billion dollars" and "$6,751,000,000" become ONE value
 * with a unit, a currency and a rounding half-width, so they can be matched as the same fact when they agree within rounding.
 * The original wording is never touched: this module only reads.
 */
export type Value =
  | { t: 'money'; v: number; half: number; cur: string; raw: string }
  | { t: 'pct'; v: number; half: number; raw: string }
  | { t: 'num'; v: number; half: number; raw: string }
  | { t: 'date'; y: number; m?: number; d?: number; d2?: number; raw: string }
  | { t: 'year'; y: number; raw: string }
export interface Found { value: Value; pos: number; end: number }

const MONTHS: Record<string, number> = { january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4, apr: 4, may: 5, june: 6, jun: 6, july: 7, jul: 7, august: 8, aug: 8, september: 9, sept: 9, sep: 9, october: 10, oct: 10, november: 11, nov: 11, december: 12, dec: 12 }
const MON = '(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)'
const SCALE: Record<string, number> = { trillion: 1e12, billion: 1e9, bn: 1e9, million: 1e6, mm: 1e6, m: 1e6, thousand: 1e3, k: 1e3 }
const CUR: Record<string, string> = { '$': 'USD', 'us$': 'USD', dollar: 'USD', dollars: 'USD', usd: 'USD', '€': 'EUR', euro: 'EUR', euros: 'EUR', eur: 'EUR', '£': 'GBP', pound: 'GBP', pounds: 'GBP', gbp: 'GBP' }

const DATE_RES: { re: RegExp; get: (m: RegExpExecArray) => { y: number; m?: number; d?: number; d2?: number } }[] = [
  // day ranges first, so "15-16 February 2003" is one date covering two days, not a clash between the 15th and the 16th
  { re: new RegExp(`\\b(${MON})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:-|\\u2013|\\u2014|to|and)\\s*(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, 'gi'), get: (m) => ({ m: MONTHS[m[1].toLowerCase()], d: +m[2], d2: +m[3], y: +m[4] }) },
  { re: new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:-|\\u2013|\\u2014|to|and)\\s*(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MON})\\.?,?\\s+(\\d{4})\\b`, 'gi'), get: (m) => ({ d: +m[1], d2: +m[2], m: MONTHS[m[3].toLowerCase()], y: +m[4] }) },
  { re: new RegExp(`\\b(${MON})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, 'gi'), get: (m) => ({ m: MONTHS[m[1].toLowerCase()], d: +m[2], y: +m[3] }) },
  { re: new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MON})\\.?,?\\s+(\\d{4})\\b`, 'gi'), get: (m) => ({ d: +m[1], m: MONTHS[m[2].toLowerCase()], y: +m[3] }) },
  { re: /\b(\d{4})-(\d{2})-(\d{2})\b/g, get: (m) => ({ y: +m[1], m: +m[2], d: +m[3] }) },
  { re: new RegExp(`\\b(${MON})\\.?,?\\s+(\\d{4})\\b`, 'gi'), get: (m) => ({ m: MONTHS[m[1].toLowerCase()], y: +m[2] }) },
]
const NUM_RE = /(?<![\w.,])(US\$|\$|€|£)?\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(?:\s?(trillion|billion|million|thousand|bn|mm|m|k)\b)?(?:\s?(%|percent|per cent)(?![a-z]))?(?:\s?(dollars?|usd|euros?|pounds?|gbp|eur)\b)?/gi

/** Every date, money amount, percentage, plain number and bare year in `text`, with positions. Dates are found first so their digits are not read again as numbers. */
export function scanValues(text: string): Found[] {
  const out: Found[] = []; const taken: [number, number][] = []
  const free = (a: number, b: number) => !taken.some(([x, y]) => a < y && b > x)
  for (const { re, get } of DATE_RES) {
    re.lastIndex = 0; let m: RegExpExecArray | null
    while ((m = re.exec(text))) { const a = m.index, b = a + m[0].length; if (!free(a, b)) continue; const g = get(m); if (g.m && (g.m < 1 || g.m > 12)) continue; taken.push([a, b]); out.push({ value: { t: 'date', ...g, raw: m[0] }, pos: a, end: b }) }
  }
  NUM_RE.lastIndex = 0; let m: RegExpExecArray | null
  while ((m = NUM_RE.exec(text))) {
    const a = m.index + (m[0].length - m[0].trimStart().length), b = m.index + m[0].length
    if (!free(a, b)) continue
    const [, sym, int, frac, scale, pct, curw] = m; const digits = int.replace(/,/g, '')
    const mult = scale ? SCALE[scale.toLowerCase()] : 1
    const v = +(digits + (frac ? '.' + frac : '')) * mult
    const raw = m[0].trim()
    // half-width of rounding: last shown digit of the mantissa; trailing zeros only count as rounding in long numbers written in full (>= 7 digits)
    let half: number
    if (frac) half = 0.5 * 10 ** -frac.length * mult
    else if (scale) half = 0.5 * mult
    else { const z = digits.length >= 7 ? (digits.match(/0+$/)?.[0].length ?? 0) : 0; half = 0.5 * 10 ** z }
    const cur = (sym ?? curw) ? CUR[(sym ?? curw)!.toLowerCase()] : undefined
    let value: Value
    if (pct) value = { t: 'pct', v: +(digits + (frac ? '.' + frac : '')), half: frac ? 0.5 * 10 ** -frac.length : 0.5, raw }
    else if (cur) value = { t: 'money', v, half, cur, raw }
    else if (!sym && !scale && !frac && !m[0].includes(',') && digits.length === 4 && +digits >= 1500 && +digits <= 2100) value = { t: 'year', y: +digits, raw }
    else value = { t: 'num', v, half, raw }
    taken.push([a, b]); out.push({ value, pos: a, end: b })
  }
  return out.sort((x, y) => x.pos - y.pos)
}

/** Parse an anchor string as ONE value, only if the value covers most of the anchor (so "Chapter 11" or "Antonio Perez" stay literal strings). */
export function parseAnchor(anchor: string): Value | null {
  const s = anchor.trim(); const f = scanValues(s); if (!f.length) return null
  const best = f.reduce((a, b) => (b.end - b.pos > a.end - a.pos ? b : a)); return best.end - best.pos >= 0.6 * s.length ? best.value : null
}

const EPS = 1e-9
/** Same value within rounding. Different types never match, except a bare year against the year of a date. Dates compare at the coarsest precision both share. */
export function sameValue(a: Value, b: Value): boolean {
  if (a.t === 'date' || b.t === 'date') {
    type D = { y: number; m?: number; d?: number; d2?: number }
    const x = a.t === 'date' ? a : a.t === 'year' ? { y: a.y } as D : null
    const y = b.t === 'date' ? b : b.t === 'year' ? { y: b.y } as D : null
    if (!x || !y || x.y !== y.y) return false
    if (x.m && y.m && x.m !== y.m) return false
    if (x.m && y.m && x.d && y.d && (x.d > (y.d2 ?? y.d) || y.d > (x.d2 ?? x.d))) return false // day ranges match when they overlap
    return true
  }
  if (a.t === 'year' || b.t === 'year') return a.t === 'year' && b.t === 'year' && a.y === b.y
  if (a.t !== b.t) return false
  if (a.t === 'money' && b.t === 'money' && a.cur !== b.cur) return false
  return Math.abs(a.v - (b as { v: number }).v) <= Math.max(a.half, (b as { half: number }).half) + EPS
}

/** Positions (in `text`, which the caller has already normalised) where the anchor appears literally OR as an equivalent value. */
export function anchorPositions(text: string, anchor: string, norm: (s: string) => string): number[] {
  const out = new Set<number>(); const a = norm(anchor)
  if (a) { let i = text.indexOf(a); while (i >= 0 && out.size < 200) { out.add(i); i = text.indexOf(a, i + 1) } }
  const pv = parseAnchor(anchor)
  if (pv) for (const f of cachedScan(text)) if (sameValue(pv, f.value)) out.add(f.pos)
  return [...out].sort((x, y) => x - y)
}
const SCAN_CACHE = new Map<string, Found[]>()
function cachedScan(text: string): Found[] {
  let r = SCAN_CACHE.get(text); if (r) return r
  r = scanValues(text); if (SCAN_CACHE.size > 24) SCAN_CACHE.delete(SCAN_CACHE.keys().next().value!); SCAN_CACHE.set(text, r); return r
}
/** Does `text` contain a value equal (within rounding) to the one written in `token`? Used by the script check so "$6.75 billion" may cite a fact that says "6.751 billion dollars". */
export function containsValue(text: string, token: string): boolean {
  const pv = parseAnchor(token); if (!pv) return false
  return cachedScan(text).some((f) => sameValue(pv, f.value))
}
