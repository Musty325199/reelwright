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
