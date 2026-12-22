import { describe, expect, it } from 'vitest'
import { resolvePeople, sameName, notSubject, aboutPerson, type Source } from '../src'

const src = (id: string, url: string, tier: Source['tier'], text: string, title?: string): Source => ({ id, url, title, text, kind: 'page', domain: new URL(url).hostname, group: id, tier, counts: true } as unknown as Source)
const DOJ = src('S1', 'https://www.justice.gov/case/x', 'primary', 'Case page. On September 16, 2024, defendant J. Mitchell Lowe pled guilty to one count of conspiracy to commit securities fraud. On January 7, 2025, defendant Theodore Farnsworth pled guilty to one count of securities fraud. A federal judge will determine any sentence.', 'United States v. Farnsworth and Lowe')
const SEC = src('S2', 'https://www.sec.gov/lr/1', 'primary', 'A consent judgment was entered against Theodore J. Farnsworth on December 23, 2024. Farnsworth consented to the entry of a judgment permanently enjoining him.', 'SEC.gov | Theodore J. Farnsworth, J. Mitchell Lowe, and Khalid Itum')
const OLD = src('S3', 'https://fortune.com/2022/11/08/story', 'major', 'Farnsworth was arrested in Washington, D.C., according to court records. Lowe was charged with fraud.')
const FACT = (claim: string) => ({ claim, quote: claim, sourceId: 'S3' }) as never
const M = (name: string, role: string, quote: string, s: Source) => ({ name, role, quote, src: s })

