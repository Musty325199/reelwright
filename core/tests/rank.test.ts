import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import worker, { type Env, type KV } from '../../worker/src/index'
import { checkRank, giveSounds, jokePrompt, rankFiles, rankPack, rankParts, readJokes, SOUNDS, soundByName, type RankInput } from '../src/rank'
import { filmIndex, loadFilm, rankReady, rankStart } from '../src/filmjob'
import { MUSIC } from '../src/music'

const url = (n: number) => `https://w.example/f/${String(n).repeat(32)}`
const input = (n = 5, o: Record<string, unknown> = {}) => ({ title: 'Ranking FUNNIEST Cat Moments', template: 'talk', voice: 'am_puck', music: { track: 'monkeys-spinning-monkeys' }, hook: { say: "Bruh, don't lean.", rank: n }, end: { say: 'Subscribe, or your plate is next.' }, clips: Array.from({ length: n }, (_, i) => ({ rank: n - i, url: url(n - i), name: `c${n - i}`, from: 0, to: 6, moment: 3, x: 0.4, y: 0.2, label: 'Free swim', joke: 'He was only checking the temperature.', sound: { id: SOUNDS[i].id } })), ...o })
const good = (o: unknown) => { const r = checkRank(o); if (!r.ok) throw new Error(r.message); return r.input }
const bad = (o: unknown) => { const r = checkRank(o); return r.ok ? '' : r.message }
const change = (f: (c: Record<string, unknown>) => void, rank = 3) => { const x = input(); f(x.clips.find((c) => c.rank === rank)!); return x }
const ANSWER = `HOOK: Bruh, don't lean.\nHOOK CLIP: 5\n5 LABEL: Free swim\n5 JOKE: He was only checking the temperature.\n5 SOUND: Boo womp\n4 LABEL: Free show\n4 JOKE: The squirrel came to dance. Nobody say anything.\n4 SOUND: Nerd emoji\n3 LABEL: Bad service\n3 JOKE: One star. No refills.\n3 SOUND: Metal pipe\n2 LABEL: Who is this?\n2 JOKE: He's losing an argument to a pillow.\n2 SOUND: What the hell boy\n1 LABEL: Nobody eats\n1 JOKE: She got steak, he got a tomato, so nobody eats.\n1 SOUND: Vine boom\nEND: Subscribe, or your plate is next.\nDESCRIPTION: She got steak. Which cat was the funniest?\nTAGS: Funny Cats, cat fails, ranking\nCOMMENT: Would you give your cat a tomato?`

