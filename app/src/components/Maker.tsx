import { useEffect, useRef, useState } from 'react'
import { Download, Play, Square } from 'lucide-react'
import type { Captions } from '@core'
import { api } from '../lib/phone'
import type { Film } from '../lib/films'
/** Makes the finished video on this phone or laptop: a small frame draws every picture with the device's own graphics chip. Work is kept in 10-second pieces in this browser, so closing the page never starts it again. */
const G = 'grid grid-cols-[minmax(0,1fr)]', PAGE = `${import.meta.env.BASE_URL}film/maker.html`
/** the finished video: a file in the device's own storage, or pieces in the browser's database (film/web/src/keep.js writes both) */
type Out = { rev: string; disk?: string; parts?: number; size: number }; type Thumbs = { rev: string; files: ArrayBuffer[] }
const db = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('reelwright-maker', 1); r.onupgradeneeded = () => r.result.createObjectStore('part'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
const read = async <T,>(k: string): Promise<T | null> => { try { const d = await db(); return await new Promise((ok) => { const q = d.transaction('part').objectStore('part').get(k); q.onsuccess = () => { ok((q.result as T) ?? null); d.close() }; q.onerror = () => { ok(null); d.close() } }) } catch { return null } }
const forget = async (id: string) => { try { const d = await db(), t = d.transaction('part', 'readwrite'); t.objectStore('part').delete(IDBKeyRange.bound(`${id}:`, `${id}:\uffff`)); t.oncomplete = () => d.close() } catch { /* nothing was kept */ } try { const d = await root(); if (d) for await (const k of (d as unknown as { keys(): AsyncIterable<string> }).keys()) if (k.startsWith(`rw-${id}-`)) await d.removeEntry(k) } catch { /* no such storage here */ } }
const root = () => navigator.storage?.getDirectory?.()
async function kept(id: string, o: Out): Promise<File | null> {
  try { let f: Blob | undefined; if (o.disk) f = await (await (await root())?.getFileHandle(o.disk))?.getFile(); else { const P: ArrayBuffer[] = []; for (let i = 0; i < (o.parts ?? 0); i++) { const b = await read<ArrayBuffer>(`${id}:o${i}`); if (!b) return null; P.push(b) } f = new Blob(P) } return f && f.size === o.size ? new File([f], 'video.mp4', { type: 'video/mp4' }) : null } catch { return null }
}
const started = async (id: string, rev: string) => !!(await read(`${id}:${rev}:2:meta`))
const UA = () => navigator.userAgent, isApple = () => /iPhone|iPad/.test(UA()) || (navigator.maxTouchPoints > 1 && /Mac/.test(UA()))
/** what he is holding, in his words */
export const deviceName = () => (/iPhone|Android.*Mobile|Mobile.*Firefox/i.test(UA()) ? 'this phone' : isApple() || /Android/i.test(UA()) ? 'this tablet' : 'this laptop')
const mins = (s: number) => (s < 60 ? 'less than a minute' : `about ${Math.round(s / 60)} minute${Math.round(s / 60) === 1 ? '' : 's'}`), size = (b: number) => `${Math.max(1, Math.round(b / 1e6))} MB`
/** the version of a video: its scenes and its captions */
const revOf = (film: Film, c?: Captions) => `${film.boardRev ?? 0}-${[...JSON.stringify(c ?? {})].reduce((h, x) => (h * 31 + x.charCodeAt(0)) >>> 0, 7).toString(36)}`
async function kitOf(film: Film, captions: Captions | undefined, rev: string) {
  const link = async (n: string) => { const r = await api<{ play?: string; url: string }>(`/films/${film.id}/link/${n}`); if (!r.ok || !r.body.play) throw new Error(r.message ?? 'The files of this video are not ready.'); const f = await fetch(r.body.play); if (!f.ok) throw new Error('The files of this video could not be loaded. Check your internet and try again.'); return f }
  const [k, s] = await Promise.all([link('kit'), link('voice')]), files = (await k.json()) as Record<string, unknown>; if (captions) files['storyboard.json'] = { ...(files['storyboard.json'] as object), captions }; files['sound.m4a'] = await s.arrayBuffer(); return { id: film.id, rev, files }
}
async function saveFile(b: Blob, name: string): Promise<'shared' | 'saved' | 'cancelled'> {
  const f = new File([b], name, { type: b.type }); if (isApple() && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return 'shared' } catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled' } }
  const u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60_000); return 'saved'
}
export function Maker({ film, captions, onMade, backup }: { film: Film; captions?: Captions; onMade: (minutes: number) => void; /** the slower way, on GitHub */ backup?: () => void }) {
  const tall = film.input?.format === 'short', rev = revOf(film, captions), here = deviceName(); const frame = useRef<HTMLIFrameElement>(null), lock = useRef<WakeLockSentinel | null>(null), cb = useRef(onMade); cb.current = onMade
  const [on, setOn] = useState(false), [step, setStep] = useState(''), [p, setP] = useState<{ done: number; total: number; left: number | null } | null>(null), [err, setErr] = useState(''), [out, setOut] = useState<Blob | null>(null), [T, setT] = useState<Blob[]>([]), [half, setHalf] = useState(false), [warn, setWarn] = useState(''), [note, setNote] = useState(''), [url, setUrl] = useState(''), [pics, setPics] = useState<string[]>([])
  const shown = useRef(''); useEffect(() => { if (shown.current === `${film.id}:${rev}`) return; /* it was just made and is on the screen */ let live = true; void (async () => { const o = await read<Out>(`${film.id}:out`), t = await read<Thumbs>(`${film.id}:thumbs`), h = await started(film.id, rev), f = o && (o.rev === rev || film.state === 'done') ? await kept(film.id, o) : null; if (!live) return; setHalf(h); if (f) { setOut(f); setT((t?.files ?? []).map((b) => new Blob([b], { type: 'image/jpeg' }))) } else { setOut(null); setT([]) } })(); return () => { live = false } }, [film.id, rev, film.state])
  useEffect(() => { if (!out) { setUrl(''); return } const u = URL.createObjectURL(out); setUrl(u); return () => URL.revokeObjectURL(u) }, [out])
  useEffect(() => { const u = T.map((b) => URL.createObjectURL(b)); setPics(u); return () => u.forEach((x) => URL.revokeObjectURL(x)) }, [T])
  // the screen must stay on while it draws
  const awake = async () => { try { lock.current = await navigator.wakeLock.request('screen') } catch { lock.current = null } }
  useEffect(() => { if (!on) { void lock.current?.release().catch(() => undefined); lock.current = null; return } void awake(); const v = () => { if (!document.hidden && on) void awake() }; document.addEventListener('visibilitychange', v); const leave = (e: BeforeUnloadEvent) => { e.preventDefault() }; window.addEventListener('beforeunload', leave); return () => { document.removeEventListener('visibilitychange', v); window.removeEventListener('beforeunload', leave) } }, [on])
  useEffect(() => { if (!on) return
    const hear = async (e: MessageEvent) => { if (e.origin !== location.origin || e.source !== frame.current?.contentWindow || !e.data?.maker) return; const m = e.data as { type: string; text?: string; done?: number; total?: number; left?: number | null; disk?: string; bytes?: ArrayBuffer[]; size?: number; thumbs?: ArrayBuffer[]; minutes?: number }
      if (m.type === 'note') setWarn(m.text ?? ''); else if (m.type === 'ready') { try { setStep('Getting the voice and scenes'); const kit = await kitOf(film, captions, rev); frame.current?.contentWindow?.postMessage({ type: 'make', kit }, location.origin) } catch (x) { setErr((x as Error).message); setOn(false) } }
      else if (m.type === 'step') setStep(m.text ?? ''); else if (m.type === 'progress') { setStep('Drawing the video'); setP({ done: m.done ?? 0, total: m.total ?? 1, left: m.left ?? null }) }
      else if (m.type === 'stopped') { setOn(false); setHalf(true) } else if (m.type === 'error') { setErr(m.text ?? 'It stopped.'); setOn(false); setHalf(await started(film.id, rev)) }
      else if (m.type === 'done') { const f = m.bytes ? new File(m.bytes, 'video.mp4', { type: 'video/mp4' }) : await kept(film.id, { rev, disk: m.disk, size: m.size ?? 0 }); if (!f) { setErr('The video was made, but this browser could not open it. Press the button to make it again.'); setOn(false); return } shown.current = `${film.id}:${rev}`; setOut(f); setT((m.thumbs ?? []).map((b) => new Blob([b], { type: 'image/jpeg' }))); setOn(false); setHalf(false); cb.current(m.minutes ?? 1) } }
    window.addEventListener('message', hear); return () => window.removeEventListener('message', hear) }, [on]) // eslint-disable-line react-hooks/exhaustive-deps
  const box = useRef<HTMLElement>(null); useEffect(() => { if (on) box.current?.scrollIntoView({ block: 'start' }) }, [on])
  const go = () => { setErr(''); setWarn(''); setNote(''); setP(null); setStep('Starting'); setOn(true) }, name = (film.pack?.titles[0] ?? film.title ?? 'video').replace(/[^A-Za-z0-9 _.-]+/g, '').trim().slice(0, 60) || 'video', k = p ? p.done / p.total : 0, shape = tall ? 'aspect-[9/16]' : 'aspect-video'
  const save = async (b: Blob, n: string) => { const r = await saveFile(b, n); setNote(r === 'cancelled' ? 'Not saved.' : r === 'shared' ? 'Sent. Choose Save Video to keep it in Photos.' : 'Saved to your downloads.') }
  if (on) return (<section ref={box} className={`${G} gap-3 scroll-mt-24`} aria-label="Making the video"><div className={tall ? 'w-full max-w-[240px] mx-auto' : 'w-full'}><iframe ref={frame} title="The video being drawn" src={`${PAGE}?w=${tall ? 1080 : 1920}&h=${tall ? 1920 : 1080}`} className={`block w-full border-0 rounded-[12px] bg-black ${shape}`} /></div>
    <div role="progressbar" aria-label="Video" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(k * 100)} className="h-3 rounded-full bg-surface2 overflow-hidden"><span className="block h-full" style={{ width: `${Math.round(k * 100)}%`, background: 'var(--c-accent)' }} /></div>
    <p className="m-0 font-semibold" role="status">{step}{p ? `, ${Math.floor(k * 100)}%` : ''}{p?.left != null ? `, ${mins(p.left)} left` : ''}</p><p className="m-0 text-muted">Keep this page open and the screen on. Plug it in if you can. {warn || 'If it closes, it carries on from where it stopped.'}</p>
    <button type="button" className="btn quiet justify-self-start" onClick={() => frame.current?.contentWindow?.postMessage({ type: 'stop' }, location.origin)}><Square size={16} aria-hidden />Stop</button></section>)
  return (<section className={`${G} gap-3`} aria-label="Make the video">
    {err && <p role="alert" className="card m-0 p-3 text-error">{err}</p>}
    {out && url ? <><div className={tall ? 'w-full max-w-xs mx-auto' : ''}><video controls playsInline preload="metadata" src={url} className={`w-full rounded-[12px] bg-black ${shape}`} /></div>
      <button type="button" className="btn accent w-full" onClick={() => void save(out, `${name}.mp4`)}><Download size={18} aria-hidden />Save the video ({size(out.size)})</button>
      {pics.length > 0 && <><h2 className="text-xl m-0">Thumbnails</h2><p className="m-0 text-muted">Different ideas. Pick the one you would stop for.</p><ul className={`m-0 p-0 list-none grid gap-3 ${tall ? 'grid-cols-2' : 'grid-cols-1 md:grid-cols-2'}`}>{pics.map((u, i) => <li key={u} className="grid gap-2"><img src={u} alt={`Thumbnail ${i + 1}`} className={`block w-full rounded-[10px] ${shape} object-cover`} /><button type="button" className="btn quiet !min-h-10" onClick={() => void save(T[i], `${name} thumbnail ${i + 1}.jpg`)}><Download size={16} aria-hidden />Save</button></li>)}</ul></>}
      {note && <p className="m-0" role="status">{note}</p>}<p className="m-0 text-sm text-muted">The video is only on {here} until you save it. Save it, then free the space.</p>
      <div className="flex gap-2 flex-wrap"><button type="button" className="btn quiet" onClick={() => void forget(film.id).then(() => { shown.current = ''; setOut(null); setT([]); setNote('') })}>Remove it from {here}</button></div></>
      : <><button type="button" className="btn accent w-full" onClick={go}><Play size={18} aria-hidden />{half ? 'Continue making the video' : `Make the video on ${here}`}</button>
        <p className="m-0 text-sm text-muted">{half ? 'Part of it is already made and kept. ' : ''}{film.state === 'done' ? 'This video was made before, but it is not on this device. ' : ''}Free, at full quality. {tall ? 'A Short needs about 200 MB of free space' : 'A long video needs about 1 GB of free space'} until you save it.</p>
        {backup && <button type="button" className="btn quiet w-full" onClick={backup}>Make it on GitHub instead (much slower)</button>}</>}
  </section>)
}
