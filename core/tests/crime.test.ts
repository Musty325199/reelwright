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
    expect(d).toHaveLength(1); expect(d[0].metric).toBe('boxes')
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
