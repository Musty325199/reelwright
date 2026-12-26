import { useCallback, useEffect, useState } from 'react'
import { SOUNDS, type RankInput, type RankTemplate, type Sound, type SoundFeel } from '@core'
import { api, apiFile, isConfigured, useConfig } from './phone'

/** One clip on his phone: the file itself while the app is open, and its stored copy so a draft survives. */
export interface Clip { id: string; name: string; url?: string; error?: string; busy?: boolean; seconds: number; from: number; to: number; moment: number; x?: number; y?: number; wipe?: boolean; /** the funny moment is picked: by the studio, by the joke writer or by him */ set: boolean; /** he moved it himself, so nothing changes it any more */ hand?: boolean; /** the times on the picture for the joke writer */ shown?: number[]; /** a clip the studio found: its key, so it is not offered twice */ found?: string; funny?: number; wx?: number; wy?: number; page?: string; /** he cut it himself, so a new tap leaves the ends alone */ cut?: boolean; poster?: string; label: string; joke: string; soundId?: string; show?: 'replay' | 'on' }
export interface RankDraft { /** the finished Short this one changes */ film?: string; template: RankTemplate; title: string; count: 3 | 5; clips: Clip[]; hook: string; hookRank: number; end: string; leadId: string; voice: string; track: string; level: 'soft' | 'normal' | 'loud'; reaction?: { url: string; name: string }; recording?: { url: string; name: string }; description?: string; tags?: string[]; pinned?: string; step: number; /** the running or finished search for clips */ find?: { id: string; title: string; page: number }; way?: 'find' | 'mine' }
export const NEW_RANK: RankDraft = { template: 'talk', title: '', count: 5, clips: [], hook: '', hookRank: 5, end: '', leadId: 'prowler', voice: 'am_puck', track: 'monkeys-spinning-monkeys', level: 'normal', step: 0 }
const KEY = 'rw.rank.draft'
export const loadRank = (): RankDraft => { try { const d = JSON.parse(localStorage.getItem(KEY) ?? 'null') as RankDraft | null; return d ? { ...NEW_RANK, ...d, clips: (d.clips ?? []).filter((c) => c.url).map((c) => ({ ...c, busy: false })) } : NEW_RANK } catch { return NEW_RANK } }
export const saveRank = (d: RankDraft) => { try { localStorage.setItem(KEY, JSON.stringify(d)) } catch { try { localStorage.setItem(KEY, JSON.stringify({ ...d, clips: d.clips.map((c) => ({ ...c, poster: undefined })) })) } catch { /* private mode */ } } }
export const clearRank = () => { try { localStorage.removeItem(KEY) } catch { /* private mode */ } }
/** the number of a clip: the first one in the list is shown first, so it has the highest number */
export const rankOf = (d: Pick<RankDraft, 'clips'>, i: number) => d.clips.length - i
export const soundRef = (id: string | undefined, all: Sound[]) => { const s = all.find((x) => x.id === id); return s && (s.url ? { url: s.url, name: s.name } : { id: s.id, name: s.name }) }
export function toInput(d: RankDraft, all: Sound[]): Record<string, unknown> {
  return { title: d.title, template: d.template, voice: d.voice, music: { track: d.track, level: d.level }, hook: { say: d.hook, rank: d.hookRank }, end: { say: d.end }, lead: soundRef(d.leadId, all), ...(d.reaction ? { reaction: d.reaction } : {}), ...(d.recording ? { recording: d.recording } : {}), pack: { description: d.description, tags: d.tags, pinned: d.pinned }, clips: d.clips.map((c, i) => ({ rank: rankOf(d, i), url: c.url, name: c.name, from: c.from, to: c.to, moment: c.moment, x: c.x, y: c.y, wipe: c.wipe, wx: c.x == null ? c.wx : undefined, wy: c.x == null ? c.wy : undefined, page: c.page, label: c.label, joke: c.joke, sound: soundRef(c.soundId, all), show: c.show })) }
}
export function fromInput(film: string, r: RankInput, all: Sound[]): RankDraft {
  const id = (s?: { id?: string; url?: string }) => s?.id ?? all.find((x) => x.url && x.url === s?.url)?.id
  return { ...NEW_RANK, film, template: r.template, title: r.title, count: r.clips.length === 3 ? 3 : 5, hook: r.hook.say, hookRank: r.hook.rank ?? r.clips.length, end: r.end.say, leadId: id(r.lead) ?? '', voice: r.voice, track: r.music.track, level: r.music.level ?? 'normal', reaction: r.reaction, recording: r.recording, description: r.pack?.description, tags: r.pack?.tags, pinned: r.pack?.pinned, step: 3, clips: [...r.clips].sort((a, b) => b.rank - a.rank).map((c) => ({ id: `${film}-${c.rank}`, name: c.name, url: c.url, seconds: c.to, from: c.from, to: c.to, moment: c.moment, x: c.x, y: c.y, wipe: c.wipe, set: true, cut: true, hand: true, wx: c.wx, wy: c.wy, page: c.page, label: c.label, joke: c.joke, soundId: id(c.sound), show: c.show })) }
}

