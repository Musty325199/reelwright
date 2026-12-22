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
