// The publish package, from a fixture script (fictional company) and a made-up timeline. Nothing here says anything about real views.
import { describe, expect, it } from 'vitest'
import { MemoryStore, Router, STARTER_PRESETS, buildScript, makeAsk, newCache, runResearch, buildPackage, stamp, topicHead, titleBlock, type PackageInput } from '../src'
import { BUSINESS, ctx, fixtureChains } from '../fixtures/phase3'

const biz = STARTER_PRESETS.find((p) => p.id === 'starter-business-collapse')!
async function input(over: Partial<PackageInput> = {}, realAll = true): Promise<PackageInput> {
  const router = new Router(fixtureChains(BUSINESS), { store: new MemoryStore(), ctx: ctx() }); const cache = newCache(); const ask = makeAsk(router, cache, {})
  const table = await runResearch(router, ask, cache, { topic: BUSINESS.topic, fixture: true, publishers: BUSINESS.publishers }); const d = await buildScript(ask, table, biz, 'long')
  const starts = d.sentences.map((_, i) => i * 8); const scenes = d.sentences.map((_, i) => ({ sentence: i, start: i * 8, end: i * 8 + 8, real: realAll }))
  return { topic: BUSINESS.topic, format: 'long', titles: d.packaging.titles, outline: d.outline, sentences: d.sentences, table, sentenceStarts: starts, durationSeconds: d.sentences.length * 8, scenes, credits: 'Pixabay · someone · Pixabay Content License', nicheTags: ['business collapse'], ...over }
}

describe('publish package', () => {
  it('P1 titles are the script step\'s checked titles, never an allegation, never above 100 characters, and at most three', async () => {
    const i = await input(); const p = buildPackage(i); expect(p.titles).toHaveLength(3)
    for (const t of p.titles) { expect(t.text.length).toBeLessThanOrEqual(100); for (const id of t.factIds) expect(titleBlock(i.table.facts.find((f) => f.id === id)!)).toBeNull() }
    const bad = buildPackage({ ...i, titles: [{ text: 'The CEO committed fraud', factIds: [i.table.facts.find((f) => f.status === 'single_source')!.id], ok: true }, ...i.titles.slice(0, 1)] }); expect(bad.titles.map((t) => t.text)).not.toContain('The CEO committed fraud')
    expect(bad.titles.filter((t) => t.basis === 'topic only').length).toBeGreaterThan(0); expect(bad.notes.join(' ')).toMatch(/passed the title rules/)
  })
  it('P2 chapters start at 0:00, use the real timeline, run 10 seconds or more, and need at least three or none are listed', async () => {
    const i = await input(); const p = buildPackage(i); expect(p.chapters[0]).toMatchObject({ seconds: 0, time: '0:00', title: 'Intro' })
    for (let k = 1; k < p.chapters.length; k++) { expect(p.chapters[k].seconds - p.chapters[k - 1].seconds).toBeGreaterThanOrEqual(10); expect(p.chapters[k].seconds).toBe(i.sentenceStarts[i.sentences.findIndex((s, j) => j >= 0 && (p.chapters[k].title === 'Wrap-up' ? (s.beat ?? '').startsWith('payoff') : true) && i.sentenceStarts[j] === p.chapters[k].seconds)]) }
    expect(p.description).toContain('Chapters\n0:00 Intro')
    const none = buildPackage({ ...i, sentenceStarts: i.sentenceStarts.map((_, k) => k * 0.5), durationSeconds: 20 }); expect(none.chapters).toEqual([]); expect(none.description).not.toContain('Chapters'); expect(none.notes.join(' ')).toMatch(/YouTube needs 3/)
  })
  it('P3 the description opens with the verified hook and the promise, lists sources of the facts used, credits and hashtags', async () => {
    const i = await input(); const p = buildPackage(i); const [l1, l2] = p.description.split('\n'); expect(l1.length).toBeLessThanOrEqual(141); expect(i.sentences[0].text.startsWith(l1.replace(/\u2026$/, '').slice(0, 30))).toBe(true); expect(l2.length).toBeGreaterThan(10)
    expect(p.description).toMatch(/\nSources\n/); expect(p.description).toContain('Picture credits'); expect(p.hashtags.length).toBeLessThanOrEqual(3); expect(p.description).toContain(p.hashtags[0])
  })
  it('P4 tags are a comma list under 500 characters with no duplicates; the pinned comment promises only a source check', async () => {
    const p = buildPackage(await input()); expect(p.tagsLine.length).toBeLessThanOrEqual(500); expect(new Set(p.tags.map((t) => t.toLowerCase())).size).toBe(p.tags.length); expect(p.tagsLine).toBe(p.tags.join(', '))
    expect(p.pinnedComment).toMatch(/sources listed in the description/); expect(p.pinnedComment).not.toMatch(/viral|views|subscribe|like and/i)
  })
  it('P5 the thumbnail frame is a REAL-imagery scene resting on a verified moment, and its words come from a checked title or the topic name only', async () => {
    const i = await input(); const p = buildPackage(i); expect(p.thumbnail).toBeTruthy(); const th = p.thumbnail!; const sc = i.scenes.find((s) => s.sentence === th.sentence)!; expect(sc.real).toBe(true); expect(th.seconds).toBeGreaterThanOrEqual(sc.start); expect(th.seconds).toBeLessThanOrEqual(sc.end)
    expect(th.text).toBe(th.text.toUpperCase()); expect(th.textBasis).toMatch(/checked title|topic name/); expect(th.text.split(/\s+/).length).toBeLessThanOrEqual(6)
    const noReal = buildPackage(await input({}, false)); expect(noReal.thumbnail).toBeNull(); expect(noReal.notes.join(' ')).toMatch(/No scene with real imagery/)
    const onlyCards = await input(); const one = onlyCards.scenes.map((s, k) => ({ ...s, real: k === 5 })); const t2 = buildPackage({ ...onlyCards, scenes: one }); if (t2.thumbnail) expect(t2.thumbnail.sentence).toBe(5)
  })
  it('P6 a Short has no chapters and no 1280x720 thumbnail promise; the helpers behave', async () => {
    const p = buildPackage(await input({ format: 'short' })); expect(p.chapters).toEqual([]); expect(p.notes.join(' ')).toMatch(/Short has no chapters/); expect(stamp(0)).toBe('0:00'); expect(stamp(65)).toBe('1:05'); expect(stamp(3725)).toBe('1:02:05'); expect(topicHead('Blockbuster: why it fell')).toBe('Blockbuster'); expect(topicHead('MoviePass \u2013 the rise')).toBe('MoviePass'); expect(topicHead('Why StreamNest collapsed after the sale')).toBe('StreamNest'); expect(topicHead('How the video rental chain collapsed')).toBe('video rental')
  })
})
