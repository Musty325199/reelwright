import { describe, it, expect } from 'vitest'
import { sameValue, scanValues } from '../src/values'
import { includesLiteral, numbersIn } from '../src/text'
import { parseModelJson } from '../src/schemas'
import { findMeasureDisputes } from '../src/research'

const date = (t: string) => scanValues(t).find((f) => f.value.t === 'date')!.value
const src = (id: string) => ({ id, url: `https://${id}.example/`, domain: `${id}.example`, tier: 'unrated', group: id }) as never

describe('found by the live true-crime run', () => {
  it('a day range is one date that covers its days, so it does not clash with a single day inside it', () => {
    expect(sameValue(date('15–16 February 2003'), date('February 15, 2003'))).toBe(true)
    expect(sameValue(date('February 15–16, 2003'), date('February 16, 2003'))).toBe(true)
    expect(sameValue(date('15 to 16 February 2003'), date('February 2003'))).toBe(true)
    expect(sameValue(date('15–16 February 2003'), date('February 17, 2003'))).toBe(false)
  })
  it('number tokens drop trailing commas ("February 15, 2003" gives 15, not "15,")', () => { expect(numbersIn('February 15, 2003')).toEqual(['15', '2003']) })
  it('quote matching ignores footnote markers and non-breaking hyphens, and nothing else', () => {
    expect(includesLiteral('break open 109 [ 6 ] [ a ] of the 189 safe deposit boxes', 'break open 109 of the 189 safe deposit boxes')).toBe(true)
    expect(includesLiteral('the 160 safe\u2011deposit boxes', 'the 160 safe-deposit boxes')).toBe(true)
    expect(includesLiteral('break open 109 of the 189 boxes', 'break open 119 of the 189 boxes')).toBe(false)
  })
  it('two non-low sources giving different box counts are a dispute; the same count is not', () => {
    const cand = (id: string, quote: string, anchor: string) => ({ src: src(id), c: { claim: 'Thieves opened boxes at the Antwerp Diamond Center', anchors: [anchor], quote } })
    const d = findMeasureDisputes([cand('a', 'the vault held 189 safe deposit boxes at the Antwerp Diamond Center', '189'), cand('b', 'the vault held 160 safe deposit boxes at the Antwerp Diamond Center', '160')], [])
    expect(d).toHaveLength(1); expect(d[0].metric).toBe('boxes in the vault')
    const same = findMeasureDisputes([cand('a', 'the vault held 160 safe deposit boxes at the Antwerp Diamond Center', '160'), cand('b', 'the vault held 160 safe deposit boxes at the Antwerp Diamond Center', '160')], [])
    expect(same).toHaveLength(0)
  })
  it('model legal-status synonyms are mapped, extra fields stripped, wrong shapes stay invalid', () => {
    const ok = parseModelJson<{ people: { legalStatus: string }[] }>(JSON.stringify({ claims: [{ claim: 'Something happened', anchors: ['1'], quote: 'Something happened in 1', sourceId: 'S1', extra: 1 }], people: [{ name: 'A B', role: 'r', legalStatus: 'Accused', quote: 'A B was accused', note: 'n' }, { name: 'C D', role: 'r', legalStatus: 'weird', quote: 'C D did a thing' }] }), 'claims')
    expect(ok.ok).toBe(true); if (ok.ok) expect(ok.value!.people.map((p) => p.legalStatus)).toEqual(['charged', 'unknown'])
    expect(parseModelJson('{}', 'claims').ok).toBe(false)
    expect(parseModelJson('{"claims":[],"extra":1}', 'claims').ok).toBe(false)
  })
})

import { isWikipediaCopy, wikipediaTitle, classifySource } from '../src/sources'
import { disputeSides, nameFor, BLOCKED_HOSTS, type Source, type Dispute } from '../src/research'
import { checkScript, isMediaFact } from '../src/scriptcheck'

