import { describe, it, expect } from 'vitest'
import { parseAnchor, sameValue, scanValues, containsValue } from '../src/values'

/** LABELLED UNIT FIXTURES: pure strings, no network. Each block pins one normalisation rule. */
const same = (a: string, b: string) => { const x = parseAnchor(a), y = parseAnchor(b); expect(x, a).not.toBeNull(); expect(y, b).not.toBeNull(); return sameValue(x!, y!) }

describe('money normalisation', () => {
  it('"$6.75 billion", "6.751 billion dollars" and "$6,751,000,000" are one value', () => {
    expect(same('$6.75 billion', '6.751 billion dollars')).toBe(true)
    expect(same('$6.75 billion', '$6,751,000,000')).toBe(true)
    expect(same('6.751 billion dollars', '$6,751,000,000')).toBe(true)
    expect(same('$5.1 billion', '5.102 billion dollars')).toBe(true)
  })
  it('does NOT merge values that truly differ', () => {
    expect(same('$6.24 billion', '$5.1 billion')).toBe(false)
    expect(same('$480,000', '$500,000')).toBe(false)
    expect(same('$527 million', '$500 million')).toBe(false)
    expect(same('$6.75 billion', '$6.18 billion')).toBe(false)
    expect(same('$500', '$480')).toBe(false) // trailing zeros in a short number are not rounding
  })
  it('different currencies never match', () => { expect(same('$5 billion', '€5 billion')).toBe(false) })
  it('"3 billion dollar" reads as 3 billion USD', () => { const v = parseAnchor('3 billion dollar')!; expect(v.t).toBe('money'); expect((v as { v: number }).v).toBe(3e9) })
})
describe('date and percentage normalisation', () => {
  it('the same day written three ways is one date', () => {
    expect(same('January 19, 2012', '19 January 2012')).toBe(true); expect(same('January 19, 2012', '2012-01-19')).toBe(true); expect(same('19th of January 2012', 'Jan 19, 2012')).toBe(true)
  })
  it('different days differ; a month-only date matches any day of that month; a year matches a date in that year', () => {
    expect(same('January 19, 2012', 'January 18, 2012')).toBe(false); expect(same('January 2012', 'January 19, 2012')).toBe(true)
    expect(same('January 2012', 'February 2012')).toBe(false); expect(same('2012', 'January 19, 2012')).toBe(true); expect(same('2011', 'January 19, 2012')).toBe(false)
  })
  it('percentages: "91%" = "91 percent", 91.4% rounds to 91% but 93% does not', () => { expect(same('91%', '91 percent')).toBe(true); expect(same('91%', '91.4%')).toBe(true); expect(same('91%', '93%')).toBe(false) })
})
describe('scanning', () => {
  it('finds every value with a position and does not read digits of a date as numbers', () => {
    const f = scanValues('On January 19, 2012 Kodak had $6.75 billion in liabilities and 17,000 employees, down 91%.')
    expect(f.map((x) => x.value.t)).toEqual(['date', 'money', 'num', 'pct'])
  })
  it('anchors that are names or phrases are not values', () => { expect(parseAnchor('Antonio Perez')).toBeNull(); expect(parseAnchor('Chapter 11')).toBeNull() })
  it('containsValue matches an equivalent written form in a page', () => {
    expect(containsValue('Its petition listed 6.751 billion dollars in liabilities.', '$6.75 billion')).toBe(true)
    expect(containsValue('Its petition listed 7.3 billion dollars in debt.', '$6.75 billion')).toBe(false)
  })
})
