import { useCallback, useEffect, useRef, useState } from 'react'
import type { FilmInput, FilmPack, FilmRecord, TopicSearch } from '@core'
import { api, isConfigured, useConfig } from './phone'
export type Film = Omit<Partial<FilmRecord>, 'state'> & { id: string; state: FilmRecord['state'] | 'queued'; stopping?: boolean; pack?: FilmPack }
export interface FilmRow { id: string; title: string; state: FilmRecord['state']; stage: FilmRecord['stage']; waitingFor?: 'script' | 'scenes' | 'writer'; retryAt?: string; step?: string; message?: string; style: FilmInput['style']; format: FilmInput['format']; seconds?: number; channel?: string; updatedAt: string; thumb?: boolean; rank?: boolean }
export const STYLE_NAME: Record<FilmInput['style'], string> = { stick: 'Stickman', blocky: 'Blocky 3D', real: 'Real images', body: 'Inside the body' }
/** Films started on this phone that GitHub has not written to the list yet. */
const KEY = 'rw.films.new'; type Fresh = { id: string; title: string; at: number; rank?: boolean }
export const fresh = (): Fresh[] => { try { return (JSON.parse(localStorage.getItem(KEY) ?? '[]') as Fresh[]).filter((f) => Date.now() - f.at < 30 * 60_000) } catch { return [] } }
export const addFresh = (f: Fresh) => { try { localStorage.setItem(KEY, JSON.stringify([f, ...fresh()].slice(0, 10))) } catch { /* private mode */ } }
const dropFresh = (id: string) => { try { localStorage.setItem(KEY, JSON.stringify(fresh().filter((f) => f.id !== id))) } catch { /* private mode */ } }
/** Asks again every few seconds while something is happening, and stops when the screen is hidden or everything is waiting for the owner. */
function usePoll(run: () => Promise<boolean>, deps: unknown[]) {
  const cb = useRef(run); cb.current = run
  useEffect(() => { let t = 0, off = false; const go = async () => { if (off) return; const busy = document.hidden ? true : await cb.current(); if (!off) t = window.setTimeout(go, busy ? 7000 : 45_000) }; void go(); const v = () => { if (!document.hidden) { clearTimeout(t); void go() } }; document.addEventListener('visibilitychange', v); return () => { off = true; clearTimeout(t); document.removeEventListener('visibilitychange', v) } }, deps) // eslint-disable-line react-hooks/exhaustive-deps
}
export function useFilms() {
  const cfg = useConfig(); const [films, setFilms] = useState<FilmRow[] | null>(null); const [error, setError] = useState('')
  const load = useCallback(async () => { if (!isConfigured(cfg)) return false; const r = await api<{ films: FilmRow[] }>('/films'); if (!r.ok) { setError(r.message ?? 'Could not load.'); return false } setError(''); const known = new Set(r.body.films.map((f) => f.id)); const f = fresh().filter((x) => !known.has(x.id)); setFilms([...f.map((x) => ({ id: x.id, title: x.title, state: 'running' as const, stage: (x.rank ? 'board' : 'story') as 'board' | 'story', step: 'Starting', style: 'stick' as const, ...(x.rank ? { rank: true } : {}), format: 'short' as const, updatedAt: new Date(x.at).toISOString() })), ...r.body.films]); return f.length > 0 || r.body.films.some((x) => x.state === 'running') }, [cfg])
  usePoll(load, [cfg.url, cfg.passphrase]); return { films, error, reload: load, connected: isConfigured(cfg) }
}
/** One topic search. The last one is remembered, so he can close the app while it looks. */
export type Search = Omit<Partial<TopicSearch>, 'state'> & { state: TopicSearch['state'] | 'queued' }
const LAST = 'rw.topics.last'; type Asked = { id: string; niche: string; nicheId?: string; format: FilmInput['format']; at: number }
export const lastSearch = (): Asked | null => { try { return JSON.parse(localStorage.getItem(LAST) ?? 'null') as Asked | null } catch { return null } }
export function useTopicSearch() {
  const cfg = useConfig(); const [asked, setAsked] = useState<Asked | null>(lastSearch); const [res, setRes] = useState<Search | null>(null); const [error, setError] = useState('')
  const load = useCallback(async () => { if (!asked || !isConfigured(cfg)) return false; const r = await api<Search>(`/topics/${asked.id}`); if (!r.ok) { setError(r.message ?? 'Could not load.'); return true } setError(''); const lost = r.body.state === 'queued' && Date.now() - asked.at > 12 * 60_000; setRes(lost ? { state: 'failed', message: 'That search did not start. Try again.' } : r.body); return !lost && (r.body.state === 'queued' || r.body.state === 'running') }, [asked, cfg])
  usePoll(load, [asked?.id, cfg.url, cfg.passphrase])
  const find = async (niche: string, format: FilmInput['format'], skip: string[], nicheId?: string) => { setError(''); const r = await api<{ id: string }>('/topics', { method: 'POST', body: { niche, format, skip, ...(nicheId ? { nicheId } : {}) } }); if (!r.ok) { setError(r.message ?? 'Could not start.'); return } const a = { id: r.body.id, niche, format, at: Date.now(), ...(nicheId ? { nicheId } : {}) }; try { localStorage.setItem(LAST, JSON.stringify(a)) } catch { /* fine */ } setRes({ state: 'queued' }); setAsked(a) }
  return { asked, res, error, find, busy: res?.state === 'queued' || res?.state === 'running' }
}
export function useFilm(id: string) {
  const cfg = useConfig(); const [film, setFilm] = useState<Film | null>(null); const [error, setError] = useState(''); const [expect, setExpect] = useState(0)
  const load = useCallback(async () => { if (!isConfigured(cfg) || !id) return false; const r = await api<Film>(`/films/${id}`); if (!r.ok) { setError(r.message ?? 'Could not load.'); return true } setError(''); setFilm((p) => (p && (p.rev ?? 0) > (r.body.rev ?? 0) ? p : r.body)); if (expect && (r.body.rev ?? 0) > expect) setExpect(0); return r.body.state === 'running' || r.body.state === 'queued' || !!expect }, [cfg, id, expect])
  usePoll(load, [cfg.url, cfg.passphrase, id, expect])
  /** sends one step; `busy` stays on until GitHub has picked it up */
  const step = async (body: Record<string, unknown>) => { const r = await api(`/films/${id}/step`, { method: 'POST', body }); if (!r.ok) { setError(r.message ?? 'Could not start.'); return false } setExpect(film?.rev ?? 1); return true }
  /** Stop shows at once; GitHub writes it down within about a minute. */
  const stop = async () => { const r = await api(`/films/${id}/step`, { method: 'POST', body: { step: 'stop' } }); if (!r.ok) { setError(r.message ?? 'It could not be stopped. Try again.'); return } dropFresh(id); setError(''); setExpect(0); setFilm((p) => (p ? { ...p, state: 'running', step: 'Stopping', stopping: true, busyUntil: undefined } : p)) }
  const remove = async () => { const r = await api(`/films/${id}/step`, { method: 'POST', body: { step: 'delete' } }); if (!r.ok) { setError(r.message ?? 'It could not be deleted. Try again.'); return false } dropFresh(id); return true }
  return { film, error, step, stop, remove, busy: !!expect || film?.state === 'running' || film?.state === 'queued', starting: !!expect }
}
