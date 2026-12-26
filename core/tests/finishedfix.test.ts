import { describe, expect, it } from 'vitest'
import { filmApproveScript, filmBoardReady, filmDone, filmFix, filmRender, filmStory, loadFilm, type Ask } from '../src'
const mem = () => { const m = new Map<string, string>(); return { m, read: async (p: string) => m.get(p) ?? null, write: async (p: string, t: string) => void m.set(p, t) } }
const no: Ask = (async () => { throw new Error('no AI') }) as never; let n = 0; const now = () => new Date(1e12 + n++ * 1000).toISOString(), id = 'jfinish01'
const script = Array.from({ length: 30 }, (_, i) => `The court found one more thing in the vault number ${i + 1} that day.\n[photo: court building ${i} | old court]`).join('\n')
describe('one scene of a finished video', () => {
  it('can be changed: same script, same voice, and the video is made again', async () => {
    const fs = mem(), d = { ask: no, fs, now }
    await filmStory(d as never, id, { idea: 'the vault', lines: script, format: 'long', style: 'real', truth: 'true' }); let r = await loadFilm(fs, id); expect(r?.waitingFor).toBe('script')
    expect((await filmApproveScript(d as never, id, { hash: r!.story!.hash })).ok).toBe(true); await filmBoardReady(fs, now, id, { seconds: 200, files: { voice: { assetId: 1, name: 'voice.m4a', bytes: 9 } } as never })
    r = await loadFilm(fs, id); expect((await filmRender(fs, now, id, { boardRev: r!.boardRev })).ok).toBe(true); await filmDone(fs, now, id, { files: { video: { assetId: 2, name: 'video.mp4', bytes: 9 } } as never, credits: 'Scene 1: x' })
    r = await loadFilm(fs, id); expect(r?.state).toBe('done'); const text = r!.story!.text, S = JSON.parse((await fs.read(`films/${id}/storyboard.json`))!).scenes
    const q = S.findIndex((s: { image?: unknown }, i: number) => i !== 2 && s.image); expect(r!.scenes![q].what).toMatch(/^picture:/)
    const x = await filmFix(d as never, id, [{ scene: 2, note: '[photo: poker chips table]' }, { scene: q, note: '' }]); expect([...x.changed].sort()).toEqual([2, q].sort()); expect(x.film.files?.video).toBeTruthy()
    const T = JSON.parse((await fs.read(`films/${id}/storyboard.json`))!).scenes; expect(T).toHaveLength(S.length); expect(T[2].image.search).toBe('poker chips table'); expect(T[2].line).toBe(S[2].line); expect(T.filter((_: unknown, i: number) => i !== 2 && i !== q)).toEqual(S.filter((_: unknown, i: number) => i !== 2 && i !== q))
    await filmBoardReady(fs, now, id, { seconds: 200 }); r = await loadFilm(fs, id); expect(r?.waitingFor).toBe('scenes'); expect(r?.story?.text).toBe(text); expect((await filmRender(fs, now, id, { boardRev: r!.boardRev })).ok).toBe(true)
  })
})
