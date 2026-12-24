import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { FILM_PLACES, FILM_POSES, FILM_ROLES, checkFilmInput, fallbackScenes, filmApproveScript, filmBoardReady, filmFix, filmRender, filmStory, finishScenes, loadFilm, normaliseScene, normaliseCast, parseEdited, planBoard, speakable, storyProblems, unsourced, type Ask, type FilmInput } from '../src'
const web = (f: string) => readFileSync(new URL(`../../film/web/src/${f}`, import.meta.url), 'utf8')
const input: FilmInput = { idea: 'A shop owner finds a map', format: 'short', style: 'stick', truth: 'story' }
const LINES = Array.from({ length: 12 }, (_, i) => ({ who: i % 4 === 1 ? 'ADA' : 'N', text: ['Ada found a dead man in her own shop.', 'He knew my name!', 'In his hand was a map worth $4,500 to anyone who could read it.', 'But the map showed her own bedroom, and someone had already been there.'][i % 4] }))
const story = { titles: ['The Map'], hooks: ['x'], cast: [{ id: 'ADA', role: 'woman', skin: 'dark', hair: 'black' }], lines: LINES }
const mem = () => { const m = new Map<string, string>(); return { m, read: async (p: string) => m.get(p) ?? null, write: async (p: string, t: string) => void m.set(p, t) } }
const good: Ask = (async (k: string, s: string) => { if (s === 'filmStory') return story; if (s === 'filmScenes') return { scenes: [{ line: Number(k.split(':')[1] ?? 0), place: 'market', people: [{ who: 'Ada', pose: 'terrified pose', feel: 'terrified' }], sound: [{ sound: 'explosion' }] }] }; throw new Error('no model') }) as never
const dead: Ask = (async () => { throw new Error('quota') }) as never; let n = 0; const now = () => new Date(1e12 + n++ * 1000).toISOString()

describe('film studio', () => {
  it('lists match the players', () => { const p = web('places.js'), c = web('compile.js'); for (const x of FILM_PLACES) expect(p).toMatch(new RegExp(`(^|[ ,])${x}: \\{`, "m")); for (const x of FILM_ROLES) expect(p).toMatch(new RegExp(`(^|[ ,])${x}: \\{`, "m")); for (const x of FILM_POSES) expect(c).toContain(`${x}: '`) })
  it('repairs wrong values instead of trusting them', () => { const cast = normaliseCast(story.cast, input); const s = normaliseScene({ line: 0, word: 'banana', place: 'supermarket aisle', people: [{ who: 'ada', pose: 'panic', feel: 'terrified' }, { who: 'GHOST' }], card: { type: 'pie' }, sound: ['explosion'], camera: 'drone' }, LINES, cast, 'stick')!; expect(s).toMatchObject({ place: 'shop', camera: 'wide', word: undefined }); expect(s.people).toHaveLength(1); expect(s.people[0]).toMatchObject({ who: 'ADA', pose: 'sit_worried', feel: 'scared' }); expect(s.sound[0].sound).toBe('boom'); expect(s.card).toBeUndefined() })
  it('always covers every line, even with no model', async () => { const cast = normaliseCast(story.cast, input); for (const style of ['stick', 'blocky', 'real'] as const) { const { board, report } = await planBoard(dead, { ...story, cast }, { ...input, style }); expect(new Set(board.scenes.map((s) => s.line)).size).toBe(12); expect(report.failedBatches).toBe(report.batches); expect(board.scenes.length).toBeGreaterThan(17); if (style === 'real') for (const s of board.scenes) expect(!!s.image || !!s.card).toBe(true) } })
  it('a money line becomes a number card and speakers are on screen', () => { const cast = normaliseCast(story.cast, input); const s = finishScenes(fallbackScenes(2, LINES, cast, 'stick'), { lines: LINES, cast }, 'stick'); expect(s.some((x) => x.card?.type === 'number')).toBe(true); expect(s.filter((x) => x.line === 1)[0].people[0].who).toBe('ADA') })
  it('finds numbers that no source has', () => { expect(unsourced([{ who: 'N', text: 'In 1983 it cost 1,200 dollars and 5 people died.' }], ['It happened in 1983.', 'Five people died.'])).toEqual([{ line: 0, number: '1200' }]) })
  it('flags weak openings', () => { expect(storyProblems([{ who: 'N', text: 'Have you ever wondered about shops?' }, ...LINES], input).join(' ')).toMatch(/every other video/) })
  it('says years and money properly', () => { expect(speakable('In 1983 he lost $2 million, 40% of it.')).toBe('In nineteen eighty-three he lost 2 million dollars, 40 percent of it.'); expect(speakable('In 2006 and 2024')).toBe('In two thousand six and twenty twenty-four') })
  it('reads edits back with their speakers', () => { const c = normaliseCast(story.cast, input); expect(parseEdited('NARRATOR: One.\nAda: Two!\nPlain line', c)).toEqual([{ who: 'N', text: 'One.' }, { who: 'ADA', text: 'Two!' }, { who: 'N', text: 'Plain line' }]) })
  it('refuses a request with nothing in it', () => { expect(checkFilmInput({ idea: 'hi' }).ok).toBe(false); expect(checkFilmInput({ ...input, format: 'x' }).ok).toBe(false) })
  it('walks idea -> script -> scenes -> render, with every gate', async () => {
    const fs = mem(), d = { fs, now, ask: good }; let f = await filmStory(d, 'jtest001', input); expect(f).toMatchObject({ state: 'waiting', waitingFor: 'script' })
    expect((await filmRender(fs, now, 'jtest001', { boardRev: 1 })).ok).toBe(false)
    expect((await filmApproveScript(d, 'jtest001', { hash: 'wrong' })).ok).toBe(false)
    const a = await filmApproveScript(d, 'jtest001', { hash: f.story!.hash, text: f.story!.text.replace('dead man', 'sleeping man') }); expect(a.ok).toBe(true); expect(a.film!.story!.lines[0].text).toContain('sleeping'); expect(a.film!.approved!.script).toBe(a.film!.story!.hash)
    f = await filmBoardReady(fs, now, 'jtest001', { seconds: 41 }); expect(f.waitingFor).toBe('scenes'); expect((await filmRender(fs, now, 'jtest001', { boardRev: 9 })).ok).toBe(false)
    const x = await filmFix(d, 'jtest001', [{ scene: 1, note: 'in the shop' }]); expect(x.changed).toEqual([1]); await filmBoardReady(fs, now, 'jtest001', { seconds: 41 }); expect((await filmRender(fs, now, 'jtest001', { boardRev: 1 })).ok).toBe(false)
    expect(await filmRender(fs, now, 'jtest001', { boardRev: 2 })).toMatchObject({ ok: true, parts: 1 }); expect((await loadFilm(fs, 'jtest001'))!.state).toBe('running')
  })
  it('a true story without research is refused, not invented', async () => { const f = await filmStory({ fs: mem(), now, ask: good }, 'jtest002', { ...input, truth: 'true' }); expect(f.state).toBe('failed') })
})
