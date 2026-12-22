import { describe, expect, it } from 'vitest'
import { judgeStatus, documentName, usable, factBrief, checkScript, type Fact, type FactsTable } from '../src'
import { readFileSync } from 'node:fs'

const page = (tier: 'primary' | 'major' | 'reference' | 'unrated' | 'low', over: object = {}) => ({ kind: 'page' as const, tier, counts: true, thin: false, loose: false, ...over })

describe('"stated in a primary document": judgeStatus', () => {
  it('F1 a fact whose quote is in ONE primary page gets the new status, not "confirmed"', () => expect(judgeStatus(page('primary'), 1, false)).toBe('primary_document'))
  it('F2 two independent origins is still "confirmed", primary or not', () => { expect(judgeStatus(page('primary'), 2, false)).toBe('confirmed'); expect(judgeStatus(page('major'), 2, false)).toBe('confirmed') })
  it('F3 a low-quality-only fact never gets it', () => { expect(judgeStatus(page('low', { counts: false }), 0, true)).toBe('low_quality'); expect(judgeStatus(page('low'), 1, false)).toBe('single_source') })
  it('F4 an unrated page never gets it', () => expect(judgeStatus(page('unrated'), 1, false)).toBe('single_source'))
  it('F5 a major outlet or reference page on its own stays single_source', () => { expect(judgeStatus(page('major'), 1, false)).toBe('single_source'); expect(judgeStatus(page('reference'), 1, false)).toBe('single_source') })
  it('F6 a primary page that is a snippet, thin or only loosely related does not get it', () => { expect(judgeStatus({ ...page('primary'), kind: 'snippet' }, 1, false)).toBe('unverified'); expect(judgeStatus(page('primary', { thin: true }), 1, false)).toBe('single_source'); expect(judgeStatus(page('primary', { loose: true }), 1, false)).toBe('single_source'); expect(judgeStatus(page('primary', { counts: false }), 1, false)).toBe('single_source') })
})
describe('naming the document', () => {
  it.each([
    ['D1', 'https://www.ftc.gov/system/files/documents/cases/x_order_final.pdf', 'the FTC order'], ['D2', 'https://www.ftc.gov/news-events/news/press-releases/2021/10/x', 'the FTC press release'],
    ['D3', 'https://www.sec.gov/Archives/edgar/data/1/2/f10k.htm', 'an SEC filing'], ['D4', 'https://www.sec.gov/enforcement-litigation/litigation-releases/lr-1', 'the SEC litigation release'],
    ['D5', 'https://www.justice.gov/criminal/criminal-vns/case/x', 'the Department of Justice case page'],
  ])('%s', (_l, url, want) => expect(documentName({ url, domain: new URL(url).hostname })).toBe(want))
})
describe('script rules', () => {
  const fact = (status: Fact['status'], extra: Partial<Fact> = {}): Fact => ({ id: 'F1', claim: 'The order was entered on October 5, 2021.', anchors: ['October 5, 2021'], quote: 'The order was entered on October 5, 2021.', sourceId: 'S1', url: 'https://www.ftc.gov/x', reportedBy: 'the FTC order', status, support: [], issues: [], tier: 'primary', document: 'the FTC order', ...extra }) as Fact
  const table = (f: Fact): FactsTable => ({ topic: 't', fixture: false, sources: [], facts: [f], people: [], rejected: [], fetchFailures: [], disputes: [], risks: [] })
  it('S1 the model is offered the fact and told it may say "according to the FTC order"', () => { const f = fact('primary_document'); expect(usable(f)).toBe(true); expect(factBrief(table(f))).toMatch(/STATED IN A PRIMARY DOCUMENT.*according to the FTC order/) })
  it('S2 a single-source fact from a non-primary page still needs "reported by X"', () => { const f = fact('single_source', { reportedBy: 'CNBC', document: undefined }); expect(factBrief(table(f))).toMatch(/must be worded "reported by CNBC"/) })
  it('S3 a primary-document fact needs no "reported by" and passes the check', () => { const f = fact('primary_document'); const r = checkScript([{ text: 'According to the FTC order, the order was entered on October 5, 2021.', factIds: ['F1'], kind: 'claim' }], table(f), {}); expect(r.errors.filter((e) => e.rule === 'single_source_wording')).toEqual([]) })
})
describe('a primary fact contradicted by another page stays a blocking dispute (saved MoviePass run)', () => {
  const run = JSON.parse(readFileSync(new URL('../../app/src/data/moviepass.json', import.meta.url), 'utf8')).table as FactsTable
  it('X1 the Helios majority-interest date is disputed, both exact quotes kept, neither picked', () => {
    const d = run.disputes.find((x) => /sale date|majority|interest/i.test(x.topic))!; expect(d.blocking).toBe(true)
    expect(d.values.map((v) => v.quote).join(' | ')).toContain('On December 11, 2017, the Company acquired a majority interest in MoviePass Inc.'); expect(d.values.map((v) => v.quote).join(' | ')).toContain('acquired a controlling interest in August 2017')
    const facts = run.facts.filter((f) => f.status === 'disputed'); expect(facts.length).toBeGreaterThanOrEqual(2); expect(facts.every((f) => f.dispute === d.topic)).toBe(true)
  })
  it('X2 no fact is both disputed and primary_document', () => expect(run.facts.filter((f) => f.status === 'disputed' && f.document)).toEqual([]))
  it('X3 every primary_document fact sits on a primary-tier page and "confirmed" still has 2 origins', () => {
    for (const f of run.facts.filter((x) => x.status === 'primary_document')) expect(run.sources.find((s) => s.id === f.sourceId)!.tier).toBe('primary')
    for (const f of run.facts.filter((x) => x.status === 'confirmed')) expect(new Set(f.support.filter((s) => s.counts).map((s) => s.group)).size).toBeGreaterThanOrEqual(2)
  })
})

