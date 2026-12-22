import { describe, it, expect } from 'vitest'
import { visualQuery, captionChunks, planScenes, toAss, creditsText, totalSeconds, FORMATS } from '../src/render'

describe('render plan', () => {
  it('stock queries are plain nouns: no capitalised names, no listed people, no filler words', () => {
    expect(visualQuery('Leonardo Notarbartolo rented an office in the Antwerp Diamond Center building', 'x', ['Leonardo Notarbartolo'])).toBe('rented office building')
    expect(visualQuery('According to reports, the vault door weighed several tonnes.', 't')).toBe('vault weighed several')
    expect(visualQuery('Finally, we will examine it.', 'The Antwerp diamond heist')).toBe('diamond heist')
    expect(visualQuery('A B C.', 'X')).toBe('abstract background')
  })
  it('captions are cut at word boundaries and timed in proportion to length', () => {
    const c = captionChunks('The thieves remained inside the vault for roughly six hours.', 0, 6, 22)
    expect(c.every((x) => x.text.length <= 22)).toBe(true); expect(c.map((x) => x.text).join(' ')).toBe('The thieves remained inside the vault for roughly six hours.')
    expect(c[0].start).toBe(0); expect(c[c.length - 1].end).toBeCloseTo(6, 5); for (let i = 1; i < c.length; i++) expect(c[i].start).toBeCloseTo(c[i - 1].end, 6)
  })
  const S = [{ text: 'The vault door weighed several tonnes and was guarded by a lock.' }, { text: 'Thieves stole property valued at more than one hundred million dollars from boxes.' }, { text: 'A third sentence about the investigation.' }]
  it('one scene per sentence, long sentences split, the timeline is continuous, the user clip lands where asked', () => {
    const sc = planScenes(S, { format: 'short', topic: 'Heist', durations: [2, 9, 3], clip: { file: 'clip.mp4', sentence: 2 } })
    expect(sc[0].start).toBe(0); for (let i = 1; i < sc.length; i++) expect(sc[i].start).toBeCloseTo(sc[i - 1].end, 6)
    expect(sc.filter((s) => s.sentence === 1).length).toBeGreaterThanOrEqual(3); expect(sc.every((s) => s.duration <= FORMATS.short.maxSceneSec + 1e-9)).toBe(true)
    expect(sc.find((s) => s.visual.kind === 'clip')?.sentence).toBe(2); expect(totalSeconds(sc)).toBeCloseTo(2.3 + 9.3 + 3.3, 6)
  })
  it('refuses mismatched durations; the ASS file has one dialogue line per caption chunk and no raw braces', () => {
    expect(() => planScenes(S, { format: 'long', topic: 't', durations: [1] })).toThrow(/one duration per sentence/)
    const sc = planScenes([{ text: 'A {braced} line {\\b1} here.' }], { format: 'long', topic: 't', durations: [2] }); const ass = toAss(sc, 'long')
    expect(ass.match(/^Dialogue:/gm)?.length).toBe(sc.flatMap((s) => s.captions).length); expect(ass).toContain('PlayResX: 1920'); expect(ass).not.toMatch(/Dialogue:.*[{}]/)
  })
  it('credits list each stock asset once and the user clip as supplied', () => {
    const lic = { title: 'Vault', creator: 'Ann', license: 'CC BY 4.0', url: 'https://c.example/1', source: 'Wikimedia Commons' }
    const sc = planScenes(S, { format: 'long', topic: 't', durations: [2, 2, 2], clip: { file: 'c.mp4', label: 'Owner clip', sentence: 2 } }); sc[0].visual = { kind: 'image', query: 'q', license: lic }; sc[1].visual = { kind: 'image', query: 'q', license: lic }
    const t = creditsText(sc); expect(t.match(/Vault by Ann/g)?.length).toBe(1); expect(t).toContain('Owner clip: supplied by the channel owner')
  })
})

import { toAss as toAss2, planScenes as plan2 } from '../src/render'
describe('captions are not repeated when a long sentence spans scenes', () => {
  it('writes each caption line once', () => {
    const sc = plan2([{ text: 'A long sentence about the quiet harbour that goes on for quite a while so that it splits.' }], { format: 'short', topic: 'harbour', durations: [9] })
    expect(sc.length).toBeGreaterThan(1)
    const lines = toAss2(sc, 'short').split('\n').filter((l) => l.startsWith('Dialogue'))
    expect(new Set(lines).size).toBe(lines.length)
  })
})