describe('Ranking Short: his answers are checked', () => {
  it('K1 takes 5 or 3 clips and always plays the highest number first', () => { expect(good(input(5)).clips.map((c) => c.rank)).toEqual([5, 4, 3, 2, 1]); expect(good({ ...input(3), clips: input(3).clips.reverse() }).clips.map((c) => c.rank)).toEqual([3, 2, 1]); expect(bad({ ...input(5), clips: input(5).clips.slice(0, 4) })).toMatch(/3 or 5/) })
  it('K2 says in plain words what is missing', () => {
    expect(bad({ ...input(), title: '' })).toMatch(/title/); expect(bad(change((c) => { c.url = 'blob:x' }))).toMatch(/Clip 3 is not uploaded/); expect(bad(change((c) => { c.to = 0.3 }))).toMatch(/Clip 3 is too short/); expect(bad(change((c) => { c.moment = 9 }))).toMatch(/Tap the funny moment of clip 3/)
    expect(bad(change((c) => { c.joke = '' }))).toMatch(/Clip 3 has no joke/); expect(bad(change((c) => { c.joke = 'a '.repeat(25) }))).toMatch(/too long/); expect(bad({ ...input(), hook: { say: '' } })).toMatch(/first line/); expect(bad(null)).toMatch(/title/)
  })
  it('K3 only takes files from the studio, known sounds and known music', () => { const r = good({ ...change((c) => { c.sound = { id: 'nope' } }), music: { track: 'x' }, reaction: { url: 'https://evil.example/a.mp4' }, recording: { url: 'file:///etc/passwd' }, template: 'zzz', voice: '$(rm)' }); expect(r.clips.find((c) => c.rank === 3)!.sound).toBeUndefined(); expect(MUSIC.some((m) => m.id === r.music.track)).toBe(true); expect(r.reaction).toBeUndefined(); expect(r.recording).toBeUndefined(); expect(r.template).toBe('talk'); expect(r.voice).toBe('am_puck'); expect(bad(change((c) => { c.url = 'https://evil.example/f/x' }))).toMatch(/not uploaded/) })
  it('K4 keeps his own sound, his tap, and taking out old writing', () => { const r = good(change((c) => { c.sound = { url: url(9), name: 'Mama' }; c.wipe = true })), c = r.clips.find((x) => x.rank === 3)!; expect(c).toMatchObject({ sound: { url: url(9), name: 'Mama' }, wipe: true, x: 0.4, y: 0.2 }) })
})
describe('Ranking Short: the joke prompt and the pasted answer', () => {
  it('K5 the prompt names every sound but the ones kept for before number 1, and asks for every number', () => { const p = jokePrompt({ title: 'Ranking FUNNIEST Cat Moments', count: 5 }); for (const s of SOUNDS) expect(p.includes(s.name), s.name).toBe(s.feel !== 'lead'); for (const n of [5, 4, 3, 2, 1]) expect(p).toContain(`${n} JOKE:`); expect(jokePrompt({ title: 'x y', count: 3 })).not.toContain('4 JOKE:') })
  it('K6 reads a clean answer whole', () => { const j = readJokes(ANSWER, 5); expect(j.missing).toEqual([]); expect(j.hook).toBe("Bruh, don't lean."); expect(j.hookRank).toBe(5); expect(j.ranks[1].joke).toBe('She got steak, he got a tomato, so nobody eats.'); expect(j.ranks[2].sound?.id).toBe('what-the-hell-boy'); expect(j.ranks[4].label).toBe('Free show'); expect(j.tags).toEqual(['funny cats', 'cat fails', 'ranking']); expect(j.pinned).toMatch(/tomato/) })
  it('K7 reads it with bold, bullets, a code block, curly quotes, or numbers on their own line', () => {
    const md = '```\n' + ANSWER.split('\n').map((l) => `- **${l.replace(':', ':**')}`).join('\n') + '\n```'; const a = readJokes(ANSWER, 5), b = readJokes(md.replace(/'/g, '’'), 5); expect(b.missing).toEqual([]); expect(b.ranks[1].joke).toBe(a.ranks[1].joke); expect(b.hook).toBe(a.hook)
    const split = readJokes('Hook: Bruh, no.\n\n**Number 3**\nLabel: Oops\nJoke: One star. No refills.\nSound: Bruh\n\n2.\nJoke: He is fine.\n\n1)\nJoke: She is not.', 3); expect(split.missing).toEqual([]); expect(split.ranks[3]).toMatchObject({ label: 'Oops', joke: 'One star. No refills.' }); expect(split.ranks[1].joke).toBe('She is not.')
  })
  it('K8 says exactly which joke is missing', () => { expect(readJokes(ANSWER.replace(/3 JOKE:.*\n/, ''), 5).missing).toEqual(['the joke of number 3']); expect(readJokes('hello', 3).missing).toHaveLength(4) })
})
describe('Ranking Short: sounds', () => {
  it('K9 every sound on the shelf is really in the studio', () => { expect(SOUNDS).toHaveLength(20); for (const s of SOUNDS) expect(existsSync(new URL(`../../film/sounds/${s.id}.mp3`, import.meta.url)), s.id).toBe(true) })
  it('K10 never the same sound twice, and never a before-number-1 sound on a number', () => { const v = soundByName('vine boom')!, g = giveSounds([v, v, undefined, v, undefined]); expect(g[0].id).toBe('vine-boom'); expect(new Set(g.map((s) => s.id)).size).toBe(5); expect(g.every((s) => s.feel !== 'lead')).toBe(true) })
})
describe('Ranking Short: what is made and posted', () => {
  it('K11 the voice reads hook, every joke, end, in order', () => { const f = rankFiles(good(input())); expect(f.parts).toEqual(['hook', '5', '4', '3', '2', '1', 'end']); expect(f.script.lines).toHaveLength(7); expect(f.rank.musicUrl).toMatch(/monkeys-spinning-monkeys\.mp3$/); expect(rankFiles(good({ ...input(), music: { track: 'none' } })).rank).not.toHaveProperty('musicUrl'); expect(rankParts(good(input()))[1].text).toMatch(/temperature/) })
  it('K12 title is not shouted, and the music is credited', () => { const p = rankPack(good(input())); expect(p.titles[0]).toBe('Ranking Funniest Cat Moments'); expect(p.description).toMatch(/Kevin MacLeod/); expect(p.pinned).toBeTruthy(); expect(p.tags.length).toBeGreaterThan(3); expect(rankPack(good({ ...input(), music: { track: 'none' } })).description).not.toMatch(/MacLeod/) })
})

const mem = () => { const m = new Map<string, string>(); return { m, read: async (p: string) => m.get(p) ?? null, write: async (p: string, s: string) => void m.set(p, s), list: async (d: string) => [...m.keys()].filter((k) => k.startsWith(d)), remove: async (p: string) => void m.delete(p) } as any }
describe('Ranking Short: the job', () => {
  const now = () => '2026-12-26T20:00:00.000Z', id = 'abc123def456'
  it('K13 starts, writes the files, finishes, and shows as a ranking', async () => {
    const fs = mem(), r = await rankStart({ fs, now }, id, input()); expect(r.ok).toBe(true); expect(r.film).toMatchObject({ state: 'running', stage: 'board' }); expect(JSON.parse(fs.m.get(`films/${id}/parts.json`)!)).toHaveLength(7)
    await expect(rankStart({ fs, now }, id, input())).rejects.toThrow(/still working/)
    const f = await rankReady(fs, now, id, { seconds: 28.3, files: { video: { assetId: 1, name: 'v.mp4', size: 5 }, thumb1: { assetId: 2, name: 't.jpg', size: 5 } } as never }); expect(f.state).toBe('done'); expect(f.pack?.titles[0]).toMatch(/Cat Moments/); expect(filmIndex([f])[0]).toMatchObject({ rank: true, format: 'short', state: 'done' })
    const again = await rankStart({ fs, now }, id, change((c) => { c.joke = 'He is losing to a cushion.' }, 2)); expect(again.film.rank?.clips.find((c) => c.rank === 2)?.joke).toMatch(/cushion/); expect(again.film.boardRev).toBeGreaterThan(r.film.boardRev!)
  })
  it('K14 a wrong input stops with the reason, and nothing of a normal video can be overwritten', async () => {
    const fs = mem(), r = await rankStart({ fs, now }, id, { ...input(), title: '' }); expect(r.ok).toBe(false); expect(r.film.state).toBe('failed'); expect(r.film.message).toMatch(/title/)
    fs.m.set('films/other1234567/film.json', JSON.stringify({ id: 'other1234567', rev: 1, state: 'done', input: {} })); await expect(rankStart({ fs, now }, 'other1234567', input())).rejects.toThrow(/not a ranking/); expect((await loadFilm(fs, 'other1234567'))?.state).toBe('done')
  })
})
describe('Ranking Short: the server', () => {
  const setup = () => { const m = new Map<string, string>(), ttl = new Map<string, number | undefined>(), sent: { inputs: Record<string, string> }[] = []; const kv = { get: async (k: string, t?: string) => { const v = m.get(k); return v == null ? null : t === 'stream' ? new Response(v).body : v }, put: async (k: string, v: any, o?: { expirationTtl?: number }) => { m.set(k, typeof v === 'string' ? v : await new Response(v).text()); ttl.set(k, o?.expirationTtl) }, delete: async (k: string) => void m.delete(k) } as unknown as KV
    const env = { APP_PASSPHRASE: 'pass pass pass', GITHUB_TOKEN: 't', GH_REPO: 'a/b', ALLOWED_ORIGIN: 'https://x.example', LOCK: kv } as Env, fetch = (async (u: any, o: any) => { if (String(u).endsWith('/dispatches')) { sent.push(JSON.parse(o.body)); return new Response(null, { status: 204 }) } return new Response('{}', { status: 404 }) }) as typeof globalThis.fetch
    const call = (path: string, o: { method?: string; body?: string; pass?: string; len?: number } = {}) => worker.fetch(new Request(`https://w.example${path}`, { method: o.method ?? 'POST', body: o.method === 'GET' ? undefined : o.body, headers: { 'x-passphrase': o.pass ?? 'pass pass pass', 'cf-connecting-ip': '1.1.1.1', 'content-length': String(o.len ?? o.body?.length ?? 0) } }), env, undefined, { fetch, now: () => 1_800_000_000_000 }); return { m, ttl, sent, call } }
  it('K15 a new ranking starts one job, and a change starts "fix"', async () => { const s = setup(), r = await s.call('/films', { body: JSON.stringify({ rank: input() }) }); expect(r.status).toBe(202); const { id } = (await r.json()) as { id: string }; expect(s.sent[0].inputs.stage).toBe('board'); expect(JSON.parse(s.sent[0].inputs.payload).rank.clips).toHaveLength(5); expect((await s.call(`/films/${id}/step`, { body: JSON.stringify({ step: 'rank', rank: input(), again: true }) })).status).toBe(202); expect(s.sent[1].inputs.stage).toBe('fix') })
  it('K16 clips are kept two weeks; his own sounds stay until he removes them', async () => {
    const s = setup(), body = 'x'.repeat(3000), c = await s.call('/upload?kind=clip&name=cat.mp4', { body }); expect(c.status).toBeLessThan(300); expect([...s.ttl.entries()].find(([k]) => k.startsWith('file:'))![1]).toBe(14 * 86_400)
    expect((await s.call('/upload?kind=sound&name=Mama&feel=laugh', { body })).status).toBeLessThan(300); const l = (await (await s.call('/sounds', { method: 'GET' })).json()) as { tracks: { key: string; name: string; feel: string }[] }; expect(l.tracks).toHaveLength(1); expect(l.tracks[0]).toMatchObject({ name: 'Mama', feel: 'laugh' }); expect(s.ttl.get(`file:${l.tracks[0].key}`)).toBeUndefined()
    expect((await s.call('/sounds/remove', { body: JSON.stringify({ key: l.tracks[0].key }) })).status).toBe(200); expect(s.m.has(`file:${l.tracks[0].key}`)).toBe(false)
  })
  it('K17 a clip over 25 MB is refused with what to do, and nothing works without the passphrase', async () => { const s = setup(), r = await s.call('/upload?kind=clip', { body: 'x'.repeat(3000), len: 26 * 1024 * 1024 }); expect(r.status).toBe(413); expect(((await r.json()) as { message: string }).message).toMatch(/shorter/); expect((await s.call('/films', { body: JSON.stringify({ rank: input() }), pass: 'no' })).status).toBe(401); expect(s.sent).toHaveLength(0) })
})
