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
  it('accepts boats at a pier by the water', () => { expect(judgeAsset({ title: 'boats pier', tags: ['boats', 'pier', 'sunrise', 'sea'] }, i).ok).toBe(true)
    expect(judgeAsset({ title: 'harbour seal', tags: ['seal', 'ocean', 'sea', 'harbour seal'] }, i).ok).toBe(false) })
  it('rejects files with no title or tags', () => { expect(judgeAsset({}, i).ok).toBe(false) })
})
