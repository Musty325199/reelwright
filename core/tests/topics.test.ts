import { describe, expect, it } from 'vitest'
import { strengthOf, scoreOf, isCovered, estimateTopics, budgetWarnings, findTopics, topicPrompt, type TopicRequest } from '../src'

const hit = (url: string, title: string) => ({ url, title, snippet: title })
const T = 'Theranos blood testing fraud 2018'
describe('source-strength check (labelled fixtures)', () => {
  it('ST1 counts official documents and separate sites only from relevant, non-low-quality hits', () => {
    const s = strengthOf(T, [hit('https://www.sec.gov/litigation/theranos', 'SEC charges Theranos blood testing fraud'), hit('https://www.justice.gov/theranos', 'Theranos founder blood testing fraud indictment 2018'), hit('https://www.reuters.com/a', 'Theranos blood testing fraud explained'), hit('https://www.wsj.com/b', 'Theranos blood testing fraud, 2018'), hit('https://www.nytimes.com/c', 'Theranos blood testing fraud trial'), hit('https://www.pinterest.com/p', 'Theranos blood testing fraud pins'), hit('https://www.reuters.com/other', 'A different company sells shoes')])
    expect(s.primary).toBe(2); expect(s.origins).toBe(5); expect(s.verdict).toBe('strong'); expect(s.basis).toMatch(/pages not opened/)
  })
  it('ST2 off-topic hits count for nothing: an invented topic is "thin"', () => { const s = strengthOf('Zorblax Quantum Bakery collapse 2019', [hit('https://www.reuters.com/x', 'Stocks rise on Tuesday'), hit('https://www.sec.gov/y', 'Annual report of an unrelated firm')]); expect(s.verdict).toBe('thin'); expect(s.primary).toBe(0) })
  it('ST3 the same page twice counts once; the same outlet twice is one origin', () => {
    const s = strengthOf(T, [hit('https://www.reuters.com/a', 'Theranos blood testing fraud'), hit('https://www.reuters.com/a#x', 'Theranos blood testing fraud'), hit('https://www.reuters.com/b', 'Theranos blood testing fraud 2018')]); expect(s.hits).toBe(2); expect(s.origins).toBe(1)
  })
  it('ST4 ranking puts official documents first and thin last', () => { const strong = strengthOf(T, [hit('https://www.sec.gov/a', T), hit('https://www.justice.gov/b', T), hit('https://www.reuters.com/c', T), hit('https://www.wsj.com/d', T)]); const thin = strengthOf(T, [hit('https://www.reuters.com/c', T)]); expect(scoreOf(strong)).toBeGreaterThan(scoreOf(thin)) })
})
it('ST5 press-release wires are neither an official document nor a separate site', () => {
  const s = strengthOf(T, [hit('https://www.prnewswire.com/a', 'Theranos blood testing fraud announces'), hit('https://www.businesswire.com/b', 'Theranos blood testing fraud 2018'), hit('https://www.reuters.com/c', 'Theranos blood testing fraud')])
  expect(s.primary).toBe(0); expect(s.origins).toBe(1); expect(s.found.map((f) => f.host)).toEqual(['reuters.com'])
})
it('ST6 unrated sites and video sites are listed but not counted as separate origins', () => {
  const s = strengthOf(T, [hit('https://someblog.example/a', 'Theranos blood testing fraud'), hit('https://www.youtube.com/watch?v=1', 'Theranos blood testing fraud 2018'), hit('https://www.reuters.com/c', 'Theranos blood testing fraud')])
  expect(s.origins).toBe(1); expect(s.other).toBe(1); expect(s.found.map((f) => f.host)[0]).toBe('reuters.com'); expect(s.verdict).toBe('thin')
})
describe('covered list, cost and limits', () => {
  it('CV1 covered topics and close variants are recognised', () => { expect(isCovered('The collapse of MoviePass (2019)', ['MoviePass'])).toBeTruthy(); expect(isCovered('Theranos blood testing fraud', ['MoviePass'])).toBeUndefined(); expect(isCovered('Quibi shutdown 2020', ['Quibi'])).toBe('Quibi') })
  it('CV2 the cost is stated before running: 5 topics = 6 candidates x 2 searches = 12 searches, 1 model call', () => expect(estimateTopics(5, 12)).toEqual({ candidatesChecked: 6, searches: 12, tavilyCredits: 12, modelCalls: 1 }))
  it('CV3 a smaller cap checks fewer candidates, never more searches than the cap', () => { const e = estimateTopics(5, 5); expect(e.searches).toBeLessThanOrEqual(5) })
  it('CV4 warns before running when near a free limit, and says when usage is unknown', () => {
    expect(budgetWarnings(estimateTopics(), { tavilyUsedThisMonth: 950, modelCallsToday: 10 }).join(' ')).toMatch(/Search/); expect(budgetWarnings(estimateTopics(), { tavilyUsedThisMonth: 10, modelCallsToday: 10 })).toEqual([]); expect(budgetWarnings(estimateTopics())[0]).toMatch(/not known/)
  })
})
describe('findTopics with a stub router (no network, no key)', () => {
  const req: TopicRequest = { niche: { name: 'Business collapse', audience: 'a', tone: 't' }, channel: { name: 'Went Dark' }, covered: ['MoviePass'], count: 2, maxSearches: 6 }
  const calls: { cap: string; query: string }[] = []
  const router = { run: async (cap: string, input: { query: string }) => { calls.push({ cap, query: input.query }); const strong = /Theranos/.test(input.query); return { output: strong ? [hit('https://www.sec.gov/a', 'Theranos blood fraud'), hit('https://www.justice.gov/b', 'Theranos blood fraud'), hit('https://www.reuters.com/c', 'Theranos blood fraud'), hit('https://www.wsj.com/d', 'Theranos blood fraud')] : [hit('https://www.reuters.com/x', `${input.query}`)] } } } as never
  const ask = (async () => ({ topics: [{ title: 'MoviePass collapse 2019', story: 's s s s s s', whyFits: 'w w w w w w' }, { title: 'Quibi shutdown after six months in 2020', story: 's s s s s s', whyFits: 'w w w w w w' }, { title: 'Theranos blood fraud 2018', story: 's s s s s s', whyFits: 'w w w w w w' }, { title: 'WeWork failed IPO 2019', story: 's s s s s s', whyFits: 'w w w w w w' }] })) as never
  it('FT1 covered topics are dropped with a reason, the cap is respected, the best-sourced topic ranks first, vidIQ is off, and the searches used are reported', async () => {
    const r = await findTopics(router, ask, req)
    expect(r.dropped.find((d) => /MoviePass/.test(d.title))?.reason).toMatch(/already covered/); expect(r.candidates.map((c) => c.title)).not.toContain('MoviePass collapse 2019')
    expect(r.searchesUsed).toBeLessThanOrEqual(6); expect(calls.length).toBe(r.searchesUsed); expect(r.candidates[0].title).toMatch(/Theranos/); expect(r.candidates.length).toBeLessThanOrEqual(2)
    expect(r.vidiq).toBe('off'); expect(r.basis).toMatch(/does not predict/); expect(calls.every((c) => c.cap === 'search')).toBe(true)
  })
  it('FT2 the prompt forbids invented events and performance predictions and carries the covered list', () => { const p = topicPrompt(req, 4); expect(p).toMatch(/Do not invent/); expect(p).toMatch(/Do not predict views/); expect(p).toContain('MoviePass') })
})
