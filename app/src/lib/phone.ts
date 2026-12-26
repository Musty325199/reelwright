import { useSyncExternalStore } from 'react'
/**
 * Client for the phone-run Worker. The Worker address and the passphrase live on THIS phone only: the passphrase is kept for the visit (sessionStorage)
 * unless "remember on this phone" is on (localStorage). It is sent in the X-Passphrase header and never put in a URL. No GitHub token or API key is ever in the app.
 */
export type Kind = 'topics' | 'research' | 'script' | 'plan' | 'render'
/** The private repository the jobs live in. Used only to link to GitHub's own upload page; no access happens from here. */
export const JOBS_REPO = 'Musty325199/reelwright-jobs'
export interface Config { url: string; passphrase: string; remember: boolean }
const CFG = 'rw.phone.cfg', PASS = 'rw.phone.pass', JOBS = 'rw.phone.jobs'
const safe = <T,>(f: () => T, d: T): T => { try { return f() } catch { return d } }
const load = (): Config => {
  const c = safe(() => JSON.parse(localStorage.getItem(CFG) ?? '{}') as Partial<Config>, {}); const remember = !!c.remember
  return { url: c.url ?? '', remember, passphrase: safe(() => (remember ? localStorage : sessionStorage).getItem(PASS) ?? '', '') }
}
let cfg = load(); const subs = new Set<() => void>()
export const setConfig = (p: Partial<Config>) => {
  const prev = cfg; cfg = { ...cfg, ...p, url: (p.url ?? cfg.url).trim().replace(/\/+$/, '') }
  safe(() => { localStorage.setItem(CFG, JSON.stringify({ url: cfg.url, remember: cfg.remember })); localStorage.removeItem(PASS); sessionStorage.removeItem(PASS); (cfg.remember ? localStorage : sessionStorage).setItem(PASS, cfg.passphrase) }, undefined)
  void prev; subs.forEach((f) => f())
}
export const forgetPassphrase = () => setConfig({ passphrase: '', remember: false })
export const useConfig = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => cfg)
export const isConfigured = (c: Config) => /^https:\/\/[^\s/]+$/.test(c.url) && c.passphrase.length > 0

export interface Reply<T = Record<string, unknown>> { ok: boolean; status: number; body: T; message?: string }
/** One call to the Worker. Turns every failure into a plain sentence. */
export async function api<T = Record<string, unknown>>(path: string, init: { method?: 'GET' | 'POST'; body?: unknown } = {}): Promise<Reply<T>> {
  if (!isConfigured(cfg)) return { ok: false, status: 0, body: {} as T, message: 'Add the Worker address and your passphrase first.' }
  let r: Response
  try { r = await fetch(`${cfg.url}${path}`, { method: init.method ?? 'GET', headers: { 'x-passphrase': cfg.passphrase, ...(init.body ? { 'content-type': 'application/json' } : {}) }, body: init.body ? JSON.stringify(init.body) : undefined, cache: 'no-store' }) }
  catch { return { ok: false, status: 0, body: {} as T, message: 'Could not reach the Worker. Check the address and your connection.' } }
  let body = {} as T; try { body = (await r.json()) as T } catch { /* not json */ }
  const m = (body as { message?: string }).message
  if (r.ok) return { ok: true, status: r.status, body }
  const msg = r.status === 401 ? 'Wrong passphrase.' : r.status === 429 ? (m ?? 'Too many wrong passphrases. Wait and try again.') : r.status === 503 ? 'The Worker is not fully set up yet. Run the self-test steps in SETUP.md.' : (m ?? `The Worker answered ${r.status}.`)
  return { ok: false, status: r.status, body, message: msg }
}