import { subjectCheck, sentenceAround, wordingProblem, isMetadata, filingCompany, shortCompany, classifyDoc, titleBlock, thumbnailProblems } from '../src'
describe('1. subject-in-quote check (SU = labelled fixtures)', () => {
  const page = 'Under the order, Helios and Matheson Analytics, Inc. and MoviePass, Inc. agreed to stop. The FTC says that Helios acquired more than 90 percent of the company by April 2018. Other text follows.'
  const quote = 'more than 90 percent of the company by April 2018.'
  it('SU1 the saved example: claim names Helios and MoviePass, the quote does not and neither does its sentence -> refused', () => {
    const r = subjectCheck('Helios and Matheson Analytics acquired more than 90 percent of MoviePass by April 2018.', ['90 percent', 'April 2018'], quote, 'It says the buyer got more than 90 percent of the company by April 2018.')
    expect(r.ok).toBe(false); expect(r.missing).toEqual(expect.arrayContaining(['Helios', 'MoviePass']))
  })
  it('SU2 the same claim passes when the SAME PAGE SENTENCE names Helios, but MoviePass must also be there', () => {
    const s = sentenceAround(page, quote); expect(s).toContain('Helios acquired')
    expect(subjectCheck('Helios acquired more than 90 percent of the company by April 2018.', ['90 percent', 'April 2018'], quote, s).ok).toBe(true)
    expect(subjectCheck('Helios acquired more than 90 percent of MoviePass by April 2018.', ['90 percent', 'April 2018'], quote, s).missing).toEqual(['MoviePass'])
  })
  it('SU3 a number or date in the claim that the quote and sentence lack is refused', () => expect(subjectCheck('The company paid $5 million in 2019.', ['$5 million', '2019'], 'The company paid $5 million.', 'The company paid $5 million.').missing).toEqual(['2019']))
  it('SU4 a quote that names everything passes; FTC = Federal Trade Commission', () => {
    expect(subjectCheck('MoviePass Films LLC was formed on May 15, 2018.', ['May 15, 2018'], 'MoviePass Films LLC was formed on May 15, 2018', '').ok).toBe(true)
    expect(subjectCheck('The FTC gave final approval to a settlement.', [], 'The Federal Trade Commission has given final approval to a settlement', '').ok).toBe(true)
  })
  it('SU5 sentence-opening words and months are not names', () => expect(subjectCheck('In April 2018, the company acquired the brand.', ['April 2018'], 'In April 2018, the Company acquired the brand', '').ok).toBe(true))
  it('SU6 the quote is still literal: the literal-quote rule is untouched (a claim never makes a quote pass)', () => expect(subjectCheck('Helios sold it.', [], 'It was sold.', 'It was sold.').ok).toBe(false))
})

