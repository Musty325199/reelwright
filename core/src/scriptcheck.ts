import { wordingProblem } from './officialdoc'
import { disputeSides, NEUTRAL_SOURCE, type Fact, type FactsTable, type LegalStatus } from './research'
import { includesLiteral, norm, numbersIn } from './text'
import { containsValue } from './values'

export interface ScriptSentence { text: string; factIds: string[]; kind: 'claim' | 'framing'; beat?: string; intent?: string }
export interface Issue { sentence: number; rule: string; message: string }
export interface CheckResult { ok: boolean; errors: Issue[]; warnings: Issue[]; reviewFlags: { name: string; legalStatus: LegalStatus; sentences: number[] }[] }
export type SafetyProfile = 'standard' | 'true_crime'

const MONTHS = 'january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec'
/** A fact about a later release (documentary, film, series, book, podcast). It belongs in the closing chapter or payoff, never in the middle of the story. */
export const isMediaFact = (f: { claim: string }) => /\b(documentary|netflix|hulu|disney\+|hbo|amazon prime|prime video|streaming|miniseries|tv series|film|movie|podcast|novel|book|bestseller)\b/i.test(f.claim) && /\b(releas|premiere|aired|air(?:s|ed)\b|published|based on|adapt|stars|directed)/i.test(f.claim)
const DATE_RE = new RegExp(`\\b(?:(?:${MONTHS})\\.? \\d{1,2}(?:st|nd|rd|th)?(?:, \\d{4})?|(?:${MONTHS})\\.? \\d{4}|\\d{1,2} (?:${MONTHS})\\.?(?: \\d{4})?|(?:19|20)\\d{2})\\b`, 'gi')
const QUOTE_RE = /["\u201C]([^"\u201D]{8,})["\u201D]/g
const STOP = new Set(['the', 'a', 'an', 'in', 'on', 'at', 'it', 'its', 'he', 'she', 'they', 'then', 'but', 'and', 'this', 'that', 'there', 'when', 'after', 'before', 'while', 'as', 'by', 'for', 'from', 'with', 'what', 'why', 'how', 'who', 'if', 'so', 'now', 'today', 'later', 'first', 'next', 'finally', 'according', 'reported', 'i', 'we', 'you', 'one', 'some', 'many', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'state', 'court'])
const HEDGE = /\b(alleged(ly)?|accused|charged with|charged|suspect(ed)?|according to (police|prosecutors|court|the indictment|investigators)|prosecutors (say|said|claim)|denies|denied|pleaded not guilty|pled not guilty|on trial)\b/i
const IMAGINED = /\b(imagine|picture this|picture a|let's reenact|re-?enact|what (might|must) have|we can only imagine|you can almost (see|hear))\b/i
const GRAPHIC = /\b(gore|gory|mutilat\w*|dismember\w*|disembowel\w*|decapitat\w*|blood-?soaked|graphic(ally)?|entrails|corpse was (found )?(lying|covered))\b/i
const factText = (f: Fact) => `${f.claim} ${f.quote} ${f.anchors.join(' ')}`

/** Capitalised word runs that look like names (skips a lone sentence-initial word and common function words). */
/** Witnesses, victims and officials are not accused of anything: no hedge wording or review needed. Everyone else who is not convicted is. */
export const isNeutralRole = (role: string) => /^(witness|victim|investigator|officer|detective|judge|prosecutor|attorney|journalist|expert)$/i.test(role.trim())

export function namesIn(text: string): string[] {
  const out: string[] = []; const re = /\b([A-Z][\w'’-]+(?:\s+(?:of|de|van|von|the|&)\s+[A-Z][\w'’-]+|\s+[A-Z][\w'’-]+)*)/g; let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    const words = m[1].split(/\s+/); const atStart = m.index === 0
    const trimmed = words.filter((w, i) => !(i === 0 && STOP.has(w.toLowerCase())))
    if (!trimmed.length) continue
    if (atStart && trimmed.length === 1 && words.length === 1) continue
    if (trimmed.length === 1 && STOP.has(trimmed[0].toLowerCase())) continue
    out.push(trimmed.join(' '))
  }
  return out
}

const WORD_NUM: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', twenty: '20', thirty: '30', fifty: '50', hundred: '100' }
const STOPW = new Set(['that', 'this', 'with', 'from', 'were', 'was', 'the', 'and', 'for', 'had', 'has', 'have', 'their', 'there', 'which', 'according', 'reports', 'reported', 'later', 'also'])
const repeatKey = (t: string) => { const n = t.toLowerCase().replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|fifty|hundred)\b/g, (w) => WORD_NUM[w]); return { nums: new Set((n.match(/\d[\d,]*/g) ?? []).map((x) => x.replace(/,/g, ''))), words: new Set((n.match(/[a-z]{4,}/g) ?? []).filter((w) => !STOPW.has(w))) } }
export function checkScript(sentences: ScriptSentence[], table: FactsTable, o: { safety?: SafetyProfile } = {}): CheckResult {
  const errors: Issue[] = []; const warnings: Issue[] = []; const byId = new Map(table.facts.map((f) => [f.id, f]))
  const tableText = `${table.facts.map((f) => `${factText(f)} ${f.reportedBy}`).join(' ')} ${table.people.map((p) => `${p.name} ${p.role} ${p.quote}`).join(' ')} ${table.topic}`
  const err = (sentence: number, rule: string, message: string) => errors.push({ sentence, rule, message })
  const flags = new Map<string, { name: string; legalStatus: LegalStatus; sentences: number[] }>()
  sentences.forEach((s, idx) => {
    const n = idx + 1; const cited = s.factIds.map((id) => byId.get(id))
    s.factIds.forEach((id, k) => { if (!cited[k]) err(n, 'unknown_fact', `Cites ${id}, which is not in the facts table.`) })
    const facts = cited.filter(Boolean) as Fact[]
    const nums = [...numbersIn(s.text), ...(s.text.match(DATE_RE) ?? [])]
    const quotes = [...s.text.matchAll(QUOTE_RE)].map((m) => m[1])
    if (s.kind === 'framing') {
      if (s.factIds.length) warnings.push({ sentence: n, rule: 'framing_with_facts', message: 'Marked as framing but cites facts: mark it as a claim.' })
      if (nums.length) err(n, 'framing_has_number', `Framing sentences cannot contain numbers or dates (${[...new Set(nums)].join(', ')}). Make it a claim with fact IDs.`)
      if (quotes.length) err(n, 'framing_has_quote', 'Framing sentences cannot contain quotes.')
    } else {
      if (!facts.length && s.factIds.length === 0) err(n, 'no_fact_ids', 'Claim sentence cites no fact IDs.')
      for (const f of facts) if (f.metadata) err(n, 'metadata_fact', `Cites ${f.id}, which only states when a document was issued or filed. It is not a claim about the story: leave it out.`)
      for (const f of facts) { const w = wordingProblem(f, s.text); if (w) err(n, 'document_wording', `${f.id}: ${w}`) }
      for (const f of facts) if (f.status === 'unverified') err(n, 'unverified_fact', `Cites ${f.id}, which is unverified and must be left out.`)
      for (const f of facts) if (f.status === 'low_quality') err(n, 'low_quality_fact', `Cites ${f.id}, which rests only on low-quality sources (${f.support.map((x) => x.domain).join(', ')}). It must be left out.`)
      // A disputed fact may only be written as "sources differ: A says X, B says Y" with BOTH values.
      for (const f of facts) if (f.status === 'disputed') {
        const d = table.disputes.find((x) => x.topic === f.dispute); const sides = d ? disputeSides(d) : []
        const both = sides.length >= 2 && sides.every(({ side }) => includesLiteral(s.text, side.display) || containsValue(s.text, side.display))
        const how = sides.map(({ side, name }) => `${name} says ${side.display}`).join(', ')
        if (!(d && both && /\b(?:sources?|reports?) (?:differ|disagree)\b/i.test(s.text) && /\b(?:says?|said|reports?|reported|reads|puts|gives|lists)\b/i.test(s.text)))
          err(n, 'disputed_fact', `${f.id} is disputed (${how || 'sources disagree'}). Do not state either value as fact; write "Sources differ: ${how || 'one report says A, another says B'}." Use only those two values.`)
      }
      const dtext = facts.map((f) => (f.status === 'disputed' ? table.disputes.find((x) => x.topic === f.dispute) : undefined)).filter(Boolean).map((d) => d!.values.map((v) => `${v.display} ${v.sources.map((z) => z.domain).join(' ')}`).join(' ')).join(' ')
      const ft = `${facts.map(factText).join(' ')} ${dtext}`
      for (const x of new Set(nums)) if (!includesLiteral(ft, x) && !containsValue(ft, x)) err(n, 'number_not_in_facts', `"${x}" does not appear in the cited facts (${s.factIds.join(', ') || 'none'}).`)
      for (const q of quotes) if (!facts.some((f) => includesLiteral(f.quote, q))) err(n, 'quote_not_in_facts', `Quoted text "${q.slice(0, 60)}" is not a verbatim quote in a cited fact.`)
      const needsAttribution = facts.length > 0 && facts.every((f) => f.status === 'single_source')
      if (needsAttribution) {
        const ok = facts.some((f) => f.reportedBy === NEUTRAL_SOURCE
          ? /\b(?:according to (?:\w+ ){0,2}reports?|reportedly|reports? (?:say|said|indicate|suggest)|as reported|(?:is|was|were|been) reported)\b/i.test(s.text)
          : new RegExp(`\\b(reported by|according to|as reported by|per)\\b[^.]{0,40}${f.reportedBy.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(s.text))
        if (!ok) err(n, 'single_source_wording', facts[0].reportedBy === NEUTRAL_SOURCE ? 'Single-source claim must be worded "according to reports" (this source is not one a viewer should be told by name).' : `Single-source claim must be worded "reported by ${facts[0].reportedBy}".`)
      }
    }
    // the same fact must not be said again in other words
    if (s.kind === 'claim' && !/^(hook|promise|payoff)/.test(s.beat ?? '')) { const me = repeatKey(s.text); for (let k = 0; k < idx; k++) { const o = sentences[k]; if (o.kind !== 'claim' || /^(hook|promise)/.test(o.beat ?? '')) continue; const ot = repeatKey(o.text); const shared = [...me.nums].filter((x) => ot.nums.has(x)); if (!shared.length) continue
      const inter = [...me.words].filter((w) => ot.words.has(w)).length; const jac = inter / (me.words.size + ot.words.size - inter || 1); if (jac >= 0.4) { err(n, 'repeated_sentence', `Repeats sentence ${k + 1} (same figures, ${Math.round(jac * 100)}% same words). Say it once, or cut it.`); break } } }
    // never name a blog, mirror or unrated/low-quality site in a sentence the viewer hears
    if (!table.fixture) for (const src of table.sources) if (src.tier !== 'primary' && src.tier !== 'major' && !src.wiki && src.tier !== 'reference' && src.domain && s.text.toLowerCase().includes(src.domain.toLowerCase())) err(n, 'source_not_nameable', `Names ${src.domain}, which is not a primary source, major outlet or Wikipedia. Say "according to reports" and keep the real source in the facts table.`)
    // a fact about a later release must not sit in the middle of the story
    { const ch = /^ch:(\d+)/.exec(s.beat ?? ''); const last = Math.max(0, ...sentences.map((x) => +(/^ch:(\d+)/.exec(x.beat ?? '')?.[1] ?? 0)))
      if (s.kind === 'claim' && (ch ? +ch[1] < last : /^(hook|promise|rehook)/.test(s.beat ?? ''))) for (const f of facts) if (isMediaFact(f)) err(n, 'off_topic_in_chapter', `${f.id} is about a later release (film, series, book), not about this part of the story. Move it to the final chapter or the payoff, or leave it out.`) }
    for (const nm of new Set(namesIn(s.text))) {
      if (!includesLiteral(tableText, nm) && !nm.split(' ').every((w) => includesLiteral(tableText, w))) err(n, 'name_not_in_facts', `"${nm}" does not appear anywhere in the facts table.`)
    }
    if (o.safety === 'true_crime') {
      for (const p of table.people) {
        const first = p.name.split(' ').at(-1)!
        if (!includesLiteral(s.text, p.name) && !new RegExp(`\\b${first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(s.text)) continue
        // witnesses, victims and officials are not accused of anything: no hedge or review needed. Everyone else who is not convicted is.
        const neutral = isNeutralRole(p.role)
        if (p.legalStatus !== 'convicted' && !neutral) {
          const f = flags.get(p.name) ?? { name: p.name, legalStatus: p.legalStatus, sentences: [] }; f.sentences.push(n); flags.set(p.name, f)
          if (!HEDGE.test(s.text)) err(n, 'unconvicted_wording', `${p.name} is ${p.legalStatus} on the record: use "alleged", "accused", "charged with" or similar.`)
        }
      }
      if (IMAGINED.test(s.text)) err(n, 'imagined_scene', 'Imagined or re-enacted scenes are not allowed unless clearly labelled as such by you.')
      if (GRAPHIC.test(s.text)) err(n, 'graphic', 'Graphic wording: rephrase.')
      if (/\b(said|says|whispered|shouted|told him|told her|replied)\b/i.test(s.text) && !quotes.length && !facts.length) err(n, 'dialogue_without_fact', 'Dialogue-style sentence with no sourced quote.')
    }
  })
  return { ok: errors.length === 0, errors, warnings, reviewFlags: [...flags.values()] }
}
void norm