const mkSrc = (o: Partial<Source>): Source => ({ id: 'S1', url: 'https://x.example/', text: '', kind: 'page', domain: 'x.example', group: 'G1', tier: 'unrated', tierReason: '', counts: true, ...o })
describe('sourcing rules for the spoken script', () => {
  it('Wikipedia and its copies are recognised; a blog is not', () => {
    expect(isWikipediaCopy('https://en.wikipedia.org/wiki/Antwerp_diamond_heist', '')).toBe(true)
    expect(isWikipediaCopy('https://www.wikiwand.com/en/Antwerp_diamond_heist', '')).toBe(true)
    expect(isWikipediaCopy('https://wiki.ax-h.com/content/wikipedia_en_all_maxi_2026-08/Antwerp_diamond_heist', '')).toBe(true)
    expect(isWikipediaCopy('https://reddotcase.com/antwerp-diamond-heist', 'A long blog post about the heist.')).toBe(false)
    expect(wikipediaTitle('https://www.wikiwand.com/en/Antwerp_diamond_heist')).toBe('Antwerp_diamond_heist'); expect(wikipediaTitle('https://reddotcase.com/antwerp-diamond-heist')).toBeNull()
  })
  it('only primary sources, major outlets and Wikipedia are named; everything else is "reports"', () => {
    expect(nameFor(mkSrc({ domain: 'reuters.com', tier: 'major' }))).toBe('reuters.com'); expect(nameFor(mkSrc({ domain: 'ax-h.com', tier: 'reference', wiki: true }))).toBe('Wikipedia')
    expect(nameFor(mkSrc({ domain: 'reddotcase.com', tier: 'unrated' }))).toBe('reports'); expect(nameFor(mkSrc({ domain: 'facebook.com', tier: 'low' }))).toBe('reports')
  })
  it('social sites are never fetched', () => { for (const h of ['facebook.com', 'instagram.com', 'x.com', 'tiktok.com', 'youtube.com']) expect(BLOCKED_HOSTS.test(h)).toBe(true); expect(BLOCKED_HOSTS.test('reuters.com')).toBe(false) })
  it('a "sources differ" sentence lists at most two values, each from a counted source, best supported first', () => {
    const side = (display: string, tier: 'unrated' | 'low' | 'major', n: number, name?: string) => ({ name, display, anchors: [display], url: 'u', quote: 'q', sources: Array.from({ length: n }, (_, i) => ({ id: `S${display}${i}`, url: 'u', domain: `d${display}${i}.example`, tier })) })
    const d: Dispute = { topic: 't', metric: 'm', entity: '', period: '', values: [side('189', 'unrated', 2), side('109', 'low', 3), side('160', 'unrated', 3), side('123', 'unrated', 1)] }
    const sd = disputeSides(d); expect(sd.map((x) => x.side.display)).toEqual(['160', '189']); expect(sd.map((x) => x.name)).toEqual(['one report', 'another report'])
  })
  it('a sentence may not name an unrated site; "according to reports" is the wording for one-source blog facts; a later film belongs in the last chapter only', () => {
    const f = (id: string, claim: string, by: string): never => ({ id, claim, anchors: [claim.split(' ')[0]], quote: claim, sourceId: 'S1', url: 'https://blog.example/x', reportedBy: by, status: 'single_source', support: [], issues: [], topic: '' }) as never
    const table = { topic: 'Heist', fixture: false, sources: [mkSrc({ domain: 'blog.example' })], facts: [f('F1', 'The vault was opened at night', 'reports'), f('F2', 'Netflix released a documentary about the heist in 2025', 'reports')], people: [], rejected: [], fetchFailures: [], disputes: [], risks: [] } as never
    const ok = checkScript([{ text: 'According to reports, the vault was opened at night.', factIds: ['F1'], kind: 'claim', beat: 'ch:1' }, { text: 'A later chapter.', factIds: [], kind: 'framing', beat: 'ch:2' }], table)
    expect(ok.errors.map((e) => e.rule)).toEqual([])
    const named = checkScript([{ text: 'Reported by blog.example, the vault was opened at night.', factIds: ['F1'], kind: 'claim', beat: 'ch:1' }], table); expect(named.errors.map((e) => e.rule)).toContain('source_not_nameable')
    const unnamed = checkScript([{ text: 'The vault was opened at night.', factIds: ['F1'], kind: 'claim', beat: 'ch:1' }], table); expect(unnamed.errors.map((e) => e.rule)).toContain('single_source_wording')
    expect(isMediaFact({ claim: 'Netflix released a documentary about the heist in 2025' })).toBe(true); expect(isMediaFact({ claim: 'Thieves released the alarm' })).toBe(false)
    const mid = checkScript([{ text: 'According to reports, Netflix released a documentary about the heist in 2025.', factIds: ['F2'], kind: 'claim', beat: 'ch:1' }, { text: 'A later chapter.', factIds: [], kind: 'framing', beat: 'ch:2' }], table); expect(mid.errors.map((e) => e.rule)).toContain('off_topic_in_chapter')
    const end = checkScript([{ text: 'According to reports, Netflix released a documentary about the heist in 2025.', factIds: ['F2'], kind: 'claim', beat: 'ch:2' }, { text: 'An earlier chapter.', factIds: [], kind: 'framing', beat: 'ch:1' }], table); expect(end.errors.map((e) => e.rule)).not.toContain('off_topic_in_chapter')
  })
})
void classifySource

import { pageFocus } from '../src/sources'
describe('page focus gate', () => {
  const topic = 'The 2003 Antwerp Diamond Centre heist and the conviction of Leonardo Notarbartolo'
  it('a page about the heist is about it; a page that mentions it once is loose', () => {
    expect(pageFocus(topic, 'The Antwerp diamond heist', 'In 2003 thieves broke into the Antwerp Diamond Centre. Notarbartolo led them. '.repeat(6)).about).toBe(true)
    expect(pageFocus(topic, 'Brussels airport diamond heist', 'Thieves stole diamonds at Brussels airport. A diamond heist at the airport. '.repeat(10) + ' Antwerp is where diamonds are traded.').about).toBe(false)
  })
})
