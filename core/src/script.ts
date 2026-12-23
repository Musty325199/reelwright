import { disputeSides, type Ask } from './research'
import { strongestMoments, hookProblems, pickHook, openOnHook, verified, GENERIC_OPENER } from './hook'
import type { Fact, FactsTable } from './research'
import type { NicheProfile } from './niche'
import { checkScript, namesIn, isNeutralRole, type CheckResult, type Issue, type ScriptSentence } from './scriptcheck'
import { includesLiteral } from './text'
import { SCHEMAS } from './schemas'
import { containsValue, scanValues } from './values'

/**
 * Phase 4: packaging (3 hooks, 3 titles), outline, script, repair loop, retention-structure check, support map.
 * Nothing the model writes is trusted: every sentence goes through checkScript, which blocks anything not backed by a usable fact.
 */
export type Format = 'short' | 'long'
export interface Option { text: string; factIds: string[]; promise?: string; problems: Issue[]; ok: boolean }
export interface Packaging { hooks: Option[]; titles: Option[] }
export interface Outline { promise: string; chapters: { title: string; factIds: string[]; rehook: string }[]; payoff: string }
export interface StructureReport { hookMoment?: { factId: string; score: number; why: string[] }; warnings: { rule: string; message: string }[]; chapters: number; rehooks: number; hasPromise: boolean; hasPayoff: boolean; framingShare: number; usableFacts: number; usedFacts: number }
export interface ScriptDraft { format: Format; packaging: Packaging; outline: Outline; sentences: ScriptSentence[]; check: CheckResult; structure: StructureReport; repairs: number; unusedFacts: string[] }

