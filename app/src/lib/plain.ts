import type { Fact, FactsTable, Tier } from '@core'

/** The words the main view uses. Internal terms (origin, fixture, unverified, single_source ...) stay out of it. */
export type FactFilter = 'all' | 'confirmed' | 'primary' | 'one' | 'disagree' | 'unusable'
export const FILTER_LABEL: Record<FactFilter, string> = { all: 'All', confirmed: 'Confirmed', primary: 'Official document', one: 'One source', disagree: 'Disagree', unusable: 'Not usable' }
export const filterOf = (f: Fact): Exclude<FactFilter, 'all'> => f.status === 'confirmed' ? 'confirmed' : f.status === 'primary_document' ? 'primary' : f.status === 'single_source' ? 'one' : f.status === 'disputed' ? 'disagree' : 'unusable'
export const PLAIN_TIER: Record<Tier, string> = { primary: 'Official source', major: 'Major outlet', reference: 'Wikipedia or reference', unrated: 'Other site', low: 'Low quality' }

/** What each label means, in one line each (the legend). */
export const LEGEND: { label: string; text: string }[] = [
  { label: 'Confirmed', text: 'Two or more separate sources say the same thing.' },
  { label: 'Official document', text: 'Stated in one official document and the named people, companies, numbers and dates are in the quote. One document is not two sources, so it is not "Confirmed". A company filing is worded "according to the company\'s own SEC filing"; an agency claim keeps "alleged"; a court outcome is stated plainly with its date.' },
  { label: 'Metadata', text: 'Only says when a document was issued, filed or signed. Hidden by default, never counted, never given to the script.' },
  { label: 'One source', text: 'Only one source says it. The script words it as "reported by" or "according to reports".' },
  { label: 'Disagree', text: 'Sources give different figures. The script may only say they differ.' },
  { label: 'Not usable', text: 'Only weak or very short pages back it, so the script leaves it out.' },
]

export interface Summary { ready: boolean; headline: string; counts: string; reasons: string[]; n: { confirmed: number; primary: number; one: number; disagree: number; unusable: number; metadata: number } }
/** The one-screen answer: is the research ready for the script, and if not, why. */
export function summarise(t: FactsTable): Summary {
  const n = { confirmed: 0, primary: 0, one: 0, disagree: 0, unusable: 0, metadata: 0 }; for (const f of t.facts) { if (f.metadata) n.metadata++; else n[filterOf(f)]++ }
  const blocking = t.disputes.filter((d) => d.blocking !== false).length
  const review = t.people.filter((p) => p.legalStatus !== 'convicted' && p.legalStatus !== 'acquitted' && !/witness|victim|owner|tenant|official|officer|museum|detective|investigator/i.test(p.role)).length
  const reasons: string[] = []
  if (n.confirmed === 0 && n.primary === 0) reasons.push('No fact is backed by two sources or an official document yet.')
  if (blocking) reasons.push(`Sources disagree on ${blocking} ${blocking === 1 ? 'point' : 'points'}. The script will say they differ instead of picking one.`)
  if (review) reasons.push(`${review} named ${review === 1 ? 'person is' : 'people are'} not convicted on the record. You review how the script describes them.`)
  const ready = (n.confirmed > 0 || n.primary > 0) && blocking === 0 && review === 0
  const part = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`
  const counts = [part(n.confirmed, 'fact is', 'facts are') + ' backed by two or more sources', part(n.primary, 'fact is', 'facts are') + ' stated in an official document', part(n.one, 'fact', 'facts') + ' by one source', part(n.disagree, 'fact', 'facts') + ' where sources disagree', part(n.unusable, 'fact is', 'facts are') + ' not usable'].join(', ') + (n.metadata ? `, plus ${n.metadata} metadata (hidden).` : '.')
  return { ready, headline: ready ? 'Ready for the script' : 'Needs your attention', counts, reasons, n }
}