/** Sends a file from this phone to the studio's private store. */
export async function upload(file: Blob, kind: 'voice' | 'music' | 'clip' | 'sound', name: string, extra = ''): Promise<Reply<{ url: string; name: string; key: string }>> {
  const none = { url: '', name: '', key: '' }; if (!isConfigured(cfg)) return { ok: false, status: 0, body: none, message: 'Connect this phone to your studio first.' }; if (file.size > 25 * 1024 * 1024) return { ok: false, status: 413, body: none, message: kind === 'clip' ? 'That clip is over 25 MB. Cut it shorter in Photos first, then add it again.' : 'That file is over 25 MB. Send it as an MP3 or M4A.' }
  try { const r = await fetch(`${cfg.url}/upload?kind=${kind}&name=${encodeURIComponent(name)}${extra}`, { method: 'POST', headers: { 'x-passphrase': cfg.passphrase, 'content-type': file.type || 'application/octet-stream' }, body: file }); const b = (await r.json()) as { url: string; name: string; key: string; message?: string }; return r.ok ? { ok: true, status: r.status, body: b } : { ok: false, status: r.status, body: none, message: b.message ?? 'It could not be uploaded.' } }
  catch { return { ok: false, status: 0, body: none, message: 'The upload stopped. Check your connection and try again.' } }
}
/** A stored file as an address the phone can play. */
export async function apiFile(url: string): Promise<string | null> { try { const r = await fetch(url); if (!r.ok) return null; return URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'audio/mpeg' })) } catch { return null } }

export interface SavedJob { id: string; kind: Kind; label: string; at: string; from?: string }
export const loadJobs = (): SavedJob[] => safe(() => JSON.parse(localStorage.getItem(JOBS) ?? '[]') as SavedJob[], [])
export const saveJob = (j: SavedJob) => { const all = [j, ...loadJobs().filter((x) => x.id !== j.id)].slice(0, 40); safe(() => localStorage.setItem(JOBS, JSON.stringify(all)), undefined); return all }
export const forgetJob = (id: string) => { const all = loadJobs().filter((x) => x.id !== id); safe(() => localStorage.setItem(JOBS, JSON.stringify(all)), undefined); return all }

export interface Status { id: string; kind?: Kind; state: 'queued' | 'running' | 'waiting' | 'done' | 'failed'; step?: string; message?: string; waitingFor?: 'facts_approval' | 'script_approval'; updatedAt?: string; release?: { name: string; bytes?: number } }
export const STATE_LABEL: Record<Status['state'], string> = { queued: 'Waiting to start', running: 'Working', waiting: 'Needs you', done: 'Done', failed: 'Stopped' }
export const KIND_LABEL: Record<Kind, string> = { topics: 'Find topics', research: 'Research', script: 'Script', plan: 'Shots', render: 'Video' }

/** A picture from the Worker (it needs the passphrase header, so an <img src> cannot fetch it directly). Returns an object URL, cached for the visit. */
const blobs = new Map<string, string>()
export async function apiImage(path: string): Promise<string | null> {
  if (!isConfigured(cfg)) return null; const hit = blobs.get(path); if (hit) return hit
  try { const r = await fetch(`${cfg.url}${path}`, { headers: { 'x-passphrase': cfg.passphrase } }); if (!r.ok) return null; const u = URL.createObjectURL(await r.blob()); blobs.set(path, u); return u } catch { return null }
}

export interface ShotCandidate { id: string; kind: 'video' | 'image'; title?: string; creator?: string; license: string; page?: string; thumbFile?: string }
export type ShotChoiceT = { type: 'candidate'; id: string } | { type: 'card' } | { type: 'upload'; file?: string }
export interface ShotEntryT { sentence: number; text: string; mode: string; fallback: string; why: string; choice: { type: 'candidate'; id: string } | { type: 'card' } | { type: 'upload' }; locked: boolean; uploadFile?: string; slot: boolean; candidates: ShotCandidate[] }
export interface ShotsT { jobId: string; scriptJob?: string; rev: number; savedAt?: string; entries: ShotEntryT[] }
export interface UploadsT { files: { name: string; size: number; usable: boolean }[] }
export interface PackageT {
  titles: { text: string; factIds: string[]; basis: string }[]; description: string; tags: string[]; tagsLine: string; hashtags: string[]; pinnedComment: string
  chapters: { seconds: number; time: string; title: string }[]; thumbnail: { text: string; textBasis: string; sentence: number; seconds: number; reason: string } | null; thumbnailFile: string | null; notes: string[]; videoSeconds?: number
}
