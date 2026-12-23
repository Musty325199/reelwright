// Transitions by meaning: what the NEXT sentence does decides how the picture changes.
import { describe, expect, it } from 'vitest'
import { planTransitions, FADES } from '../src'

const S = (text: string, beat?: string) => ({ text, beat })
const kinds = (xs: ReturnType<typeof S>[], o = {}) => planTransitions(xs, o).map((t) => t.kind)

describe('transitions by meaning', () => {
  it('T1 the opening never has one, and a story that simply continues is a plain cut', () => {
    expect(kinds([S('It filed for bankruptcy.', 'hook'), S('It had 9,000 stores.', 'ch:1'), S('Most were leased.', 'ch:1')])).toEqual(['cut', 'dip_black', 'cut']) // hook -> first chapter is a topic change; inside the chapter, a cut
  })
  it('T2 a new chapter, or the payoff, is a topic change: dip to black, and the reason is said', () => {
    const t = planTransitions([S('A.', 'hook'), S('B.', 'promise'), S('C.', 'ch:1'), S('D.', 'rehook:1'), S('E.', 'ch:2'), S('F.', 'ch:2'), S('G.', 'payoff')])
    expect(t.map((x) => x.kind)).toEqual(['cut', 'cut', 'dip_black', 'cut', 'dip_black', 'cut', 'dip_black']); expect(t[4].why).toMatch(/new chapter/); expect(t[6].why).toMatch(/payoff/)
  })
  it('T3 a time jump (a later year, "years later") dips to paper; a short step forward does not', () => {
    expect(kinds([S('In 2004 it peaked.', 'ch:1'), S('By 2010 it had filed for bankruptcy.', 'ch:1')])).toEqual(['cut', 'dip_paper'])
    expect(kinds([S('In 2004 it peaked.', 'ch:1'), S('Years later the chain was gone.', 'ch:1')])).toEqual(['cut', 'dip_paper'])
    expect(kinds([S('In 2004 it peaked.', 'ch:1'), S('In 2005 it opened more stores.', 'ch:1')])).toEqual(['cut', 'cut'])
    expect(kinds([S('In 2010 it filed.', 'ch:1'), S('It had peaked in 2004.', 'ch:1')])).toEqual(['cut', 'cut']) // going back is not a jump forward
  })
  it('T4 a contrast ("But", "However", "Despite") is a flash cut', () => {
    for (const w of ['But sales kept falling.', 'However, the board disagreed.', 'Despite the warnings, it expanded.', 'Yet nobody changed course.']) expect(kinds([S('It grew fast.', 'ch:1'), S(w, 'ch:1')]), w).toEqual(['cut', 'flash'])
  })
  it('T5 two effects never run in a row unless the second is a topic change', () => {
    expect(kinds([S('A.', 'ch:1'), S('But B.', 'ch:1'), S('However, C.', 'ch:1'), S('Yet D.', 'ch:1')])).toEqual(['cut', 'flash', 'cut', 'flash']) // one plain cut between two effects is enough
    expect(kinds([S('A.', 'ch:1'), S('But B.', 'ch:1'), S('C.', 'rehook:1'), S('D.', 'ch:2')])).toEqual(['cut', 'flash', 'cut', 'dip_black'])
  })
  it('T6 a sentence under a second never gets an effect, and the same input always gives the same plan', () => {
    const xs = [S('A.', 'ch:1'), S('But B.', 'ch:1'), S('But slowly C.', 'ch:1')]; expect(kinds(xs, { minSeconds: () => 0.5 })).toEqual(['cut', 'cut', 'cut'])
    expect(planTransitions(xs)).toEqual(planTransitions(xs))
  })
  it('T7 every kind has fade lengths, a cut has none, and no fade is longer than half a second', () => {
    expect(FADES.cut).toMatchObject({ out: 0, in: 0 }); for (const f of Object.values(FADES)) { expect(f.in).toBeLessThanOrEqual(0.5); expect(f.out).toBeLessThanOrEqual(0.5) }
  })
})