describe('2. wording by document type (W = labelled fixtures)', () => {
  const filing = { status: 'primary_document', docKind: 'company_filing' as const, docIssuer: 'Helios and Matheson Analytics Inc.', docIssuerShort: 'Helios' }
  const agency = { status: 'primary_document', docKind: 'agency' as const, docAgency: 'the FTC', docAllegation: true }
  const agencyPlain = { status: 'primary_document', docKind: 'agency' as const, docAgency: 'the FTC', docAllegation: false }
  const court = { status: 'primary_document', docKind: 'court_outcome' as const, docDate: 'January 7, 2025', pendingSentence: true }
  it('W1 company filing: "according to Helios\'s own SEC filing" passes', () => expect(wordingProblem(filing, "According to Helios's own SEC filing, it acquired the Moviefone brand in April 2018.")).toBeNull())
  it('W2 company filing: "according to the SEC" is rejected, and so is a bare statement', () => {
    expect(wordingProblem(filing, 'According to the SEC, Helios acquired the Moviefone brand in April 2018.')).toMatch(/Never "according to the SEC"/)
    expect(wordingProblem(filing, 'Helios acquired the Moviefone brand in April 2018.')).not.toBeNull()
    expect(wordingProblem(filing, 'According to an SEC filing, Helios acquired the brand.')).not.toBeNull()
  })
  it('W3 agency allegation: "the FTC alleged" passes; plain fact and "according to the FTC" are rejected', () => {
    expect(wordingProblem(agency, 'The FTC alleged that MoviePass limited usage.')).toBeNull()
    expect(wordingProblem(agency, 'MoviePass limited usage.')).not.toBeNull()
    expect(wordingProblem(agency, 'According to the FTC, MoviePass limited usage.')).toMatch(/allegation/)
  })
  it('W4 agency statement that is not an allegation: names the agency and attributes', () => {
    expect(wordingProblem(agencyPlain, 'According to the FTC, the settlement was approved.')).toBeNull()
    expect(wordingProblem(agencyPlain, 'The settlement was approved.')).not.toBeNull()
    expect(wordingProblem(agencyPlain, 'According to the SEC, the settlement was approved.')).not.toBeNull()
  })
  it('W5 court outcome: plain, dated, and "not yet sentenced" kept', () => {
    expect(wordingProblem(court, 'Theodore Farnsworth pleaded guilty on January 7, 2025 and has not yet been sentenced.')).toBeNull()
    expect(wordingProblem(court, 'Theodore Farnsworth allegedly pleaded guilty on January 7, 2025, not yet sentenced.')).toMatch(/not as an allegation/)
    expect(wordingProblem(court, 'Theodore Farnsworth pleaded guilty, not yet sentenced.')).toMatch(/date/)
    expect(wordingProblem(court, 'Theodore Farnsworth pleaded guilty on January 7, 2025.')).toMatch(/not yet sentenced/)
  })
  it('W6 checkScript rejects the wrong wording for the type, citing the fact', () => {
    const f = (extra: Partial<Fact>): Fact => ({ id: 'F1', claim: 'Helios acquired the Moviefone brand in April 2018.', anchors: ['April 2018'], quote: 'In April 2018, the Company acquired the Moviefone brand', sourceId: 'S1', url: 'https://www.sec.gov/Archives/edgar/data/1/2/x.htm', reportedBy: 'an SEC filing', status: 'primary_document', support: [], issues: [], tier: 'primary', document: 'an SEC filing', ...extra }) as Fact
    const t = (x: Fact): FactsTable => ({ topic: 'Helios', fixture: false, sources: [], facts: [x], people: [], rejected: [], fetchFailures: [], disputes: [], risks: [] })
    const fa = f({ docKind: 'company_filing', docIssuer: 'Helios and Matheson Analytics Inc.', docIssuerShort: 'Helios', speakAs: "according to Helios's own SEC filing" })
    const bad = checkScript([{ text: 'According to the SEC, Helios acquired the Moviefone brand in April 2018.', factIds: ['F1'], kind: 'claim' }], t(fa), {})
    expect(bad.errors.map((e) => e.rule)).toContain('document_wording')
    const good = checkScript([{ text: "According to Helios's own SEC filing, it acquired the Moviefone brand in April 2018.", factIds: ['F1'], kind: 'claim' }], t(fa), {})
    expect(good.errors.map((e) => e.rule)).not.toContain('document_wording')
  })
  it('W7 the wording is stored with the fact and shown to the script writer', () => {
    const d = classifyDoc({ url: 'https://www.sec.gov/Archives/edgar/data/1/2/x.htm', domain: 'sec.gov', text: 'FORM 10-K For the year 2017 HELIOS AND MATHESON ANALYTICS INC. (Exact name of registrant as specified in its charter)' }, 'x', 'y', 'y', [])!
    expect(d).toMatchObject({ kind: 'company_filing', issuer: 'Helios and Matheson Analytics Inc.', issuerShort: 'Helios', speakAs: "according to Helios's own SEC filing" })
    expect(classifyDoc({ url: 'https://www.ftc.gov/x', domain: 'ftc.gov', text: '' }, 'MoviePass deceived subscribers.', 'The FTC alleges that MoviePass deceived subscribers', '', [])).toMatchObject({ kind: 'agency', allegation: true, speakAs: 'the FTC alleged' })
    expect(classifyDoc({ url: 'https://www.justice.gov/x', domain: 'justice.gov', text: '' }, 'Farnsworth pleaded guilty on January 7, 2025.', 'pled guilty', 'x', ['January 7, 2025'])).toMatchObject({ kind: 'court_outcome', date: 'January 7, 2025' })
    expect(shortCompany('Acme Corp.')).toBe('Acme'); expect(filingCompany('no cover page here')).toBeUndefined()
  })
})

