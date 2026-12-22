import { describe, it, expect } from 'vitest'
import { intentFor, judgeAsset } from '../src/shots'

describe('shot intents', () => {
  it('meta sentences get a title card, never stock', () => {
    expect(intentFor('This is a test of the render pipeline.', 0).mode).toBe('card')
    expect(intentFor('Next comes a clip supplied by the channel owner.', 2).fallback).toBe('title')
  })
  it('the clip slot is never stock', () => { expect(intentFor('Anything at all here.', 2, { clipSlot: true }).mode).toBe('clip_slot') })
  it('a concrete scene gets three queries from specific to general', () => {
    const i = intentFor('Slow waves roll across a quiet harbour at sunrise.', 1)
    expect(i.mode).toBe('stock'); expect(i.setting).toContain('harbour'); expect(i.mood).toContain('sunrise')
    expect(i.queries.length).toBeGreaterThanOrEqual(2); expect(i.queries[0].split(' ').length).toBeGreaterThan(i.queries[i.queries.length - 1].split(' ').length)
  })
  it('named people never get stock; abstract ideas get a drawn scene', () => {
    expect(intentFor('Leonardo Notarbartolo walked into the vault.', 0, { avoidNames: ['Leonardo Notarbartolo'] }).mode).toBe('card')
    expect(intentFor('The debt and the collapse followed quickly.', 0).fallback).toBe('drawn')
  })
  it('a specific real event needs a file that names it', () => {
    const i = intentFor('The Antwerp Diamond Centre vault held boxes in 2003.', 0)
    expect(i.mustName.length).toBeGreaterThan(0)
    expect(judgeAsset({ title: 'vault door', tags: ['vault', 'bank'] }, i).ok).toBe(false)
  })
})
describe('relevance check', () => {
  const i = intentFor('Slow waves roll across a quiet harbour at sunrise.', 1)
  it('rejects abstract lines, a night street and a one-word match', () => {
    expect(judgeAsset({ title: 'abstract blue lines', tags: ['abstract', 'blue', 'lines'] }, i).ok).toBe(false)
    expect(judgeAsset({ title: 'alley street night', tags: ['alley', 'night', 'city'] }, i).ok).toBe(false)
    expect(judgeAsset({ title: 'sunrise', tags: ['sunrise', 'sky'] }, i).ok).toBe(false) // a mood word only
    expect(judgeAsset({ title: 'harbour', tags: ['harbour'] }, i).ok).toBe(false) // one idea only
  })
  it('accepts waves at a harbour; boats at a pier lack the subject (waves)', () => { expect(judgeAsset({ title: 'waves,harbor,sea', tags: ['waves', 'harbor', 'sea', 'sunrise'] }, i).ok).toBe(true); expect(judgeAsset({ title: 'boats pier', tags: ['boats', 'pier', 'sunrise', 'sea'] }, i).ok).toBe(false)
    expect(judgeAsset({ title: 'harbour seal', tags: ['seal', 'ocean', 'sea', 'harbour seal'] }, i).ok).toBe(false) })
  it('rejects files with no title or tags', () => { expect(judgeAsset({}, i).ok).toBe(false) })
})

import { planShots } from '../src/shots'
describe('stricter relevance and deterministic plan', () => {
  const pier = intentFor('Old wooden boats rest beside the stone pier.', 0)
  it('rejects the castle whose tags only list pier and boat far down', () => {
    const v = judgeAsset({ title: 'Ort Castle,castle,Austria', tags: ['Ort Castle', 'castle', 'Austria', 'Gmunden', 'Traunsee', 'lake', 'island', 'bridge', 'pier', 'wooden pier', 'boat'] }, pier)
    expect(v.ok).toBe(false); expect(v.reason).toMatch(/minor tag/)
  })
  it('accepts a file whose first tags name the boats', () => { expect(judgeAsset({ title: 'boats,pier,wooden', tags: ['boats', 'pier', 'wooden', 'water'] }, pier).ok).toBe(true) })
  it('same search results give the same plan, whatever the order they arrive in', async () => {
    const a = (id: string, tags: string[]) => ({ id, kind: 'image' as const, url: `u/${id}`, license: 'L', attribution: '', title: tags.slice(0, 3).join(','), tags })
    const pool = [a('p:2', ['boats', 'pier', 'water']), a('p:1', ['boats', 'pier', 'sunrise']), a('p:3', ['castle', 'lake'])]
    const mk = (rev: boolean) => async () => (rev ? [...pool].reverse() : pool)
    const s = [{ text: 'Old wooden boats rest beside the stone pier.' }]
    const p1 = await planShots(s, { jobId: 'j', topic: 't', now: 'x' }, mk(false)); const p2 = await planShots(s, { jobId: 'j', topic: 't', now: 'x' }, mk(true))
    expect(JSON.stringify(p1)).toBe(JSON.stringify(p2)); expect(p1.entries[0].candidates.map((c) => c.id)).toEqual(['p:1', 'p:2'])
  })
  it('falls back to a labelled card when nothing passes', async () => {
    const p = await planShots([{ text: 'Old wooden boats rest beside the stone pier.' }], { jobId: 'j', topic: 't' }, async () => [{ id: 'x:1', kind: 'image', url: 'u', license: 'L', attribution: '', title: 'castle', tags: ['castle'] }])
    expect(p.entries[0].choice.type).toBe('card'); expect(p.entries[0].why).toMatch(/No stock result passed/)
  })
})
