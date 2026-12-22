import { describe, expect, it } from 'vitest'
import { nearDuplicate } from '../src'

describe('near-duplicate claims: same fact, different words, merge', () => {
  it.each([
    ['M1 date range vs month-year', 'On January 28, 2020, Respondents MoviePass, Inc. and Helios and Matheson Analytics, Inc. filed voluntary petitions for relief under Chapter 7.', 'MoviePass and its parent company, Helios and Matheson Analytics, filed for Chapter 7 bankruptcy in January of 2020.'],
    ['M2 synonym phrasing, same year', 'Helios and Matheson Analytics acquired a controlling interest in MoviePass in August 2017.', 'Helios and Matheson acquired a majority stake in MoviePass in 2017.'],
    ['M3 number with different words', 'The vault was guarded by a combination lock capable of 100 million different combinations.', 'The vault door had a combination lock with over 100 million possible sequences.'],
  ])('%s', (_l, a, b) => expect(nearDuplicate(a, b).merge).toBe(true))
})
describe('different facts never merge', () => {
  it.each([
    ['N1 same company, different values', 'Respondent MoviePass is a subsidiary of Helios and Matheson Analytics, Inc., which acquired a controlling interest in August 2017.', 'On January 28, 2020, Respondents MoviePass, Inc. and Helios and Matheson Analytics, Inc. filed voluntary petitions for relief.'],
    ['N2 two people, same sentence shape', 'Theodore Farnsworth faces a maximum penalty of 20 years in prison on count one for securities fraud.', 'J. Mitchell Lowe faces a maximum penalty of five years in prison on count one for conspiracy.'],
    ['N3 same wording, different age and city', 'Theodore Farnsworth was 60 years old and lived in Miami at the time of the case details.', 'J. Mitchell Lowe was 70 years old and lived in Miami Beach at the time of the case details.'],
    ['N4 two different pleas', 'Defendant Theodore Farnsworth pled guilty to one count of securities fraud on January 7, 2025.', 'Defendant J. Mitchell Lowe pled guilty to one count of conspiracy to commit securities fraud on September 16, 2024.'],
    ['N5 opposite direction, same number', 'Shares of Helios and Matheson surged 14 percent on the day of the announcement.', 'Shares of Helios and Matheson fell 14 percent on the day of the announcement.'],
    ['N6 negation', 'The company did not restate its financial statements for 2018.', 'The company restated its financial statements for 2018.'],
    ['N7 same entity and number, different metric', 'MoviePass charged $9.95 a month for its subscription.', 'Helios and Matheson launched a $9.95 million bond sale for MoviePass.'],
  ])('%s', (_l, a, b) => expect(nearDuplicate(a, b).merge).toBe(false))
  it('a claim with an extra number the other lacks stays apart', () => expect(nearDuplicate('MoviePass enabled some 3 million customers to see one movie a day for $9.95 a month.', 'MoviePass charged $9.95 a month for a subscription to see one movie a day.').merge).toBe(false))
})

import { includesLiteral } from '../src'
describe('quote check: literal words, tolerant only of conversion artefacts', () => {
  const page = 'Fortune said he had accumulated a deficit of $55 million, according to a regulatory filing . Today the stock trades low. The new entity will be publicly traded, the company says.'
  it('Q1 accepts a stray space before punctuation in the page', () => expect(includesLiteral(page, 'accumulated a deficit of $55 million, according to a regulatory filing.')).toBe(true))
  it('Q2 accepts a quote that closes with a full stop where the page continues with a comma', () => expect(includesLiteral(page, 'The new entity will be publicly traded.')).toBe(true))
  it('Q3 still rejects rearranged words', () => expect(includesLiteral(page, 'The new entity will be traded publicly.')).toBe(false))
  it('Q4 still rejects a dropped word', () => expect(includesLiteral(page, 'accumulated a deficit of $55 million according to a filing')).toBe(false))
  it('Q5 still rejects two pieces joined across an ellipsis', () => expect(includesLiteral(page, 'accumulated a deficit of $55 million ... the stock trades low')).toBe(false))
  it('Q6 still rejects a changed number', () => expect(includesLiteral(page, 'accumulated a deficit of $65 million, according to a regulatory filing')).toBe(false))
})