// ---------- pictures out of a clip, on the phone
const FILES = new Map<string, string>()
export const keepFile = (id: string, f: Blob) => { FILES.set(id, URL.createObjectURL(f)) }
/** the clip as an address the phone can play: the file he picked, or its stored copy */
export async function clipSrc(c: Pick<Clip, 'id' | 'url'>): Promise<string | null> { const f = FILES.get(c.id); if (f) return f; if (!c.url) return null; try { const r = await fetch(c.url); if (!r.ok) return null; const u = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'video/mp4' })); FILES.set(c.id, u); return u } catch { return null } }
const once = (v: HTMLVideoElement, e: string, ms = 8000) => new Promise<void>((ok, no) => { const t = setTimeout(() => no(new Error(e)), ms); v.addEventListener(e, () => { clearTimeout(t); ok() }, { once: true }); v.addEventListener('error', () => { clearTimeout(t); no(new Error('error')) }, { once: true }) })
export async function openVideo(src: string): Promise<HTMLVideoElement> { const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = src; const m = once(v, 'loadeddata', 12_000); v.load(); await m; return v }
export async function seek(v: HTMLVideoElement, t: number) { const w = Math.min(Math.max(0.01, t), Math.max(0.02, v.duration - 0.05)); if (Math.abs(v.currentTime - w) < 0.005) return; const s = once(v, 'seeked', 5000); v.currentTime = w; await s }
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }
/** Where something suddenly happens, from movement. It is only a first guess: the joke writer looks at the pictures and picks the real one. */
export async function guess(v: HTMLVideoElement): Promise<{ moment: number; from: number; to: number; poster: string }> {
  const D = v.duration, n = Math.min(36, Math.max(10, Math.round(D * 3))), c = canvas(32, 32), g = c.getContext('2d', { willReadFrequently: true })!; let last: Uint8ClampedArray | undefined; const M: number[] = []
  for (let i = 0; i < n; i++) { await seek(v, (D * (i + 0.5)) / n); g.drawImage(v, 0, 0, 32, 32); const p = g.getImageData(0, 0, 32, 32).data; let s = 0; if (last) for (let k = 0; k < p.length; k += 4) s += Math.abs(p[k] - last[k]) + Math.abs(p[k + 1] - last[k + 1]); M.push(s); last = p }
  let best = 0; M.forEach((x, i) => { const edge = i < 2 || i > n - 2 ? 0.6 : 1; if (x * edge > M[best] * (best < 2 || best > n - 2 ? 0.6 : 1)) best = i }); const moment = Math.round(((D * best) / n) * 10) / 10 || D / 2
  await seek(v, moment); const q = canvas(96, 128), k = Math.max(96 / v.videoWidth, 128 / v.videoHeight); q.getContext('2d')!.drawImage(v, (96 - v.videoWidth * k) / 2, (128 - v.videoHeight * k) / 2, v.videoWidth * k, v.videoHeight * k)
  return { moment, from: Math.max(0, Math.round((moment - 3) * 10) / 10), to: Math.min(D, Math.round((moment + 4) * 10) / 10), poster: q.toDataURL('image/jpeg', 0.7) }
}
/** the small picture in the list: the funny moment itself */
export function posterOf(v: HTMLVideoElement): string | undefined { try { const q = canvas(96, 128), k = Math.max(96 / v.videoWidth, 128 / v.videoHeight); q.getContext('2d')!.drawImage(v, (96 - v.videoWidth * k) / 2, (128 - v.videoHeight * k) / 2, v.videoWidth * k, v.videoHeight * k); return q.toDataURL('image/jpeg', 0.7) } catch { return undefined } }
/** a video colour for the canvas, which cannot read var() */
const ink = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(`--v-${n}`).trim()
/** How much changes from one time to the next. The camera's own movement is taken out first, and the liveliest corners count, so a small bowl that falls is seen and a shaking phone is not. */
const small = async (v: HTMLVideoElement, T: number[]) => {
  const N = 48, E = 5, c = canvas(N, N), g = c.getContext('2d', { willReadFrequently: true })!; let last: Float32Array | undefined; const M: number[] = []
  for (const t of T) {
    await seek(v, t); g.drawImage(v, 0, 0, N, N); const p = g.getImageData(0, 0, N, N).data, G = new Float32Array(N * N); for (let k = 0; k < G.length; k++) G[k] = p[k * 4] * 0.3 + p[k * 4 + 1] * 0.59 + p[k * 4 + 2] * 0.11
    if (!last) { M.push(0); last = G; continue } let bx = 0, by = 0, low = Infinity
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { let q = 0; for (let y = E; y < N - E; y += 2) for (let x = E; x < N - E; x += 2) q += Math.abs(G[(y - dy) * N + x - dx] - last[y * N + x]); if (q < low) { low = q; bx = dx; by = dy } }
    const S = new Array<number>(36).fill(0); for (let y = E; y < N - E; y++) for (let x = E; x < N - E; x++) S[Math.min(5, Math.floor(((y - E) * 6) / (N - 2 * E))) * 6 + Math.min(5, Math.floor(((x - E) * 6) / (N - 2 * E)))] += Math.abs(G[(y - by) * N + x - bx] - last[y * N + x]); S.sort((a, b) => b - a); M.push(S[0] + S[1] + S[2]); last = G
  } return M
}
/** the step where it goes from calm to busy, or -1 when nothing stands out */
export function onset(M: number[]): number {
  const mean = (a: number, b: number) => { const L = M.slice(Math.max(1, a), b); return L.length ? L.reduce((x, y) => x + y, 0) / L.length : 0 }, mid = [...M.slice(1)].sort((x, y) => x - y)[Math.floor((M.length - 1) / 2)] ?? 0; let best = -1, most = 1.4, high = 0
  for (let i = 2; i < M.length; i++) high = Math.max(high, mean(i, i + 3)); for (let i = 2; i < M.length - 1; i++) { const a = mean(i, i + 3), r = a / (mean(i - 3, i) + mid * 0.15 + 0.01); if (a >= high * 0.45 && r > most) { most = r; best = i } } return best
}
const FRAMES = 12
/** the times worth showing: spread over the clip, and more of them where it moves most */
async function times(v: HTMLVideoElement, a: number, b: number, must?: number): Promise<number[]> {
  const n = Math.min(32, Math.max(14, Math.round((b - a) * 3))), at = (i: number) => a + ((b - a) * (i + 0.5)) / n, M = await small(v, Array.from({ length: n }, (_, i) => at(i))), T = Array.from({ length: 8 }, (_, i) => a + ((b - a) * (i + 0.1)) / 7.3); if (must != null) T.push(must)
  const gap = Math.max(0.12, (b - a) / 30); for (const i of [...M.keys()].sort((x, y) => M[y] - M[x])) { if (T.length >= FRAMES) break; if (T.every((t) => Math.abs(t - at(i)) > gap)) T.push(at(i)) }
  return T.map((t) => Math.round(Math.min(b, Math.max(0.02, t)) * 10) / 10).sort((x, y) => x - y)
}
/** The writer names a picture; the first strong change before it says when it really starts. */
export async function settle(c: Clip, moment: number, stop?: number): Promise<Partial<Clip>> {
  const D = c.seconds, T = c.shown ?? [], prev = [...T].reverse().find((t) => t < moment - 0.05) ?? moment - 1; let m = Math.min(D - 0.2, Math.max(0.05, moment)), poster = c.poster
  try { const src = await clipSrc(c); if (src) { const v = await openVideo(src), a = Math.max(0, moment - Math.min(2.2, (moment - prev) * 0.95)), b = Math.min(D - 0.05, moment + 0.1), k = Math.min(20, Math.max(3, Math.round((b - a) / 0.1))), L = Array.from({ length: k }, (_, i) => a + ((b - a) * i) / (k - 1)), M = await small(v, L); const o = onset(M), best = o > 0 ? o : Math.max(0, L.findIndex((t) => t >= moment - 0.25)); m = Math.min(D - 0.2, L[best]); await seek(v, m + 0.12); poster = posterOf(v) ?? poster; v.removeAttribute('src'); v.load() } } catch { /* the writer's time is close enough */ }
  const to = Math.min(D, Math.max(m + 1.2, stop && stop > m ? Math.min(stop + 0.4, m + 6) : m + 3.6)); return { moment: Math.round(m * 100) / 100, from: Math.max(0, Math.round((m - 2.6) * 100) / 100), to: Math.round(to * 100) / 100, set: true, poster }
}
/** One picture of all clips for the joke writer: a row per clip, twelve moments each. A moment that is already picked is framed in red. */
export async function clipSheet(d: RankDraft, onStep: (i: number) => void): Promise<{ picture: Blob; shown: Record<string, number[]> }> {
  const cw = 156, ch = 212, L = 76, pad = 5, top = 10, rows = d.clips.length, W = L + FRAMES * (cw + pad), H = top + rows * (ch + 42), c = canvas(W, H), g = c.getContext('2d')!, shown: Record<string, number[]> = {}; g.fillStyle = ink('ink'); g.fillRect(0, 0, W, H)
  for (const [i, q] of d.clips.entries()) {
    onStep(i); const src = await clipSrc(q); if (!src) throw new Error(`Clip ${rankOf(d, i)} is no longer stored. Add it again.`); const v = await openVideo(src), y = top + i * (ch + 42), T = await times(v, q.set ? Math.max(0, q.from - 0.3) : 0, q.set ? Math.min(v.duration - 0.06, q.to + 0.5) : v.duration - 0.06, q.set ? q.moment + 0.1 : undefined), red = q.set ? T.reduce((b, t, k) => (Math.abs(t - q.moment - 0.1) < Math.abs(T[b] - q.moment - 0.1) ? k : b), 0) : -1; shown[q.id] = T
    g.fillStyle = ink('n3'); g.font = '800 66px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(String(rankOf(d, i)), L / 2, y + ch / 2 + 26)
    for (const [k, t] of T.entries()) { await seek(v, t); const x = L + k * (cw + pad), s = Math.max(cw / v.videoWidth, ch / v.videoHeight), f = Math.min(cw / v.videoWidth, ch / v.videoHeight); g.save(); g.beginPath(); g.rect(x, y, cw, ch); g.clip(); g.fillStyle = ink('black'); g.fillRect(x, y, cw, ch); const z = v.videoWidth > v.videoHeight ? f * 1.25 : s; g.drawImage(v, x + (cw - v.videoWidth * z) / 2, y + (ch - v.videoHeight * z) / 2, v.videoWidth * z, v.videoHeight * z); g.restore(); if (k === red) { g.strokeStyle = ink('ring'); g.lineWidth = 8; g.strokeRect(x + 4, y + 4, cw - 8, ch - 8) } g.fillStyle = k === red ? ink('funny') : ink('white'); g.font = '600 24px system-ui, sans-serif'; g.fillText(`${t.toFixed(1)}s`, x + cw / 2, y + ch + 28) }
    v.removeAttribute('src'); v.load()
  }
  return { picture: await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('The picture could not be made.'))), 'image/jpeg', 0.88)), shown }
}

