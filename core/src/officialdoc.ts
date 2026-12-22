import { includesLiteral } from './text'
import { containsValue } from './values'

/**
 * What kind of document an "Official document" fact came from decides how a viewer-facing sentence may word it.
 *  company_filing  10-K, 10-Q, 10-Q/A, 8-K: the company's OWN statement. Never "according to the SEC".
 *  agency          FTC order or press release, SEC litigation release or complaint, DOJ charging text: an agency's finding or claim. Allegations stay allegations.
 *  court_outcome   a guilty plea, conviction or sentence reported on a DOJ or court page: stated plainly, with the date.
 */
export type DocKind = 'company_filing' | 'agency' | 'court_outcome'
export interface DocInfo { kind: DocKind; issuer?: string; issuerShort?: string; agency?: string; allegation: boolean; date?: string; pendingSentence?: boolean; speakAs: string }

const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December'
const WEEKDAYS = 'Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday'
const norm = (s: string) => s.replace(/\s+/g, ' ').trim()

/** The sentence of the page that holds the quote (whitespace-insensitive, case-insensitive); the quote itself when it cannot be located. */
export function sentenceAround(text: string, quote: string): string {
  const t = norm(text), q = norm(quote).replace(/[.,;:]+$/, ''); if (!q) return ''
  const i = t.toLowerCase().indexOf(q.toLowerCase()); if (i < 0) return q
  let a = i; while (a > 0 && i - a < 700 && !/[.!?]\s/.test(t.slice(a - 2, a) + ' ') && !(/[.!?]/.test(t[a - 2] ?? '') && t[a - 1] === ' ')) a--
  let b = i + q.length; while (b < t.length && b - i - q.length < 700 && !/[.!?]/.test(t[b])) b++
  return t.slice(a, Math.min(t.length, b + 1))
}