describe('3. metadata facts', () => {
  it.each([
    ['M1', 'The litigation release was issued on January 2, 2025.', true], ['M2', 'The 10-K was filed on March 1, 2018.', true], ['M3', 'The press release was published on June 3, 2021.', true], ['M4', 'The notification was signed on March 18, 2019.', true],
    ['M5', 'A consent judgment was entered against Theodore J. Farnsworth on December 23, 2024.', false], ['M6', 'The company filed for bankruptcy on January 28, 2020.', false], ['M7', 'The complaint was filed on September 26, 2022.', false], ['M8', 'Theodore Farnsworth pleaded guilty on January 7, 2025.', false],
  ])('%s', (_l, claim, want) => expect(isMetadata(claim as string)).toBe(want))
  it('M9 a metadata fact is never offered to the script and is rejected if cited', () => {
    const f = { id: 'F1', claim: 'The litigation release was issued on January 2, 2025.', anchors: ['January 2, 2025'], quote: 'January 2, 2025', sourceId: 'S1', url: 'https://www.sec.gov/x', reportedBy: 'the SEC', status: 'primary_document', support: [], issues: [], tier: 'primary', metadata: true } as Fact
    const t: FactsTable = { topic: 't', fixture: false, sources: [], facts: [f], people: [], rejected: [], fetchFailures: [], disputes: [], risks: [] }
    expect(usable(f)).toBe(false); expect(factBrief(t)).not.toContain('F1')
    expect(checkScript([{ text: 'The release was issued on January 2, 2025.', factIds: ['F1'], kind: 'claim' }], t, {}).errors.map((e) => e.rule)).toContain('metadata_fact')
  })
})