describe('P1 name variants merge, conservatively', () => {
  it('merges nickname, initial and middle-name forms of one person', () => { expect(sameName('Ted Farnsworth', 'Theodore J. Farnsworth')).toBe(true); expect(sameName('Mitch Lowe', 'J. Mitchell Lowe')).toBe(true); expect(sameName('Mitchell Lowe', 'J. Mitchell Lowe')).toBe(true) })
  it('never merges on the surname alone or with a different given name', () => { expect(sameName('Jane Lowe', 'Mitchell Lowe')).toBe(false); expect(sameName('Lowe', 'Mitchell Lowe')).toBe(false); expect(sameName('Michael Spikes', 'Stacy Spikes')).toBe(false) })
  it('one entry per person', () => { const r = resolvePeople([M('Ted Farnsworth', 'ex-Chairman', 'ex-Chairman Ted Farnsworth', OLD), M('Theodore Farnsworth', 'CEO', 'Theodore Farnsworth CEO', DOJ)], [DOJ, OLD], [FACT('Farnsworth was CEO')]); expect(r.people.filter((p) => /Farnsworth/.test(p.name))).toHaveLength(1); expect(r.people[0].aliases?.length).toBe(1) })
})
describe('P2 only subjects of the story', () => {
  it.each([
    ['a byline', 'Sara Salinas', 'author', 'By Sara Salinas'],
    ['a quoted analyst', 'Michael Pachter', 'Managing director of Wedbush Securities', '"Not a shocker," said Michael Pachter'],
    ['regulator staff', 'Lina Khan', 'Chair', 'COMMISSIONERS: Lina Khan, Chair'],
    ['a court trustee', 'Alan Nisselson', 'trustee', 'Alan Nisselson was appointed as the trustee'],
    ['an organisation', 'Mysten Labs', 'company', 'Mysten Labs led a round'],
  ])('leaves out %s', (_l, name, role, quote) => expect(notSubject({ name, role, quote })).toBeTruthy())
  it('keeps executives and a former company chairman', () => { expect(notSubject({ name: 'Ted Farnsworth', role: 'ex-Chairman', quote: 'the ex-Chairman Ted Farnsworth, in a federal court filing' })).toBeUndefined(); expect(notSubject({ name: 'Robert Damon', role: 'interim Chief Financial Officer', quote: 'x' })).toBeUndefined() })
})
describe('P3 the sentence must be about that person', () => {
  it('a status clause about someone else is not attached', () => {
    expect(aboutPerson('Lowe pled guilty to conspiracy while Farnsworth faces trial.', 'farnsworth', ['lowe'], 'lowe pled guilty to conspiracy while farnsworth faces trial.'.indexOf('pled'))).toBe(false)
    expect(aboutPerson('Farnsworth and Lowe were convicted for their roles.', 'lowe', ['farnsworth'], 'farnsworth and lowe were convicted for their roles.'.indexOf('convicted'))).toBe(true)
  })
  it('a model that calls someone convicted changes nothing: only the sentence counts', () => { const r = resolvePeople([M('Stacy Spikes', 'founder', 'Stacy Spikes founded the company in 2011.', OLD)], [OLD], [FACT('Stacy Spikes founded the company in 2011.')]); expect(r.people[0].legalStatus).toBe('unknown') })
  it('the Lowe plea is not credited to Farnsworth', () => { const s = src('S9', 'https://www.justice.gov/a', 'primary', 'Mitchell Lowe pled guilty to conspiracy. Theodore Farnsworth has not entered a plea and the case continues.'); const r = resolvePeople([M('Mitchell Lowe', 'CEO', 'Mitchell Lowe pled guilty to conspiracy.', s), M('Theodore Farnsworth', 'Chairman', 'Theodore Farnsworth has not entered a plea and the case continues.', s)], [s], [FACT('Mitchell Lowe pled guilty to conspiracy.'), FACT('Theodore Farnsworth has not entered a plea.')]); expect(r.people.find((p) => /Farnsworth/.test(p.name))!.legalStatus).toBe('unknown'); expect(r.people.find((p) => /Lowe/.test(p.name))!.legalStatus).toBe('convicted') })
})
describe('P2b/P3 more', () => {
  it('P2b a name seen once in one navigation headline is not a subject', () => { const nav = src('S7', 'https://www.nbcnews.com/x', 'major', 'Story about MoviePass. FOR SUBSCRIBERS AI will revolutionize the hotel industry, Hilton CEO Chris Nassetta says. More headlines.'); const r = resolvePeople([M('Chris Nassetta', 'Hilton CEO', 'Hilton CEO Chris Nassetta says', nav)], [nav], []); expect(r.people).toHaveLength(0); expect(r.excluded[0].reason).toMatch(/incidental/) })
  it('P3 "a consent judgment against Farnsworth" is not a status for the other defendants named earlier in the sentence', () => { const sentence = 'SEC v. Theodore J. Farnsworth, J. Mitchell Lowe, and Khalid Itum: the court entered a consent judgment against Theodore J. Farnsworth on December 23, 2024.'; const s = src('S8', 'https://www.sec.gov/lr/2', 'primary', sentence + ' Another sentence follows here for length.', 'SEC.gov | Theodore J. Farnsworth, J. Mitchell Lowe, and Khalid Itum'); const r = resolvePeople([], [s], []); expect(r.people.find((p) => /Itum/.test(p.name))!.legalStatus).toBe('unknown'); expect(r.people.find((p) => /Lowe/.test(p.name))!.legalStatus).toBe('unknown'); expect(r.people.find((p) => /Farnsworth/.test(p.name))!.legalStatus).toBe('unconvicted') })
})
describe('P4 strongest source wins', () => {
  const r = resolvePeople([M('Theodore Farnsworth', 'CEO', 'Theodore Farnsworth pled', DOJ), M('Theodore J. Farnsworth', 'former CEO', 'consent judgment against Theodore J. Farnsworth', SEC), M('Ted Farnsworth', 'ex-Chairman', 'Farnsworth was arrested', OLD)], [DOJ, SEC, OLD])
  const f = r.people.find((p) => /Farnsworth/.test(p.name))!
  it('a DOJ plea beats a civil consent judgment and an older "arrested" report', () => { expect(f.legalStatus).toBe('convicted'); expect(f.sourceId).toBe('S1'); expect(f.history!.map((h) => h.kind)).toEqual(expect.arrayContaining(['pleaded', 'civil', 'charged'])) })
  it('civil only stays "unconvicted" with the civil wording', () => { const x = resolvePeople([M('Theodore J. Farnsworth', 'CEO', 'consent judgment against Theodore J. Farnsworth', SEC)], [SEC], [FACT('Farnsworth consent')]).people[0]; expect(x.legalStatus).toBe('unconvicted'); expect(x.statusText).toMatch(/civil matter only/) })
  it('a conviction reported only by a major outlet is flagged for confirmation', () => { const o = src('S5', 'https://www.cnn.com/2025/x', 'major', 'Ted Farnsworth was convicted of securities fraud last year.'); const x = resolvePeople([M('Ted Farnsworth', 'CEO', 'Ted Farnsworth was convicted of securities fraud last year.', o)], [o], [FACT('Ted Farnsworth was convicted')]).people[0]; expect(x.statusText).toMatch(/not on a primary/) })
})
describe('P5/P6 mixed wording, source and date', () => {
  const f = resolvePeople([M('J. Mitchell Lowe', 'CEO', 'x Lowe', DOJ)], [DOJ], [FACT('Lowe pled guilty')]).people[0]
  it('keeps "pleaded guilty ... no sentence stated" and the plea date', () => { expect(f.statusText).toBe('pleaded guilty (September 16, 2024); no sentence stated on the pages read') })
  it('shows its source, tier and date for every status line', () => { expect(f.sourceUrl).toContain('justice.gov'); for (const h of f.history!) { expect(h.url).toBeTruthy(); expect(h.tier).toBeTruthy() } expect(f.statusDate).toBe('September 16, 2024') })
  it('defendants named only in a case-page title are subjects with an unknown status', () => { const r = resolvePeople([], [SEC]); const i = r.people.find((p) => /Itum/.test(p.name))!; expect(i.legalStatus).toBe('unknown'); expect(i.statusText).toMatch(/no status stated/) })
})