// ---------- sounds
export const soundFile = (s: Sound): string | (() => Promise<string | null>) => (s.url ? () => apiFile(s.url!) : `${import.meta.env.BASE_URL}sounds/${s.id}.mp3`)
type Mine = { key: string; name: string; feel?: SoundFeel; url: string }
export function useSounds() {
  const cfg = useConfig(); const [mine, setMine] = useState<Sound[]>([]); const load = useCallback(async () => { if (!isConfigured(cfg)) return; const r = await api<{ tracks: Mine[] }>('/sounds'); if (r.ok) setMine((r.body.tracks ?? []).map((t) => ({ id: `mine-${t.key}`, name: t.name.replace(/\.[a-z0-9]{2,4}$/i, ''), feel: t.feel ?? 'fail', seconds: 0, url: t.url }))) }, [cfg]); useEffect(() => { void load() }, [load])
  return { all: [...SOUNDS, ...mine], mine, reload: load }
}

// ---------- found clips he has already seen, so a new search brings new ones
const SEEN = 'rw.rank.seen'
export const seenKeys = (): string[] => { try { return JSON.parse(localStorage.getItem(SEEN) ?? '[]') as string[] } catch { return [] } }
export const addSeen = (k: string[]) => { try { localStorage.setItem(SEEN, JSON.stringify([...new Set([...seenKeys(), ...k])].slice(-400))) } catch { /* private mode */ } }
