import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { cardOf, checkFilmInput, directionsIn, docMusic, docScenes, linesText, parseEdited, picturesIn, planBoard, readDirected, isVague, ruleCard, scriptIn, spokenOnly, spokenText, writerPrompt, pickFor, type FilmInput, type Ask } from '../src'

const S = `He was the only person who knew the password.
[password: COLD WALLET | WRONG PASSWORD]
Then, in January 2018, a bank froze 26 million dollars that belonged to customers.
[date: JANUARY 2018] [number: $26 MILLION | frozen by a bank @26]
They had gone to India for their honeymoon.
[map: Canada > India]
He was taken to a private hospital.
[photo: hospital corridor | hospital hallway] [stamp: DECLARED DEAD @hospital]
It was empty.
[same]`
const input = { idea: 'x', format: 'long', style: 'real', truth: 'true' } as FilmInput, noAsk: Ask = async () => { throw new Error('no AI') }, story = (t: string) => ({ titles: [], hooks: [], cast: [], lines: parseEdited(t, [], true) })

describe('pictures written into the script', () => {
  it('are never spoken, counted or lost when the script is edited and pasted back', () => {
    const l = parseEdited(S, [], true); expect(l.map((x) => x.text)).toEqual(['He was the only person who knew the password.', 'Then, in January 2018, a bank froze 26 million dollars that belonged to customers.', 'They had gone to India for their honeymoon.', 'He was taken to a private hospital.', 'It was empty.'])
    expect(spokenText(l)).not.toContain('['); expect(spokenOnly(S)).not.toContain('['); expect(picturesIn(S)).toBe(6); expect(parseEdited(linesText(l), [], true)).toEqual(l)
  })
  it('need no AI at all, and land on the word they name', async () => {
    const { board, report } = await planBoard(noAsk, story(S), input); expect(report.batches).toBe(0); expect(board.scenes.map((s) => s.card?.type ?? s.image?.search)).toEqual(['password', 'date', 'number', 'map', 'hospital corridor']); expect(board.scenes[2]).toMatchObject({ line: 1, word: '26' }); expect(board.scenes[4].show).toEqual([{ type: 'stamp', text: 'DECLARED DEAD', word: 'hospital' }])
  })
  it('survive the ways an AI writes them, and an answer copied whole', () => {
    expect(directionsIn('**[Picture: old bank | bank]**')[0]).toMatchObject({ kind: 'photo', parts: ['old bank', 'bank'] }); expect(directionsIn('[laughs] and [1]')).toEqual([]); expect(readDirected('- He ran.\n* [photo: dark road]')).toEqual([{ text: 'He ran.', see: ['[photo: dark road]'] }])
    const all = `Here it is:\n\`\`\`\n${S}\n\`\`\`\nTitles:\n1. One`; expect(scriptIn(all)).toBe(S); const c = checkFilmInput({ lines: all, format: 'long', truth: 'true', auto: ['style', 'music', 'captions', 'voice', 'drawn'] }); expect(c.ok && c.input.style).toBe('real'); expect(c.ok && c.input.music?.track).toBe('auto'); expect(c.ok && c.input.lines).toBe(S)
  })
  it('impossible ones give nothing instead of an empty card', () => { for (const t of ['[boxes: many]', '[bars: Title | one = 5]', '[timeline: only title]', '[versus: one]', '[list: a | b]']) expect(cardOf(directionsIn(t)[0]), t).toBeUndefined(); expect(cardOf(directionsIn('[number: HUNDREDS OF MILLIONS | lost]')[0])).toMatchObject({ type: 'words' }) })
})
describe('editing', () => {
  it('a burst puts each photo on the word that names it', () => { const { scenes } = docScenes([{ text: 'He left everything to his wife, Jennifer. The houses, the cars, the plane, the boat.' }], [['[words: EVERYTHING | TO HIS WIFE]', '[burst: luxury house | sports car night | small plane | motor boat]']], true); expect(scenes.map((s) => s.word)).toEqual([undefined, 'houses', 'cars', 'plane', 'boat']); expect(scenes.slice(1).every((s) => s.edit === 'burst' && s.sound[0].sound === 'shutter')).toBe(true) })
  it('a burst whose words are not in the line is spread over it, in order', () => { const { scenes } = docScenes([{ text: 'They sold everything that he had ever bought with the money of other people.' }], [['[burst: gold bars | luxury watch | private jet]']], true); expect(scenes.length).toBe(3); expect(scenes.map((s) => s.image?.search)).toEqual(['gold bars', 'luxury watch', 'private jet']) })
  it('a split shows the second photo beside the first', () => { const { scenes } = docScenes([{ text: 'While customers waited for their money, he spent it on a yacht.' }], [['[split: person waiting window | luxury yacht]']], true); expect(scenes.map((s) => s.edit)).toEqual([undefined, 'split']); expect(scenes[1].word).toBe('yacht') })
  it('words behind the person belong to the photo above them, one per photo', () => { const { scenes } = docScenes([{ text: 'Gerry was the young boss who made bitcoin look easy.' }], [['[over: YOUNG BOSS @boss]', '[photo: businessman laptop]', '[stamp: LIAR]']], true); expect(scenes).toHaveLength(1); expect(scenes[0].show).toEqual([{ type: 'over', text: 'YOUNG BOSS', word: 'boss' }]) })
})
describe('what went wrong in the first long video', () => {
  const L = (n: number) => Array.from({ length: n }, (_, i) => ({ text: `This is spoken line number ${'abcdefghij'[i % 10]} about the missing money.` }))
  it('says nothing searches are refused', () => { for (const q of ['tropical beach', 'question mark sign', 'wall clock', 'running shoes', 'portrait painting', 'globe', 'sunset', 'old man', 'withered houseplant']) expect(isVague(q), q).toBe(true); for (const q of ['bank vault door', 'hospital corridor', 'jaipur palace india', 'gold bars', 'clock tower london']) expect(isVague(q), q).toBe(false) })
  it('one photo search is never used more than twice, or twice running', () => { const { scenes } = docScenes(L(8), Array.from({ length: 8 }, () => ['[photo: old laptop desk]'])); const P = scenes.filter((s) => s.image); expect(P.length).toBeLessThanOrEqual(2); scenes.forEach((s, i) => expect(i && s.image && scenes[i - 1].image?.search === s.image.search).toBeFalsy()) })
  it('a line with no picture never leaves the same one up for long', () => { const l = L(12), { scenes } = docScenes(l, [['[photo: court building]']]); expect(scenes.length).toBeGreaterThan(4) })
  it('no three of the same graphic in a row from the AI, but his own choices stay', () => { const see = L(5).map((_, i) => [`[words: PART ${i} | END]`]); expect(docScenes(L(5), see).scenes.map((s) => s.line)).not.toContain(2); expect(docScenes(L(5), see, true).scenes.length).toBe(5) })
  it('music is a few long moods, not thirty switches', () => { const m = docMusic(L(130)); expect(m[0].line).toBe(0); expect(m.length).toBeLessThan(12) })
  it('a true crime film never gets a playful track', async () => { const r = await pickFor(async () => ({ music: 'mystery', captions: 'type', style: 'real', truth: 'true', voice: 'bm_george' }) as never, { idea: 'He died with the password', format: 'long', style: 'real', truth: 'true', auto: ['music', 'captions'] } as FilmInput); expect(r.input.music?.track).toBe('auto'); expect(r.input.captions?.style).toBe('box') })
  it('dates and money in a line become graphics without any AI', () => { expect(ruleCard('On November 27, 2018, Gerry signed a will.')).toMatchObject({ card: { type: 'date', text: 'NOVEMBER 27 2018' }, word: 'november' }); expect(ruleCard('About 24 million dollars went to Gerry.')).toMatchObject({ card: { type: 'number', value: '$24 MILLION' } }); expect(ruleCard('He took a deep breath.')).toBeUndefined() })
  it('if every AI is down it says so instead of making a bad video', async () => { await expect(planBoard(noAsk, story(spokenOnly(S)), input)).rejects.toThrow(/free AI is busy/) })
  it('one part the AI could not do is filled, and the rest stays', async () => { let n = 0; const ask = (async () => { if (n++) throw new Error('busy'); return { scenes: Array.from({ length: 14 }, (_, i) => ({ line: i, see: [`[photo: ${'abcdefghijklmn'[i]}bank vault ${'qrstuvwxyzqrst'[i]}door]`] })) } }) as Ask, { board, report } = await planBoard(ask, { titles: [], hooks: [], cast: [], lines: L(20).map((x) => ({ who: 'N', ...x })) }, input); expect(report.failedBatches).toBe(1); expect(board.scenes.filter((s) => s.image).length).toBe(14); expect(board.scenes.some((s) => s.line > 14)).toBe(true) })
  it('every graphic a script can ask for can be drawn', () => { const doc = readFileSync(new URL('../../film/web/src/doc.js', import.meta.url), 'utf8'); for (const k of ['date', 'number', 'words', 'password', 'boxes', 'people', 'bars', 'chart', 'timeline', 'map', 'message', 'document', 'news', 'quote', 'list', 'versus', 'flow']) expect(doc, k).toMatch(new RegExp(`\\n  ${k}\\(c`)) })
  it('the prompt names every graphic', () => { const p = writerPrompt({ topic: 'FTX', minutes: 8 }); expect(p).toContain('FTX'); for (const k of ['photo', 'clip', 'label', 'stamp', 'date', 'number', 'words', 'password', 'boxes', 'people', 'bars', 'chart', 'timeline', 'map', 'message', 'document', 'news', 'quote', 'list', 'versus', 'flow', 'over', 'burst', 'split', 'same', 'music']) expect(p, k).toContain(`[${k}`) })
})
