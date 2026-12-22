import { useSyncExternalStore } from 'react'
/**
 * Client for the phone-run Worker. The Worker address and the passphrase live on THIS phone only: the passphrase is kept for the visit (sessionStorage)
 * unless "remember on this phone" is on (localStorage). It is sent in the X-Passphrase header and never put in a URL. No GitHub token or API key is ever in the app.
 */
export type Kind = 'topics' | 'research' | 'script' | 'render'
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

export interface SavedJob { id: string; kind: Kind; label: string; at: string; from?: string }
export const loadJobs = (): SavedJob[] => safe(() => JSON.parse(localStorage.getItem(JOBS) ?? '[]') as SavedJob[], [])
export const saveJob = (j: SavedJob) => { const all = [j, ...loadJobs().filter((x) => x.id !== j.id)].slice(0, 40); safe(() => localStorage.setItem(JOBS, JSON.stringify(all)), undefined); return all }
export const forgetJob = (id: string) => { const all = loadJobs().filter((x) => x.id !== id); safe(() => localStorage.setItem(JOBS, JSON.stringify(all)), undefined); return all }

export interface Status { id: string; kind?: Kind; state: 'queued' | 'running' | 'waiting' | 'done' | 'failed'; step?: string; message?: string; waitingFor?: 'facts_approval' | 'script_approval'; updatedAt?: string; release?: { name: string; bytes?: number } }
export const STATE_LABEL: Record<Status['state'], string> = { queued: 'Waiting to start', running: 'Working', waiting: 'Needs you', done: 'Done', failed: 'Stopped' }
export const KIND_LABEL: Record<Kind, string> = { topics: 'Find topics', research: 'Research', script: 'Script', render: 'Video' }