const GENERIC = new Set(['company', 'corporation', 'corp', 'inc', 'llc', 'ltd', 'court', 'order', 'act', 'section', 'chapter', 'item', 'form', 'note', 'commission', 'agency', 'government', 'united', 'states', 'us', 'u.s'])
const LEAD_WORDS = new Set(['the', 'a', 'an', 'in', 'on', 'at', 'by', 'after', 'before', 'during', 'following', 'as', 'when', 'while', 'it', 'its', 'they', 'their', 'he', 'she', 'his', 'her', 'this', 'that', 'these', 'those', 'later', 'both', 'two', 'three', 'four', 'five', 'one', 'under', 'since', 'from', 'with', 'for', 'to', 'of', 'and', 'but', 'or', 'also', 'then', 'between', 'during', 'although', 'because', 'once', 'about', 'over', 'more', 'less', 'some', 'all', 'no', 'not', 'his', 'we', 'i', 'you', 'who', 'which'])
const ALIASES: [RegExp, RegExp][] = [[/^ftc$/i, /\bFederal Trade Commission\b/i], [/^sec$/i, /\bSecurities and Exchange Commission\b/i], [/^doj$/i, /\bDepartment of Justice|Justice Department\b/i], [/^federal trade commission$/i, /\bFTC\b/], [/^securities and exchange commission$/i, /\bSEC\b/]]
/** Capitalised names (people, companies, products, agencies) in a claim, with sentence-opening filler words and generic words dropped. */
export function claimNames(claim: string, pageText = ''): string[] {
  const toks = claim.match(/[A-Za-z0-9][A-Za-z0-9&'’.\-]*|[^\sA-Za-z0-9]/g) ?? []; const out: string[] = []; let run: string[] = []
  const flush = () => { if (run.length) out.push(run.join(' ')); run = [] }
  toks.forEach((tk, i) => {
    const cap = /^[A-Z]/.test(tk) && !new RegExp(`^(${MONTHS}|${WEEKDAYS})$`, 'i').test(tk)
    const lead = i === 0 || /^[.!?]$/.test(toks[i - 1] ?? '')
    if (cap && !(lead && LEAD_WORDS.has(tk.toLowerCase()))) run.push(tk.replace(/['’]s$/, '')); else flush()
  }); flush()
  // a lone word that is only capitalised because it opens the claim ("Violators of the order ...") is not a name when the page itself uses it in lower case
  const common = (n: string) => !n.includes(' ') && toks[0] === n && pageText !== '' && new RegExp(`\\b${n.toLowerCase()}\\b`).test(pageText)
  return out.filter((n) => !common(n) && n.split(' ').some((w) => !GENERIC.has(w.toLowerCase().replace(/[.,]/g, ''))))
}
export interface SubjectCheck { ok: boolean; missing: string[] }
/** A fact may keep "Official document" only when its named people, companies, numbers and dates appear in the literal quote or in the same sentence of the page. */
export function subjectCheck(claim: string, anchors: string[], quote: string, sentence: string, pageText = ''): SubjectCheck {
  const hay = `${quote} ${sentence}`; const missing: string[] = []
  for (const n of claimNames(claim, pageText)) {
    const words = n.split(' ').map((w) => w.replace(/[.,]/g, '')).filter((w) => w.length >= 2 && !GENERIC.has(w.toLowerCase()))
    const hit = (w: string) => new RegExp(`(^|[^A-Za-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^A-Za-z0-9])`, 'i').test(hay) || ALIASES.some(([k, v]) => k.test(w) && v.test(hay))
    if (!words.some(hit)) missing.push(n)
  }
  for (const a of anchors) if (!includesLiteral(hay, a) && !containsValue(hay, a)) missing.push(a)
  return { ok: missing.length === 0, missing: [...new Set(missing)] }
}

/** Registrant name from the cover page of a filing: the capitals just before "(Exact name of registrant ...)". */
export function filingCompany(text: string): string | undefined {
  const t = norm(text.slice(0, 20000)); const m = /((?:[A-Z][A-Z0-9&.,'’\-]*\s+){0,8}[A-Z][A-Z0-9&.,'’\-]*)\s*\(\s*Exact name of registrant/i.exec(t); if (!m) return undefined
  let words = m[1].split(' ').filter((w) => /^[A-Z]/.test(w)); if (!words.length) return undefined
  const small = new Set(['AND', 'OF', 'THE', '&']); const cased = words.every((w) => w === w.toUpperCase())
  words = words.map((w, i) => (cased ? (small.has(w) && i > 0 ? w.toLowerCase() : w[0] + w.slice(1).toLowerCase()) : w))
  return words.join(' ').replace(/\b(Inc|Corp|Ltd|Co)\.?$/, (x) => (x.endsWith('.') ? x : x + '.')).replace(/\bLlc\b/, 'LLC')
}
/** "Helios and Matheson Analytics Inc." -> "Helios": the name a viewer would use. */
export function shortCompany(name: string): string {
  const base = name.replace(/[.,]?\s*\b(Inc|Corp|Corporation|Ltd|LLC|Co|Company|plc)\b\.?$/i, '').trim()
  const first = base.split(/\s+(?:and|&)\s+/i)[0]; return first || base
}

const AGENCIES: { re: RegExp; short: string; test: RegExp }[] = [
  { re: /ftc\.gov$/, short: 'the FTC', test: /\b(FTC|Federal Trade Commission)\b/ },
  { re: /sec\.gov$/, short: 'the SEC', test: /\b(SEC|Securities and Exchange Commission)\b/ },
  { re: /justice\.gov$/, short: 'the Department of Justice', test: /\b(DOJ|Department of Justice|Justice Department)\b/ },
]
const ALLEGE = /\balleg\w*|\baccus\w*|\bcharged\b|\bcharges?\b|\bindict\w*|\bdeceiv\w*|\bdecepti\w*|\bmislead\w*|\bmisled\b|\bviolat\w*|\bfraud\w*|\bunfair\b|\bfalse(?:ly)?\b|\billegal\w*|\bunlawful\w*|\bscheme\b|\bcomplaint\b/i
export const ALLEGATION_WORDING = /\balleg\w*|\baccus\w*|\bcharged\b|\bclaim(?:s|ed)\b|\bcomplaint (?:says|states|claims)\b/i
const COURT = /\b(pleaded|pled) guilty\b|\bguilty (?:plea|verdict)\b|\bconvicted\b|\bsentenced\b|\bsentence of\b|\bsentencing\b|\bacquitted\b/i
const PENDING = /\bnot yet (?:been )?sentenced\b|\bhas not been sentenced\b|\bwill be sentenced\b|\bsentencing (?:is |has been )?(?:scheduled|set)\b|\bawaits? sentencing\b|\bscheduled to be sentenced\b|\bis scheduled to be sentenced\b/i
/** Narrow test used for any fact (title/thumbnail rule): the claim or quote is itself an allegation or a charge. */
export const isAllegation = (claim: string, quote: string) => /\balleg\w*|\baccus\w*|\bcharged with\b|\bindicted\b|\bsued\b/i.test(`${claim} ${quote}`)

/** EDGAR address -> the company's CIK number (the same company in every one of its filings). */
export const edgarCik = (url: string) => /\/archives\/edgar\/data\/(\d+)\//i.exec(url)?.[1]
export function classifyDoc(src: { url: string; domain: string; text: string }, claim: string, quote: string, sentence: string, anchors: string[], issuerByCik: Record<string, string> = {}): DocInfo | undefined {
  const d = src.domain.toLowerCase(), u = src.url.toLowerCase(), all = `${claim} ${quote} ${sentence}`
  const date = anchors.find((a) => new RegExp(`\\b(?:${MONTHS})\\b.*\\d{4}|\\d{1,2},? \\d{4}`, 'i').test(a)) ?? anchors.find((a) => /\b(19|20)\d{2}\b/.test(a))
  if (d.endsWith('sec.gov') && /\/archives\/edgar\//.test(u)) {
    const cik = edgarCik(src.url); const issuer = filingCompany(src.text) ?? (cik ? issuerByCik[cik] : undefined); const short = issuer ? shortCompany(issuer) : undefined
    return { kind: 'company_filing', issuer, issuerShort: short, allegation: false, speakAs: `according to ${short ? `${short}'s` : "the company's"} own SEC filing` }
  }
  if (/uscourts|courtlistener|pacer|supremecourt/.test(d) || (d.endsWith('justice.gov') && COURT.test(`${claim} ${quote}`))) {
    return { kind: 'court_outcome', allegation: false, date, pendingSentence: PENDING.test(all) || undefined, speakAs: 'state it plainly with the date' }
  }
  const ag = AGENCIES.find((a) => a.re.test(d)); const agency = ag?.short ?? `the ${d.replace(/^www\./, '')}`
  const allegation = ALLEGE.test(all)
  return { kind: 'agency', agency, allegation, speakAs: allegation ? `${agency} alleged` : `according to ${agency}` }
}

/** Facts that only state when a document was issued, filed or published. They are not claims about the story. */
const DOC_NOUN = '(?:press release|litigation release|release|order|filing|report|10-?K|10-?Q(?:\\/A)?|8-?K|form [\\w-]+|document|announcement|notice|notification|page|case page)'
export const isMetadata = (claim: string): boolean =>
  new RegExp(`^(?:the|this|an?)\\s+(?:[\\w'’./\\-]+\\s+){0,5}?${DOC_NOUN}\\b[^.]{0,40}?\\b(?:was|were|is|has been)\\s+(?:first\\s+|also\\s+|formally\\s+|originally\\s+|last\\s+)?(?:issued|filed|published|released|posted|dated|submitted|signed|entered|updated)\\b`, 'i').test(claim.trim())

/** The wording problem in a spoken sentence for the document type, or null. */
export function wordingProblem(f: { status: string; docKind?: DocKind; docIssuer?: string; docIssuerShort?: string; docAgency?: string; docAllegation?: boolean; docDate?: string; pendingSentence?: boolean }, text: string): string | null {
  if (f.status !== 'primary_document' || !f.docKind) return null
  if (f.docKind === 'company_filing') {
    const word = f.docIssuerShort ?? f.docIssuer?.split(' ')[0]
    const ok = /\baccording to\b[^.]{0,80}\bown\b[^.]{0,20}\b(?:SEC )?(?:filings?|10-?[KQ](?:\/A)?|8-?K|annual report|quarterly report)\b/i.test(text) && (!word || includesLiteral(text, word))
    if (ok) return null
    return `A company's own filing must be worded "according to ${f.docIssuerShort ? `${f.docIssuerShort}'s` : "the company's"} own SEC filing". Never "according to the SEC": the company said it, the SEC did not.`
  }
  if (f.docKind === 'agency') {
    const ag = AGENCIES.find((a) => a.short === f.docAgency)
    const names = ag ? ag.test.test(text) : f.docAgency ? includesLiteral(text, f.docAgency.replace(/^the /, '')) : true
    const attributed = /\b(?:alleg\w*|accus\w*|according to|said|says|stated|states|announced|found|ordered|claims?|claimed|charged)\b/i.test(text)
    if (!names || !attributed) return `This is ${f.docAgency ?? 'an agency'}'s statement: name it and attribute it, e.g. "${f.docAllegation ? `${f.docAgency} alleged` : `according to ${f.docAgency}`} ...".`
    if (f.docAllegation && !ALLEGATION_WORDING.test(text)) return `The document states this as an allegation: say "${f.docAgency} alleged" or "accused", not as plain fact.`
    return null
  }
  if (/\balleg\w*|\breportedly\b|\breported by\b|\baccording to reports\b/i.test(text)) return 'A court outcome is stated plainly with its date, not as an allegation or a report.'
  if (f.docDate && !includesLiteral(text, f.docDate) && !containsValue(text, f.docDate)) return `A court outcome must carry its date (${f.docDate}).`
  if (f.pendingSentence && !PENDING.test(text)) return 'The page says sentencing is still to come: keep "not yet sentenced".'
  return null
}
