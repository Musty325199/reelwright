/**
 * Hook rule for long form: the video opens on its strongest VERIFIED moment, not on a greeting or a promise.
 * Pure and deterministic: the same facts always rank the same way, so the choice can be explained and tested.
 *
 * "Verified" means a fact the engine itself stands behind: confirmed by two or more independent sources, or stated in a primary document
 * (court outcome, agency statement, a company's own filing worded as the company's). Single-source, disputed, unverified and allegation facts
 * can appear later in the video, worded as the table says, but the opening never rests on them.
 *
 * "Strongest" is a rule-based ranking (a figure, an outcome, a date, a quote), not a prediction of how many people will watch.
 */
import type { Fact, FactsTable } from './research'
import type { ScriptSentence } from './scriptcheck'

export const FIGURE = /\$\s?\d[\d,.]*(?:\s?(?:million|billion|thousand))?|\b\d[\d,.]*\s?(?:%|percent|million|billion|thousand|stores|employees|subscribers|customers|users|years|days|months)\b/i
export const OUTCOME = /\b(bankrupt\w*|collaps\w*|shut(?:ting)? down|closed|closing|ceased|ruled|sentenced|convicted|pleaded|fined|settled|filed|lost|fell|plunged|sold|ended|banned|sued|liquidat\w*|delisted|laid off|fired|rejected|refused|declined|dropped|cut)\b/i
/** An opening that greets, announces or asks instead of stating something that happened. */
export const GENERIC_OPENER = /^\s*(welcome|hey|hi\b|hello|in this video|today (we|i|let)|this video|let'?s (talk|dive|look|get)|have you ever|did you know|before we (start|begin|get)|what if i told you|imagine)\b/i

/** True for a fact the opening may rest on. */
export const verified = (f: Fact): boolean => !f.metadata && !f.allegation && !f.docAllegation && (f.status === 'confirmed' || f.status === 'primary_document')

export interface Moment { factId: string; score: number; why: string[] }
export function momentScore(f: Fact): { score: number; why: string[] } {
  const why: string[] = []; let score = f.status === 'primary_document' ? (f.docKind === 'court_outcome' ? 45 : f.docKind === 'company_filing' ? 30 : 35) : 40
  why.push(f.status === 'primary_document' ? `stated in a primary document${f.docKind === 'court_outcome' ? ' (a court outcome)' : ''}` : 'confirmed by independent sources')
  if (FIGURE.test(f.claim)) { score += 20; why.push('has a figure') }
  if (OUTCOME.test(f.claim)) { score += 15; why.push('states an outcome') }
  if (/\b(1[89]|20)\d{2}\b/.test(f.claim)) { score += 8; why.push('has a date') }
  if (f.quote && f.quote.length > 20) { score += 5; why.push('has a quoted source line') }
  if (f.claim.length > 220) { score -= 10; why.push('long to say') }
  return { score, why }
}
/** The verified facts, strongest first (ties broken by id so the order never changes between runs). */
export function strongestMoments(table: FactsTable, n = 3): Moment[] {
  return table.facts.filter(verified).map((f) => ({ factId: f.id, ...momentScore(f) })).sort((a, b) => b.score - a.score || (a.factId < b.factId ? -1 : 1)).slice(0, n)
}
const beatKind = (b?: string) => (b ?? '').split(':')[0]

export interface HookIssue { rule: 'hook_not_first' | 'generic_opener' | 'hook_not_verified' | 'hook_not_strongest'; message: string }
/** Checks a long-form script's opening. These are warnings the approval screen shows; the fact checks that block approval are separate. */
export function hookProblems(sentences: ScriptSentence[], table: FactsTable): HookIssue[] {
  const out: HookIssue[] = []; const first = sentences[0]; if (!first) return out
  if (beatKind(first.beat) !== 'hook') out.push({ rule: 'hook_not_first', message: 'The video does not open on its hook: the first sentence is "' + first.text.slice(0, 60) + '...".' })
  if (GENERIC_OPENER.test(first.text)) out.push({ rule: 'generic_opener', message: 'The opening greets or announces ("' + first.text.slice(0, 50) + '...") instead of stating what happened.' })
  const byId = new Map(table.facts.map((f) => [f.id, f])); const cited = first.factIds.map((id) => byId.get(id)).filter((f): f is Fact => !!f)
  if (!cited.some(verified)) out.push({ rule: 'hook_not_verified', message: 'The opening does not rest on a confirmed fact or a primary document, so it is not built on a verified moment.' })
  else { const top = new Set(strongestMoments(table, 3).map((m) => m.factId)); if (top.size && !cited.some((f) => top.has(f.id))) out.push({ rule: 'hook_not_strongest', message: 'The opening is verified but is not one of the three strongest verified moments (' + [...top].join(', ') + ').' }) }
  return out
}

export interface HookOption { text: string; factIds: string[]; ok: boolean }
/** Picks the hook option built on the highest-ranked verified moment. Only options that already passed every check are considered. */
export function pickHook<T extends HookOption>(hooks: T[], table: FactsTable): { hook: T; moment: Moment } | null {
  const rank = new Map(strongestMoments(table, 1000).map((m) => [m.factId, m])); let best: { hook: T; moment: Moment } | null = null
  for (const h of hooks) { if (!h.ok || GENERIC_OPENER.test(h.text)) continue; const ms = h.factIds.map((id) => rank.get(id)).filter((m): m is Moment => !!m); if (!ms.length) continue; const m = ms.sort((a, b) => b.score - a.score)[0]; if (!best || m.score > best.moment.score) best = { hook: h, moment: m } }
  return best
}
/** The script with the chosen hook as its first sentence (any other hook sentence is removed). */
export function openOnHook(sentences: ScriptSentence[], hook: { text: string; factIds: string[] }): ScriptSentence[] {
  return [{ text: hook.text, factIds: hook.factIds, kind: 'claim', beat: 'hook' }, ...sentences.filter((s) => beatKind(s.beat) !== 'hook')]
}
