/**
 * Near-duplicate claim merge. Two claims that state the SAME fact in different words are one fact with the support of both pages.
 * Conservative by construction: every rule below must hold, and any doubt means "do not merge".
 *  M1 the same values: every number, money amount, percentage and date in claim A has exactly one equal value in claim B, and the other way round, within rounding (values.ts sameValue). At least one value is required.
 *  M2 the same entity: they share at least one proper name (a capitalised word that is not the first word), unless neither names anything.
 *  M3 the same metric: they share at least 2 content-word stems and the shared stems are at least 34% of all their stems (70% for claims with no values at all).
 *  M4 the same polarity: both or neither contain a negation; and not one "rose/gained" against one "fell/lost".
 * Different values never merge (that is a dispute, handled elsewhere); a claim with an extra number the other lacks never merges.
 */
import type { Fact } from './research'
import { scanValues, sameValue, type Value } from './values'
import { norm } from './text'
import { TIER_RANK } from './sources'

const STOP = new Set('that this with from were have been will would their there which about after before while where when also into over than then them they said says year years month months day days according report reported reports company'.split(' '))
const stem = (w: string) => w.replace(/(ingly|edly|ing|ed|ly|ies|es|s)$/, '')
const UP = /\b(rose|rise|rises|surged|gained|jumped|increased|grew|climbed|soared|up)\b/i, DOWN = /\b(fell|fall|falls|dropped|lost|decreased|declined|plunged|tanked|shed|down|shrank)\b/i, NEG = /\b(not|no|never|denied|without|neither|nor|none)\b/i
interface Feat { values: Value[]; stems: Set<string>; names: Set<string>; neg: boolean; up: boolean; down: boolean }
export function featuresOf(claim: string): Feat {
  const found = scanValues(claim); const values = found.map((f) => f.value)
  const plain = claim.replace(/[$€£]?\d[\d,]*(?:\.\d+)?%?/g, ' ')
  const words = plain.split(/[^\p{L}\p{N}'’-]+/u).filter(Boolean)
  const names = new Set<string>(); words.forEach((w, i) => { if (i > 0 && /^\p{Lu}/u.test(w) && w.length > 2) names.add(norm(w)) })
  const stems = new Set(norm(plain).replace(/[^a-z' -]/g, ' ').split(/\s+/).filter((w) => w.length >= 4 && !STOP.has(w)).map(stem).filter((w) => w.length >= 3))
  return { values, stems, names, neg: NEG.test(claim), up: UP.test(claim), down: DOWN.test(claim) }
}
const sameValues = (a: Value[], b: Value[]) => { if (a.length !== b.length || !a.length) return false; const used = new Set<number>(); return a.every((x) => { const j = b.findIndex((y, k) => !used.has(k) && sameValue(x, y)); if (j < 0) return false; used.add(j); return true }) }
export function nearDuplicate(a: string, b: string): { merge: boolean; why: string } {
  const A = featuresOf(a), B = featuresOf(b)
  if ((A.values.length > 0 || B.values.length > 0) && !sameValues(A.values, B.values)) return { merge: false, why: 'values differ' }
  if (A.neg !== B.neg) return { merge: false, why: 'one is negated' }
  if ((A.up && B.down) || (A.down && B.up)) return { merge: false, why: 'opposite direction' }
  const shared = [...A.stems].filter((s) => B.stems.has(s)); const union = new Set([...A.stems, ...B.stems]).size
  const hasVals = A.values.length > 0
  if (shared.length < 2 || shared.length / union < (hasVals ? 0.34 : 0.7)) return { merge: false, why: `not the same metric (${shared.length} shared stems of ${union})` }
  if (A.names.size && B.names.size && ![...A.names].some((n) => B.names.has(n))) return { merge: false, why: 'different entities' }
  if (!hasVals && !(A.names.size && B.names.size)) return { merge: false, why: 'no value and no shared name' }
  return { merge: true, why: `same values, entity and metric (${shared.slice(0, 4).join(', ')})` }
}
export interface Merged { survivor: string; absorbed: string; why: string }
/** Merges in place: the better-tier claim survives, the support of every page is kept. Returns what was merged. */
export function mergeNearDuplicates(facts: Fact[]): { merged: Merged[]; remap: Map<Fact, Fact> } {
  const merged: Merged[] = []; const remap = new Map<Fact, Fact>(); const gone = new Set<Fact>()
  const order = [...facts].sort((x, y) => TIER_RANK[x.tier] - TIER_RANK[y.tier])
  for (let i = 0; i < order.length; i++) { const s = order[i]; if (gone.has(s)) continue
    for (let j = i + 1; j < order.length; j++) { const d = order[j]; if (gone.has(d)) continue
      const r = nearDuplicate(s.claim, d.claim); if (!r.merge) continue
      for (const sp of d.support) if (!s.support.some((x) => x.sourceId === sp.sourceId)) s.support.push(sp)
      ;(s as Fact & { mergedFrom?: string[] }).mergedFrom = [...((s as Fact & { mergedFrom?: string[] }).mergedFrom ?? []), d.claim]
      gone.add(d); remap.set(d, s); merged.push({ survivor: s.claim, absorbed: d.claim, why: r.why }) } }
  for (let k = facts.length - 1; k >= 0; k--) if (gone.has(facts[k])) facts.splice(k, 1)
  return { merged, remap }
}