const CLICKBAIT = /\b(you won'?t believe|shocking|insane|mind-?blowing|what happened next|this one trick|gone wrong|destroyed (him|her|them)|nobody (is )?talking about|the truth they)\b/i
export const usable = (f: Fact) => !f.metadata && (f.status === 'confirmed' || f.status === 'primary_document' || f.status === 'single_source' || f.status === 'disputed')

/** How the script may word an Official-document fact, by document type. */
function primaryLine(f: Fact): string {
  if (f.docKind === 'company_filing') return `COMPANY'S OWN FILING (the company's claim, not an independent finding), must be worded "${f.speakAs}"; never "according to the SEC"; never in a title`
  if (f.docKind === 'court_outcome') return `COURT OUTCOME, state it plainly${f.docDate ? ` with the date (${f.docDate})` : ''}${f.pendingSentence ? ', and keep "not yet sentenced" as the page says' : ''}; never as an allegation`
  if (f.docKind === 'agency') return f.docAllegation ? `AGENCY ALLEGATION, must be worded "${f.speakAs}" (an allegation, never plain fact); never in a title` : `AGENCY STATEMENT, must be worded "${f.speakAs}"; never in a title`
  return `STATED IN A PRIMARY DOCUMENT, worded "according to ${f.document}"`
}
/** Titles and thumbnail text: confirmed facts, or an Official-document fact only when it is a court outcome (a guilty plea, a sentence). Allegations, agency claims and company claims never. */
export function titleBlock(f: Fact): string | null {
  if (f.metadata) return `${f.id} only states when a document was issued or filed.`
  if (f.allegation || f.docAllegation) return `${f.id} is an allegation or a charge: it can never be in a title or thumbnail.`
  if (f.status === 'confirmed') return null
  if (f.status === 'primary_document') return f.docKind === 'court_outcome' ? null : `${f.id} is ${f.docKind === 'company_filing' ? "a company's own claim" : "an agency's claim"}: a title or thumbnail may use only confirmed facts or court outcomes.`
  return `${f.id} is ${f.status.replace('_', ' ')}: a title has no room for "reported by", so it may rest only on confirmed facts.`
}
/** Thumbnail text follows the title rule and may only carry numbers from the facts it cites. */
export function thumbnailProblems(text: string, factIds: string[], table: FactsTable): Issue[] {
  return optionProblems('title', { text, factIds }, table, { safetyProfile: 'standard' } as NicheProfile)
}

/** The only facts the model is shown. Unverified and low-quality-only facts are not offered at all. */
export function factBrief(table: FactsTable): string {
  const lines = table.facts.filter(usable).map((f) => {
    if (f.status === 'confirmed') return `${f.id} | CONFIRMED | ${f.claim}`
    if (f.status === 'primary_document') return `${f.id} | ${primaryLine(f)} | ${f.claim}`
    if (f.status === 'single_source') return f.reportedBy === 'reports' ? `${f.id} | SINGLE SOURCE, must be worded "according to reports" (never name the website) | ${f.claim}` : `${f.id} | SINGLE SOURCE, must be worded "reported by ${f.reportedBy}" | ${f.claim}`
    return `${f.id} | DISPUTED, never state as fact | ${f.claim}`
  })
  const disputes = table.disputes.filter((d) => d.blocking !== false).map((d, i) => { const sd = disputeSides(d); const how = sd.map(({ side, name }) => `${name} says ${side.display}`).join(', '); return `DISPUTE ${i + 1} (${d.topic}): ${how}. Use exactly these two values. Start with "Sources differ" and you may say what the figures measure (${d.topic}) so the viewer knows what the numbers are. Write it like: "Sources differ: ${how}." citing facts ${table.facts.filter((f) => f.dispute === d.topic).map((f) => f.id).join(', ')}.` })
  const people = table.people.map((p) => `PERSON ${p.name} | role: ${p.role} | legal status on the record: ${p.legalStatus}`)
  return [...lines, ...disputes, ...people].join('\n')
}
const rulesFor = (n: NicheProfile) => [
  `Tone: ${n.tone}. Audience: ${n.audience}. Pacing: ${n.pacing}.`,
  'Use ONLY the facts listed. Every claim sentence cites its fact IDs. Never add a number, date, name or quote that is not in a cited fact.',
  'Single-source facts must be worded as the list says ("reported by <source>", or "according to reports" when the list says so). Never name a website that the list does not name. Disputed facts only as "Sources differ: X says A, Y says B" with exactly the two values the list gives. A fact about a later film, series or book goes only in the final chapter or payoff.',
  ...(n.safetyProfile === 'true_crime' ? [
    'TRUE CRIME RULES: anyone not convicted on the record is "alleged", "accused", "charged with" or "suspected", never stated as guilty. Only a person whose legal status is convicted may be described as having committed the crime. Witnesses, victims and officials need no hedge.',
    'No imagined scenes, no invented dialogue, no graphic detail. Do not name or speculate about a person beyond the record.'] : []),
].join('\n')

type Ask1 = Ask
const SYSTEM = 'You write scripts for a faceless YouTube channel. You are an editor, not a source: you may only rearrange and word the supplied facts.'

function optionProblems(kind: 'hook' | 'title', o: { text: string; factIds: string[] }, table: FactsTable, niche: NicheProfile): Issue[] {
  const byId = new Map(table.facts.map((f) => [f.id, f])); const out: Issue[] = []; const add = (rule: string, message: string) => out.push({ sentence: 0, rule, message })
  const facts = o.factIds.map((id) => byId.get(id)); facts.forEach((f, i) => { if (!f) add('unknown_fact', `${o.factIds[i]} is not in the facts table.`) })
  const real = facts.filter(Boolean) as Fact[]
  if (!real.length) add('no_fact', 'Not tied to any fact in the ledger.')
  if (CLICKBAIT.test(o.text)) add('clickbait_phrase', 'Clickbait wording the video cannot deliver on.')
  if (kind === 'title') {
    for (const f of real) { const why = titleBlock(f); if (why) add('title_needs_confirmed', why) }
    const ft = real.map((f) => `${f.claim} ${f.quote} ${f.anchors.join(' ')}`).join(' ')
    for (const v of scanValues(o.text)) if (v.value.t !== 'year' || true) { const raw = v.value.raw; if (!includesLiteral(ft, raw) && !containsValue(ft, raw)) add('number_not_in_facts', `"${raw}" is not in the cited facts.`) }
    const tableText = table.facts.map((f) => `${f.claim} ${f.quote}`).join(' ') + ' ' + table.people.map((p) => p.name).join(' ') + ' ' + table.topic
    for (const nm of new Set(namesIn(o.text))) if (!includesLiteral(tableText, nm) && !nm.split(' ').every((w) => includesLiteral(tableText, w))) add('name_not_in_facts', `"${nm}" is not in the facts table.`)
    if (niche.safetyProfile === 'true_crime') for (const p of table.people) if (p.legalStatus !== 'convicted' && !isNeutralRole(p.role) && (includesLiteral(o.text, p.name) || includesLiteral(o.text, p.name.split(' ').at(-1)!))) add('person_in_title', `${p.name} is not convicted on the record: a title may not name them.`)
  } else {
    const r = checkScript([{ text: o.text, factIds: o.factIds, kind: 'claim', beat: 'hook' }], table, { safety: niche.safetyProfile })
    out.push(...r.errors)
  }
  return out
}
/** Models tie extra facts to a line "to be safe". A fact none of whose anchors appear in the text is not used by it, so the tie is dropped (the checks below still run on what remains). */
const usedFactIds = (text: string, ids: string[], table: FactsTable): string[] => {
  const byId = new Map(table.facts.map((f) => [f.id, f])); const used = ids.filter((id) => { const f = byId.get(id); return f && f.anchors.some((a) => includesLiteral(text, a) || containsValue(text, a)) })
  return used.length ? used : ids
}
const toOptions = (kind: 'hook' | 'title', xs0: { text: string; factIds: string[]; promise?: string }[], table: FactsTable, niche: NicheProfile): Option[] => {
  const xs = xs0.map((x) => ({ ...x, factIds: usedFactIds(x.text, x.factIds, table) }))
  return xs.map((x) => { const problems = optionProblems(kind, x, table, niche); return { text: x.text, factIds: x.factIds, promise: x.promise, problems, ok: problems.length === 0 } })
}

/** Long form: a hook must open on a verified moment and must not greet or announce. Added to the option's problems so the repair round fixes it. */
function hookRule(o: Option, table: FactsTable, format: Format): Option {
  if (format !== 'long') return o
  const byId = new Map(table.facts.map((f) => [f.id, f])); const problems = [...o.problems]
  if (!o.factIds.some((id) => { const f = byId.get(id); return !!f && verified(f) })) problems.push({ sentence: 0, rule: 'hook_not_verified', message: 'A long-form hook must rest on a confirmed fact or a primary document, not on one source.' })
  if (GENERIC_OPENER.test(o.text)) problems.push({ sentence: 0, rule: 'generic_opener', message: 'Start with what happened, not a greeting, a question or "in this video".' })
  return problems.length === o.problems.length ? o : { ...o, problems, ok: false }
}
export async function generatePackaging(ask: Ask1, table: FactsTable, niche: NicheProfile, format: Format): Promise<Packaging> {
  const moments = format === 'long' ? strongestMoments(table, 3) : []; const byId0 = new Map(table.facts.map((f) => [f.id, f]))
  const momentText = moments.length ? `\n\nSTRONGEST VERIFIED MOMENTS (a long-form hook must be built on one of these, stating what happened in its first words; never a greeting, a question or "in this video"):\n${moments.map((m) => `${m.factId} | ${byId0.get(m.factId)?.claim}`).join('\n')}` : ''
  const base = `TASK: packaging\n${rulesFor(niche)}\n\nFACTS\n${factBrief(table)}\n\nTopic: ${table.topic}\nFormat: ${format === 'short' ? 'Short (vertical, under 60 seconds)' : 'long form'}${momentText}\n\nWrite 3 different HOOK options for the first 15 seconds (about 40 words each, spoken, every one tied to a real fact by ID) and 3 different TITLE options (under 70 characters, each tied to confirmed facts by ID, each with a one-line "promise": what the video actually delivers). No clickbait the video cannot deliver. Reply with JSON {"hooks":[{"text","factIds"}],"titles":[{"text","factIds","promise"}]}.`
  let raw = await ask<{ hooks: { text: string; factIds: string[] }[]; titles: { text: string; factIds: string[]; promise: string }[] }>('packaging:0', 'packaging', { system: SYSTEM, prompt: base, maxTokens: 2500, jsonSchema: SCHEMAS.packaging })
  const build = (r: typeof raw): Packaging => ({ hooks: toOptions('hook', r.hooks, table, niche).map((o) => hookRule(o, table, format)), titles: toOptions('title', r.titles, table, niche) })
  let pk: Packaging = build(raw)
  for (let round = 1; round <= 2 && ![...pk.hooks, ...pk.titles].every((o) => o.ok); round++) {
    const bad = [...pk.hooks.map((o, i) => ({ k: 'hook', i, o })), ...pk.titles.map((o, i) => ({ k: 'title', i, o }))].filter((x) => !x.o.ok)
    raw = await ask(`packaging:${round}`, 'packaging', { system: SYSTEM, prompt: `${base}\n\nYour previous options had problems. Rewrite ALL 6 and fix these:\n${bad.map((b) => `- ${b.k} ${b.i + 1} "${b.o.text.slice(0, 70)}": ${b.o.problems.map((p) => p.message).join(' ')}`).join('\n')}`, maxTokens: 2500, jsonSchema: SCHEMAS.packaging })
    pk = build(raw)
  }
  return pk
}

export async function generateOutline(ask: Ask1, table: FactsTable, niche: NicheProfile, format: Format): Promise<Outline> {
  const prompt = `TASK: outline\n${rulesFor(niche)}\n\nFACTS\n${factBrief(table)}\n\nTopic: ${table.topic}\nFormat: ${format}\n\nPlan the video. Give the opening PROMISE (what the viewer will learn, deliverable from the facts), ${format === 'short' ? '1 to 2' : '3 to 6'} CHAPTERS (each with a title, the fact IDs it will use, and a one-sentence REHOOK that makes the viewer stay for the next chapter), and the PAYOFF that delivers the promise. Do not pad: use only as many chapters as the facts support; leave out facts that do not serve the story. JSON {"promise","chapters":[{"title","factIds","rehook"}],"payoff"}.`
  return ask<Outline>('outline:0', 'outline', { system: SYSTEM, prompt, maxTokens: 2000, jsonSchema: SCHEMAS.outline })
}

const beatKind = (b?: string) => (b ?? '').split(':')[0]
export function checkStructure(sentences: ScriptSentence[], table: FactsTable, format: Format): StructureReport {
  const w: { rule: string; message: string }[] = []; const chapters = new Set(sentences.map((s) => /^ch:(\d+)/.exec(s.beat ?? '')?.[1]).filter(Boolean)).size
  const rehooks = sentences.filter((s) => beatKind(s.beat) === 'rehook').length; const hasPromise = sentences.some((s) => beatKind(s.beat) === 'promise'); const hasPayoff = sentences.some((s) => beatKind(s.beat) === 'payoff')
  // structural beats (promise, re-hooks, payoff) are framing by design; padding is framing OUTSIDE them
  const framing = sentences.filter((s) => s.kind === 'framing' && !['promise', 'rehook', 'payoff'].includes(beatKind(s.beat))).length; const framingShare = sentences.length ? framing / sentences.length : 0
  const used = new Set(sentences.flatMap((s) => s.factIds)); const usableIds = table.facts.filter(usable).map((f) => f.id)
  if (!sentences.some((s) => beatKind(s.beat) === 'hook')) w.push({ rule: 'no_hook', message: 'No sentence is marked as the hook.' })
  if (!hasPromise) w.push({ rule: 'no_promise', message: 'There is no opening promise.' })
  if (!hasPayoff) w.push({ rule: 'no_payoff', message: 'There is no payoff that delivers the promise.' })
  if (format === 'long') {
    if (chapters < 2) w.push({ rule: 'few_chapters', message: `Long form has ${chapters} chapter(s); with enough material it needs at least 2, or should be a Short.` })
    if (chapters > 1 && rehooks < chapters - 1) w.push({ rule: 'missing_rehook', message: `${chapters} chapters need ${chapters - 1} re-hooks between them; found ${rehooks}.` })
  }
  if (framingShare > 0.4) w.push({ rule: 'padding', message: `${Math.round(framingShare * 100)}% of the sentences are filler with no fact and no structural job. Cut them: length follows the confirmed material.` })
  if (usableIds.length && sentences.length > usableIds.length * 3) w.push({ rule: 'padding', message: `${sentences.length} sentences for ${usableIds.length} usable facts looks padded.` })
  return { warnings: w, chapters, rehooks, hasPromise, hasPayoff, framingShare, usableFacts: usableIds.length, usedFacts: usableIds.filter((id) => used.has(id)).length }
}

/** Long form: the opening's problems (not first, greeting, not verified) join the structure warnings, and the moment it was built on is recorded. */
function withHook(r: StructureReport, sentences: ScriptSentence[], table: FactsTable, format: Format, moment?: { factId: string; score: number; why: string[] }): StructureReport {
  if (format !== 'long') return r
  return { ...r, warnings: [...r.warnings, ...hookProblems(sentences, table).map((h) => ({ rule: h.rule, message: h.message }))], hookMoment: moment }
}
export const applyHook = (sentences: ScriptSentence[], hook: { text: string; factIds: string[] }): ScriptSentence[] => {
  const i = sentences.findIndex((s) => beatKind(s.beat) === 'hook'); const rest = sentences.filter((s) => beatKind(s.beat) !== 'hook')
  const h: ScriptSentence = { text: hook.text, factIds: hook.factIds, kind: 'claim', beat: 'hook' }
  return i < 0 ? [h, ...rest] : [...rest.slice(0, i), h, ...rest.slice(i)]
}
/** Does every fact a title leans on appear in the script? A title the script does not deliver is flagged. */
export const titleDelivered = (title: { factIds: string[] }, sentences: ScriptSentence[]) => title.factIds.every((id) => sentences.some((s) => s.factIds.includes(id)))

export async function generateScript(ask: Ask1, table: FactsTable, niche: NicheProfile, format: Format, outline: Outline, opts: { maxRepairs?: number; onRound?: (r: number, check: CheckResult) => void; /** long form: the opening, already checked, that the script must start with */ hook?: { text: string; factIds: string[] } } = {}) {
  const ids = new Set(table.facts.filter(usable).map((f) => f.id))
  const base = `TASK: script\n${rulesFor(niche)}\n\nFACTS\n${factBrief(table)}\n\nTopic: ${table.topic}\nFormat: ${format}\n\nOUTLINE\nPromise: ${outline.promise}\n${outline.chapters.map((c, i) => `Chapter ${i + 1}: ${c.title} (facts ${c.factIds.join(', ')}). Re-hook: ${c.rehook}`).join('\n')}\nPayoff: ${outline.payoff}\n\n${opts.hook ? `The script OPENS with this exact hook as its first sentence (beat "hook", facts ${opts.hook.factIds.join(', ')}): "${opts.hook.text}"\nDo not repeat it later; the promise comes right after it.\n\n` : ''}Write the script as sentences. Each sentence: {"text","factIds","kind":"claim"|"framing","beat"}. Beats: "hook" (first 15 seconds), "promise", "ch:1", "ch:2"..., "rehook:1" between chapters, "payoff". Framing sentences carry no number, date or quote. Do not pad; no sentence without a purpose. JSON {"sentences":[...]}.`
  let sentences = (await ask<{ sentences: ScriptSentence[] }>('script:0', 'script', { system: SYSTEM, prompt: base, maxTokens: 4000, jsonSchema: SCHEMAS.script })).sentences
  let check = checkScript(sentences, table, { safety: niche.safetyProfile }); let repairs = 0; opts.onRound?.(0, check)
  while (!check.ok && repairs < (opts.maxRepairs ?? 3)) {
    repairs++
    const list = check.errors.map((e) => `- sentence ${e.sentence} (${e.rule}): ${e.message}`).join('\n')
    sentences = (await ask<{ sentences: ScriptSentence[] }>(`script:${repairs}`, 'script', { system: SYSTEM, prompt: `${base}\n\nYOUR PREVIOUS SCRIPT\n${sentences.map((s, i) => `${i + 1}. [${s.beat ?? ''}] (${s.factIds.join(',')}) ${s.text}`).join('\n')}\n\nIt was REJECTED by the fact check. Fix every problem (rewrite or remove the sentence; never invent a fact) and return the whole script again:\n${list}`, maxTokens: 4000, jsonSchema: SCHEMAS.script })).sentences
    check = checkScript(sentences, table, { safety: niche.safetyProfile }); opts.onRound?.(repairs, check)
  }
  void ids
  if (opts.hook) { const opened = openOnHook(sentences, opts.hook); const c2 = checkScript(opened, table, { safety: niche.safetyProfile }); if (c2.ok || (!check.ok && c2.errors.length <= check.errors.length)) sentences = opened }
  const cap = (x: ScriptSentence) => ({ ...x, text: x.text.replace(/^(\s*)([a-z])/, (_m, sp: string, c: string) => sp + c.toUpperCase()) })
  sentences = sentences.map(cap); check = checkScript(sentences, table, { safety: niche.safetyProfile })
  return { sentences, check, repairs }
}

/** The whole Phase 4 generation. Manual mode / exhausted providers throw ManualInputRequired (resume by calling again with the same cache). */
export async function buildScript(ask: Ask1, table: FactsTable, niche: NicheProfile, format: Format = 'long'): Promise<ScriptDraft> {
  const packaging = await generatePackaging(ask, table, niche, format)
  const outline = await generateOutline(ask, table, niche, format)
  const picked = format === 'long' ? pickHook(packaging.hooks, table) : null
  const { sentences, check, repairs } = await generateScript(ask, table, niche, format, outline, { hook: picked?.hook })
  const used = new Set(sentences.flatMap((s) => s.factIds))
  return { format, packaging, outline, sentences, check, structure: withHook(checkStructure(sentences, table, format), sentences, table, format, picked?.moment), repairs, unusedFacts: table.facts.filter(usable).map((f) => f.id).filter((id) => !used.has(id)) }
}

/** Which facts support each paragraph (a paragraph = one beat: hook, promise, each chapter, re-hook, payoff). For the approval screen. */
export function supportByParagraph(sentences: ScriptSentence[], table: FactsTable) {
  const byId = new Map(table.facts.map((f) => [f.id, f])); const out: { beat: string; sentences: number[]; facts: Fact[] }[] = []
  sentences.forEach((s, i) => {
    const beat = s.beat ?? 'body'; let g = out[out.length - 1]
    if (!g || g.beat !== beat) { g = { beat, sentences: [], facts: [] }; out.push(g) }
    g.sentences.push(i); for (const id of s.factIds) { const f = byId.get(id); if (f && !g.facts.includes(f)) g.facts.push(f) }
  })
  return out
}
