import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { normalisePack, bodyTopics, BODY_ACTS, BODY_CAMS, BODY_PLACES, BODY_STORY, bodyWords, checkFilmInput, fallbackBody, finishBody, normaliseBody, planBoard, rulePicks, storyProblems, writeStory, type FilmScene, type FilmStory, type StoryLine } from '../src'
const HEART = `Your left arm hurts. Your chest feels tight.
But nothing is wrong with your arm.
It's your heart. And it's starving.
For years, fat has been building up inside one small artery that feeds it.
You never felt a thing.
Then today, that fat cracks open.
Your blood thinks it's a cut, so it rushes in to seal it.
But the clot blocks the whole artery.
Now part of your heart gets no blood at all.
It sends out pain. But nerves from your heart and your arm meet in your spine.
So your brain blames the wrong place.
Within minutes, heart muscle starts to die.
And it doesn't grow back. It turns into a scar that can't beat.
Every minute that artery stays shut, you lose more.
So if your chest feels tight for more than a few minutes, call an ambulance.
Even if you think it's only your arm.`
const lines: StoryLine[] = HEART.split('\n').map((text) => ({ who: 'N', text })), story: FilmStory = { titles: ['t'], hooks: [], cast: [], lines }
const worlds = readFileSync(new URL('../../film/web/src/body/worlds.js', import.meta.url), 'utf8')
const input = (o = {}) => { const c = checkFilmInput({ idea: 'What happens inside your body during a heart attack', format: 'short', style: 'body', truth: 'advice', ...o }); if (!c.ok) throw new Error(c.message); return c.input }
describe('inside the body', () => {
  it('only offers places, parts and actions the 3D really has', () => {
    for (const p of BODY_PLACES) { const i = worlds.indexOf(`  async ${p.id}(K)`); expect(i, p.id).toBeGreaterThan(0); const j = worlds.indexOf('\n  async ', i + 5), code = worlds.slice(i, j < 0 ? undefined : j)
      for (const a of p.acts) { expect(BODY_ACTS[a], a).toBeTruthy(); if (['damaged', 'inflamed', 'heal', 'fatty'].includes(a)) { expect(code, `${p.id} ${a}`).toMatch(/hurt: 1|opacity: 0\.34/); continue } if (['fast', 'slow', 'stop'].includes(a) && code.includes('run(t, q')) continue; expect(code, `${p.id} ${a}`).toContain(`'${a}'`) } }
    for (const f of BODY_PLACES.find((p) => p.id === 'person')!.focus!) if (f !== 'all') expect(worlds).toMatch(new RegExp(`\\b${f}: \\[\\[`))
    for (const f of BODY_PLACES.find((p) => p.id === 'brain')!.focus!) if (f !== 'all') expect(worlds).toMatch(new RegExp(`BRAIN = \\{[^\\n]*\\b${f}: /`))
  })
  it('plans the approved heart script by rules alone, and the pictures follow the words', () => {
    const S = finishBody([], story), at = (i: number) => S.filter((s) => s.line === i), acts = (i: number) => at(i).flatMap((s) => (s.acts ?? []).map((a) => a.do))
    expect(new Set(S.map((s) => s.line)).size).toBe(lines.length); expect(at(0)[0]).toMatchObject({ place: 'person', focus: 'arm' }); expect(at(3).some((s) => s.place === 'artery')).toBe(true); expect(acts(3)).toContain('fat'); expect(acts(5)).toContain('crack'); expect(at(7)[0].place).toBe('artery'); expect(acts(12)).toContain('scar'); expect(acts(9)).toContain('signal_up'); expect(at(9)[0]).toMatchObject({ place: 'person', focus: 'heart' }); expect(at(6)[0].place).toBe('artery')
    for (let i = 1; i < S.length; i++) { const a = S[i - 1], b = S[i]; if (!a.card && !b.card && a.place === b.place && a.focus === b.focus) expect(`${a.camera}`).not.toBe(b.camera) }
    for (const s of S) { const P = BODY_PLACES.find((p) => p.id === s.place)!; expect(P, s.place).toBeTruthy(); expect(BODY_CAMS).toContain(s.camera); for (const a of s.acts ?? []) if (a.do !== 'healthy') expect(P.acts, `${s.place} ${a.do}`).toContain(a.do); expect(bodyWords(s).length).toBeGreaterThan(3) }
  })
  it('repairs what a model gets wrong', () => {
    const q = normaliseBody({ line: 3, place: 'Blood vessel', focus: 'x', camera: 'drone', move: 'zoom', acts: [{ do: 'fat', word: 'fat' }, { do: 'explode' }, 'clot'], show: [{ type: 'label', text: 'coronary artery', word: 'artery' }, { type: 'label', text: 'time ticks' }, { type: 'stamp', text: 'BAD' }], card: { type: 'clock', minutes: 5 }, cut: 'whip', sound: [{ sound: 'thud', word: 'fat' }] }, lines)!
    expect(q).toMatchObject({ place: 'artery', camera: 'wide', move: 'push_in', cut: 'whip', acts: [{ do: 'fat', word: 'fat' }, { do: 'clot' }], show: [{ type: 'label', text: 'CORONARY ARTERY', word: 'artery' }] }); expect(q.show).toHaveLength(1); expect(q.card).toBeUndefined(); expect(q.sound[0].sound).toBe('slam')
    expect(normaliseBody({ line: 99 }, lines)).toBeNull(); expect(normaliseBody({ line: 10, place: 'brain', focus: 'amygdala' }, lines)).toMatchObject({ place: 'brain', focus: 'fear' })
  })
  it('shows the event a line names even when the planner forgot it, and no invented speed', () => {
    const plan = [[0, 'person', 'arm'], [0, 'person', 'chest', 'chest'], [1, 'person', 'arm'], [3, 'artery'], [5, 'artery'], [6, 'artery'], [6, 'artery', undefined, 'seal'], [8, 'artery'], [9, 'person', 'heart'], [9, 'person', 'heart', 'heart'], [12, 'heart'], [13, 'artery']] as [number, string, string?, string?][]
    const S = finishBody(plan.map(([line, place, focus, word]) => ({ line, place, time: 'day', camera: 'wide', move: 'push_in', people: [], show: [], cut: 'cut', sound: [], acts: line === 13 ? [{ do: 'slow' }] : [], ...(focus ? { focus } : {}), ...(word ? { word } : {}) }) as FilmScene), story), of = (l: number) => S.filter((s) => s.line === l).flatMap((s) => s.acts!.filter((a) => !a.now).map((a) => a.do))
    expect(of(0).filter((a) => a === 'pain')).toHaveLength(2); expect(of(1)).not.toContain('pain'); expect(of(3)).toContain('fat'); expect(of(5)).toContain('crack'); expect(of(6)).toContain('clot'); expect(of(8)).toContain('blocked'); expect(of(9)).toEqual(expect.arrayContaining(['signal_up', 'pain_arm'])); expect(of(12)).toContain('scar'); expect(of(13)).not.toContain('slow') })
  it('gives an action the ones that must come before it, already done', () => {
    const one = (o: Partial<FilmScene>): FilmScene => ({ line: 0, place: 'artery', time: 'day', camera: 'wide', move: 'push_in', people: [], show: [], cut: 'cut', sound: [], ...o })
    const S = finishBody([one({ line: 0, acts: [{ do: 'clot' }] })], { ...story, lines: [{ who: 'N', text: 'A clot forms.' }] }); expect(S[0].acts).toEqual([{ do: 'clot' }, { do: 'fat', now: true }])
  })
  it('writes with few questions, tells the writer which pictures exist, and always checks health facts', async () => {
    const asked: { k: string; sys: string; p: string }[] = []; const ask = (async (k: string, s: string, i: { system?: string; prompt: string }) => { asked.push({ k, sys: i.system ?? '', p: i.prompt }); if (s === 'filmCheck') return { bad: [] }; return { titles: ['Your Arm Is Lying'], hooks: ['a'], cast: [], lines } }) as never
    const i = input(); expect(i.truth).toBe('true'); const w = await writeStory(ask, i, { facts: ['Fat builds up in arteries.', 'A clot can block the artery.'] }); expect(w.story.lines.length).toBe(16); expect(w.story.lines.every((l) => l.who === 'N')).toBe(true)
    expect(asked.filter((a) => !a.k.includes('check')).length).toBeLessThanOrEqual(3); expect(asked[0].sys).toBe(BODY_STORY); expect(asked[0].p).toContain('Fat builds up in arteries.'); expect(BODY_STORY).toContain('a kidney cut open'); expect(storyProblems(lines, i)).toEqual([])
  })
  it('makes a full board for a Short and for a long video even when every model is down', async () => {
    const down = (async () => { throw new Error('busy') }) as never; for (const format of ['short', 'long'] as const) { const L = format === 'long' ? [...lines, ...lines.map((l) => ({ ...l })), ...lines] : lines, { board, report } = await planBoard(down, { ...story, lines: L }, input({ format, minutes: 8 })); expect(board.style).toBe('body'); expect(board.format).toBe(format === 'short' ? '9:16' : '16:9'); expect(board.scenes.length).toBeGreaterThan(L.length); expect(report.failedBatches).toBe(report.batches); expect(board.scenes.every((s) => s.people.length === 0)).toBe(true) }
  })
  it('is recommended for journeys inside the body and not for habits', () => { expect(rulePicks('What happens inside your body during a heart attack').style).toBe('body'); expect(rulePicks('Why people say sorry when it is not their fault').style).toBe('stick') })
  it('finds a place for every line on its own', () => { expect(fallbackBody(5, lines)[0].place).toBeTruthy(); expect(fallbackBody(10, lines)[0].place).toBe('brain') })
})
describe('search words without any AI', () => {
  it('names the illness and the organs, never "your"', () => { const t = bodyTopics("Your left arm hurts. It's your heart. Fat blocks one artery. A clot. Heart muscle starts to die. Call an ambulance."); expect(t.slice(0, 2)).toEqual(['heart attack', 'blood clot']); expect(t).toContain('heart'); expect(t).not.toContain('your') })
})
describe('the engine that runs on his phone', () => {
  it('loads nothing that is not shipped beside it', () => { const at = new URL('../../film/web/', import.meta.url), look = (f: string, seen = new Set<string>()): Set<string> => { if (seen.has(f)) return seen; seen.add(f); const t = readFileSync(new URL(f, at), 'utf8'); for (const m of t.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) { const s = m[1]; if (f.startsWith('vendor/')) continue; expect(s, `${f} loads ${s}`).toMatch(/^(\.{1,2}\/|three$)/); if (s.startsWith('.')) look(new URL(s, new URL(f, at)).href.slice(at.href.length), seen) } return seen }; expect(look('src/maker.js').size).toBeGreaterThan(5); expect(look('src/body.js').size).toBeGreaterThan(8) })
})
describe('the opening title', () => {
  it('keeps the big words big', () => { const p = normalisePack({ title_card: { top: 'YOUR BRAIN IS', main: 'BLAMING THE WRONG PLACE' } }, story, input(), [], []); expect(p.title_card).toEqual({ top: 'YOUR BRAIN IS BLAMING THE', main: 'WRONG PLACE' }) })
})
describe('pictures that follow the words, whatever the planner says', () => {
  const plan = async (L: string[], place: string) => { const ask = (async (_k: string, s: string, o: { prompt: string }) => { if (s !== 'filmScenes') throw new Error('down'); const m = /lines (\d+) to (\d+) only/.exec(o.prompt)!; return { scenes: Array.from({ length: +m[2] - +m[1] + 1 }, (_, i) => ({ line: +m[1] + i, place, focus: 'fear', acts: [{ do: 'pain' }, { do: 'fast' }] })) } }) as never; const { board } = await planBoard(ask, { titles: ['x'], hooks: [], cast: [], lines: L.map((text) => ({ who: 'N', text })) }, input()); return L.map((_, i) => board.scenes.filter((s) => s.line === i)) }
  it('the organ a line names wins, on any subject', async () => {
    const T: [string, string][] = [['In ten minutes, the alcohol is in your blood.', 'blood'], ['Your stomach lets it straight through.', 'stomach'], ['Now your balance goes.', 'brain'], ['Behind it, brain cells get no oxygen.', 'neuron'], ['Your lungs swell with the fight.', 'lungs'], ['Then white blood cells attack.', 'germs'], ['Nerves send the signal to your brain.', 'person'], ['A clot is stuck in an artery that feeds your brain.', 'artery']]
    for (const wrong of ['knee', 'brain', 'virus']) { const S = await plan(T.map(([t]) => t), wrong); T.forEach(([t, p], i) => { if (!(wrong === 'brain' && /brain/.test(t))) expect(S[i].every((s) => s.place === p), `${t} with ${wrong}`).toBe(true) }) } })
  it('"no pain" shows no pain, and nothing speeds up unless the line says so', async () => { const S = await plan(['You feel no pain at all.', 'Your tongue is not burning.', 'Your heart starts racing.'], 'person'); expect(S[0].concat(S[1]).flatMap((s) => s.acts!.map((a) => a.do)).filter((a) => a !== 'healthy')).toEqual([]); expect(S[2].flatMap((s) => s.acts!.map((a) => a.do))).toContain('fast') })
})