describe('4. titles and thumbnails', () => {
  const base = { sourceId: 'S1', url: 'https://x', reportedBy: 'x', support: [], issues: [], tier: 'primary', anchors: [], quote: '' }
  const mk = (extra: Partial<Fact>): Fact => ({ id: 'F1', claim: 'c', status: 'confirmed', ...base, ...extra }) as Fact
  it('T1 confirmed facts may be used; allegation or metadata may not, even when confirmed', () => {
    expect(titleBlock(mk({}))).toBeNull(); expect(titleBlock(mk({ allegation: true }))).toMatch(/allegation/); expect(titleBlock(mk({ metadata: true }))).toMatch(/issued or filed/)
  })
  it('T2 Official-document facts only when they are court outcomes', () => {
    expect(titleBlock(mk({ status: 'primary_document', docKind: 'court_outcome' }))).toBeNull()
    expect(titleBlock(mk({ status: 'primary_document', docKind: 'company_filing' }))).toMatch(/company's own claim/)
    expect(titleBlock(mk({ status: 'primary_document', docKind: 'agency' }))).toMatch(/agency's claim/)
    expect(titleBlock(mk({ status: 'primary_document', docKind: 'agency', docAllegation: true }))).toMatch(/allegation/)
    expect(titleBlock(mk({ status: 'single_source' }))).toMatch(/only on confirmed/)
  })
  it('T3 the thumbnail check applies the same rule', () => {
    const f1 = mk({ id: 'F1', claim: 'Farnsworth pleaded guilty in 2025.', anchors: ['2025'], quote: 'pled guilty in 2025', status: 'primary_document', docKind: 'court_outcome' })
    const f2 = mk({ id: 'F2', claim: 'The FTC alleged deception.', anchors: [], quote: 'alleges', status: 'primary_document', docKind: 'agency', docAllegation: true, allegation: true })
    const t: FactsTable = { topic: 'MoviePass', fixture: false, sources: [], facts: [f1, f2], people: [], rejected: [], fetchFailures: [], disputes: [], risks: [] }
    expect(thumbnailProblems('Guilty in 2025', ['F1'], t).filter((i) => i.rule === 'title_needs_confirmed')).toEqual([])
    expect(thumbnailProblems('Deceived', ['F2'], t).map((i) => i.rule)).toContain('title_needs_confirmed')
  })
})

describe('saved MoviePass run: the three fixes hold on real data', () => {
  const run = JSON.parse(readFileSync(new URL('../../app/src/data/moviepass.json', import.meta.url), 'utf8')).table as FactsTable
  it('R1 every Official-document fact carries its document type and stored wording', () => {
    for (const f of run.facts.filter((x) => x.status === 'primary_document')) { expect(f.docKind, f.id).toBeTruthy(); expect(f.speakAs, f.id).toBeTruthy() }
    for (const f of run.facts.filter((x) => x.status === 'primary_document' && x.docKind === 'company_filing')) expect(f.speakAs).toBe("according to Helios's own SEC filing")
  })
  it('R2 the Helios-subject claim (F11) lost the status with the reason, and stays single-source', () => {
    const f = run.facts.find((x) => /acquired more than 90 percent of MoviePass/.test(x.claim))!; expect(f.status).toBe('single_source'); expect(f.notOfficial).toMatch(/^subject not in quote/)
  })
  it('R3 metadata facts are flagged and not offered to the script', () => {
    const m = run.facts.filter((x) => x.metadata); expect(m.length).toBeGreaterThan(0)
    for (const f of m) expect(factBrief(run)).not.toContain(`${f.id} |`)
  })
  it('R4 agency allegations are never stated plainly: every agency fact has agency wording', () => {
    for (const f of run.facts.filter((x) => x.docKind === 'agency')) expect(f.speakAs).toMatch(/^(according to|the .* alleged)/)
  })
})
