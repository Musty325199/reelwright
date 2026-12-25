import { describe, expect, it } from 'vitest'
import { keepContinuity, normaliseScene, type CastMember, type FilmScene, type StoryLine } from '../src'
const cast: CastMember[] = [{ id: 'VICTOR', role: 'boss', skin: 'light', hair: 'black', voice: 'am_fenrir' }, { id: 'SAM', role: 'old_man', skin: 'dark', hair: 'grey', voice: 'bm_george' }, { id: 'TOLA', role: 'boy', skin: 'brown', hair: 'black', voice: 'am_puck' }]
const L = (...t: string[]): StoryLine[] => t.map((text) => ({ who: 'N', text }))
const sc = (line: number, who: [string, string, string?][], o: Partial<FilmScene> = {}): FilmScene => ({ line, place: 'park', time: 'day', camera: 'wide', move: 'push_in', cut: 'cut', show: [], sound: [], people: who.map(([w, pose, hold], i) => ({ who: w, at: (['left', 'right', 'center'] as const)[i], pose, feel: 'calm', ...(hold ? { hold } : {}) })), ...o })
const p = (s: FilmScene, w: string) => s.people.find((x) => x.who === w)
describe('what stays true between pictures', () => {
  const lines = L('Sam held out his lunch.', 'Sam gave Victor the lunch and sat beside him.', 'Victor cried.', '"I was rich," Victor said.', 'Now two men give lunch away.')
  const raw = [sc(0, [['SAM', 'reach', 'box'], ['VICTOR', 'sit']]), sc(1, [['SAM', 'reach', 'lunchbox'], ['VICTOR', 'sit']]), sc(2, [['VICTOR', 'sad']], { camera: 'medium' }), sc(3, [['VICTOR', 'explain'], ['SAM', 'sit']]), sc(4, [['VICTOR', 'hold'], ['SAM', 'hold'], ['TOLA', 'cheer']])]
  const S = keepContinuity(raw, lines, cast)
  it('a lunch that is given stays with the one who got it, as the same box', () => { expect(p(S[0], 'SAM')!.hold).toBe('lunchbox'); expect(S.slice(0, 2).some((s) => p(s, 'SAM')?.give?.to === 'VICTOR')).toBe(true); expect(p(S[2], 'VICTOR')!.hold).toBe('lunchbox'); expect(p(S[3], 'VICTOR')!.hold).toBe('lunchbox'); expect(p(S[3], 'SAM')!.hold).toBeUndefined() })
  it('nobody pops up: two men are two men', () => { expect(S[4].people.map((x) => x.who).sort()).toEqual(['SAM', 'VICTOR']) })
  it('who sat down stays seated', () => { for (const s of S.slice(0, 4)) { const v = p(s, 'VICTOR')!; expect(v.seat || v.pose.startsWith('sit')).toBeTruthy() } })
  it('running it twice changes nothing', () => { expect(keepContinuity(S, lines, cast)).toEqual(S) })
  it('the original scenes are not touched', () => { expect(raw[4].people.length).toBe(3) })
  it('a number over a head stays until it changes', () => { const r = [sc(0, [['SAM', 'stand']]), sc(1, [['SAM', 'stand']]), sc(2, [['SAM', 'stand']])]; r[0].people[0].badge = '3 WORDS'; r[2].people[0].badge = '2 WORDS'; expect(keepContinuity(r, L('Sam had three words.', 'Sam waited.', 'Sam spoke.'), cast).map((s) => s.people[0].badge)).toEqual(['3 WORDS', '3 WORDS', '2 WORDS']) })
  it('badges are only for the blocky look and are kept short', () => { const q = { line: 0, place: 'park', people: [{ who: 'SAM', pose: 'stand', badge: 'twelve years left to live' }] }; expect(normaliseScene(q, L('Sam walked.'), cast, 'blocky')!.people[0].badge!.length).toBeLessThanOrEqual(14); expect(normaliseScene(q, L('Sam walked.'), cast, 'stick')!.people[0].badge).toBeUndefined() })
})