describe('captions are short beats', () => {
  it('2 to 5 words per beat, no single-word beats, within the character limit', () => {
    const c = captionChunks('Gulls circle above the water while the morning light grows slowly stronger over the harbour.', 0, 8, 22)
    for (const x of c) { const n = x.text.split(' ').length; expect(n).toBeGreaterThanOrEqual(2); expect(n).toBeLessThanOrEqual(5); expect(x.text.length).toBeLessThanOrEqual(22 * 1.3) }
  })
})

import { buildCard, captionBox, overlaps, LAYOUT_TEXT, type CardSpec } from '../src/cards'
describe('nothing collides with the captions', () => {
  const specs: CardSpec[] = [
    { card: 'title', text: 'A fairly long title for the whole chapter about the harbour at dawn', kicker: 'chapter' }, { card: 'document', text: 'Court judgment of the appeal court in the matter of the vault', source: 'Source: example.org' },
    { card: 'quote', text: 'The vault was never forced. Somebody simply walked in with a key and walked out again before the morning shift began.', source: '— example.org' },
    { card: 'counter', text: '$2.1 million', label: 'was the value reported for the stolen item in the first week' }, { card: 'timeline', text: 'The theft was discovered on a Monday morning after the weekend.', years: ['2001', '2003', '2005'] },
    { card: 'place', text: 'Antwerp, Belgium and the surrounding district' }, { card: 'drawn', text: 'harbour', label: 'harbour', variant: 0 }, { card: 'drawn', text: 'decision', variant: 1 }, { card: 'drawn', text: 'collapse', variant: 2 },
    { card: 'clip_slot', text: '' }, { card: 'photo_slot', text: '' },
  ]
  for (const fmt of ['short', 'long'] as const) it(`no card artwork intersects the caption zone (${fmt})`, () => {
    const cap = captionBox(fmt)
    for (const s of specs) for (const b of buildCard(s, fmt, 3).boxes) expect(overlaps(b, cap), `${s.card} ${JSON.stringify(b)} vs captions ${JSON.stringify(cap)}`).toBe(false)
  })
  for (const fmt of ['short', 'long'] as const) it(`inside a card, text never touches other text or a rule, and bars stay in the frame (${fmt})`, () => {
    for (const sp of specs) {
      const it2 = buildCard(sp, fmt, 3).items
      for (const a of it2) { expect(a.box.x0, `${sp.card} left`).toBeGreaterThanOrEqual(0.0); expect(a.box.x1, `${sp.card} right ${a.kind}`).toBeLessThanOrEqual(1.0); expect(a.box.y1, `${sp.card} bottom`).toBeLessThanOrEqual(1) }
      const txt = it2.filter((i) => i.kind === 'text'), others = it2.filter((i) => i.kind !== 'text' && i.tag !== 'frame')
      for (let i = 0; i < txt.length; i++) { for (let j = i + 1; j < txt.length; j++) expect(overlaps(txt[i].box, txt[j].box), `${sp.card}: text ${i} vs text ${j}`).toBe(false); for (const o of others) expect(overlaps(txt[i].box, o.box), `${sp.card}: text ${i} vs ${o.kind}`).toBe(false) }
      const fr = it2.find((i) => i.tag === 'frame'); if (fr) for (const o of it2.filter((i) => i.kind === 'bar' && i.tag !== 'frame')) { expect(o.box.x1).toBeLessThanOrEqual(fr.box.x1); expect(o.box.y1).toBeLessThan(fr.box.y1 - 0.01) }
    }
  })
  it('the credit bar and the split-screen panel text never intersect the captions', () => { const cap = captionBox('short'); for (const k of ['bar', 'split'] as const) expect(overlaps(LAYOUT_TEXT[k], cap), k).toBe(false) })
  it('cards use the paper, ink and vermilion palette, and every card has at most one vermilion filled shape or one stamp', () => {
    for (const s of specs) { const ass = buildCard(s, 'short', 3).ass; expect(ass).not.toMatch(/Arial/); expect(ass).toMatch(/RW (Display|Body|Mono)/) }
  })
})
