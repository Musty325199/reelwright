import { useEffect, useRef, useState, type PointerEvent as PE } from 'react'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Pause, Play, Trash2 } from 'lucide-react'
import { Sheet, Toggle } from './controls'
import { clipSrc, posterOf, type Clip } from '../lib/rank'

const t1 = (s: number) => `${Math.floor(s / 60)}:${(Math.floor((s % 60) * 10) / 10).toFixed(1).padStart(4, '0')}`
/** The clip on a line: yellow is what is used, red is the funny moment. Dragging the ends cuts it. */
export function TrimBar({ c, now, onSeek, onChange }: { c: Clip; now?: number; onSeek?: (t: number) => void; onChange?: (p: Partial<Clip>) => void }) {
  const box = useRef<HTMLDivElement>(null), grab = useRef<'from' | 'to' | 'seek' | null>(null), D = Math.max(0.1, c.seconds), pc = (v: number) => `${Math.min(100, Math.max(0, (v / D) * 100))}%`
  const at = (e: PE) => { const r = box.current!.getBoundingClientRect(); return Math.min(D, Math.max(0, ((e.clientX - r.left) / r.width) * D)) }
  const move = (e: PE) => { if (!grab.current) return; const t = Math.round(at(e) * 20) / 20; if (grab.current === 'seek') { onSeek?.(t); return } if (grab.current === 'from') { const v = Math.min(t, c.to - 0.8, c.moment); onChange?.({ from: Math.max(0, v), cut: true }); onSeek?.(Math.max(0, v)) } else { const v = Math.max(t, c.from + 0.8, c.moment); onChange?.({ to: Math.min(D, v), cut: true }); onSeek?.(Math.min(D, v)) } }
  const down = (e: PE) => { if (!onSeek) return; e.preventDefault(); const r = box.current!.getBoundingClientRect(), x = e.clientX - r.left, a = (c.from / D) * r.width, b = (c.to / D) * r.width; grab.current = Math.abs(x - a) < 22 && Math.abs(x - a) <= Math.abs(x - b) ? 'from' : Math.abs(x - b) < 22 ? 'to' : 'seek'; e.currentTarget.setPointerCapture(e.pointerId); move(e) }
  return (<div ref={box} className={`rw-trim ${onSeek ? 'big' : ''}`} onPointerDown={down} onPointerMove={move} onPointerUp={() => { grab.current = null }} onPointerCancel={() => { grab.current = null }} aria-hidden><u style={{ left: pc(c.from), right: `calc(100% - ${pc(c.to)})` }} /><s style={{ left: pc(c.moment) }} />{now != null && <b style={{ left: pc(now) }} />}</div>)
}
export function ClipEditor({ clip, rank, count, onChange, onClose, onMove, onRemove }: { clip: Clip | null; rank: number; count: number; onChange: (p: Partial<Clip>) => void; onClose: () => void; onMove: (d: -1 | 1) => void; onRemove: () => void }) {
  const v = useRef<HTMLVideoElement>(null); const [src, setSrc] = useState<string | null>(null); const [gone, setGone] = useState(false); const [now, setNow] = useState(0); const [on, setOn] = useState(false); const [ar, setAr] = useState(9 / 16)
  useEffect(() => { let live = true; setSrc(null); setGone(false); setOn(false); if (clip) void clipSrc(clip).then((s) => { if (!live) return; if (s) setSrc(s); else setGone(true) }); return () => { live = false } }, [clip?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { let f = 0; const go = () => { const x = v.current; if (x && !x.paused) { setNow(x.currentTime); if (clip && x.currentTime > clip.to) { x.currentTime = clip.from } } f = requestAnimationFrame(go) }; go(); return () => cancelAnimationFrame(f) }, [clip])
  if (!clip) return null
  const seek = (t: number) => { const x = v.current; if (!x) return; x.pause(); setOn(false); x.currentTime = Math.min(Math.max(0.01, t), clip.seconds - 0.03); setNow(t) }
  const play = () => { const x = v.current; if (!x) return; if (x.paused) { if (x.currentTime >= clip.to - 0.05 || x.currentTime < clip.from) x.currentTime = clip.from; void x.play().then(() => setOn(true)).catch(() => undefined) } else { x.pause(); setOn(false) } }
  const tap = (e: PE<HTMLDivElement>) => { const x = v.current; if (!x) return; const r = e.currentTarget.getBoundingClientRect(), t = x.currentTime; x.pause(); setOn(false); setNow(t); onChange({ moment: t, x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, ...(clip.cut ? { from: Math.min(clip.from, Math.max(0, t - 0.4)), to: Math.max(clip.to, Math.min(clip.seconds, t + 0.6)) } : { from: Math.max(0, t - 2.6), to: Math.min(clip.seconds, t + 3.6) }), set: true, poster: posterOf(x) ?? clip.poster }) }
  return (<Sheet open onOpenChange={(o) => !o && onClose()} title={`Number ${rank}`}><div className="grid grid-cols-[minmax(0,1fr)] gap-3">
    <p className="m-0"><b>Play it. When the funny thing happens, tap right on it.</b> The studio cuts, zooms and plays the sound there.</p>
    {gone ? <p className="card m-0 p-3" role="alert">This clip is no longer stored. Remove it and add it again.</p> : !src ? <span className="skeleton block w-full h-64 rounded-[12px]" /> :
      <div className="mx-auto relative rounded-[12px] overflow-hidden bg-black touch-none" style={ar < 0.95 ? { height: '44vh', aspectRatio: ar } : { width: '100%', aspectRatio: ar }} onPointerDown={tap}>
        <video ref={v} src={src} playsInline muted={false} preload="auto" className="block w-full h-full object-cover" onLoadedMetadata={(e) => { const x = e.currentTarget; if (x.videoWidth) setAr(x.videoWidth / x.videoHeight); x.currentTime = clip.set ? clip.moment : clip.from + 0.01; setNow(clip.set ? clip.moment : clip.from) }} onEnded={() => setOn(false)} />
        {clip.set && clip.x != null && Math.abs(now - clip.moment) < 0.35 && <span className="rw-look" style={{ left: `${clip.x * 100}%`, top: `${(clip.y ?? 0.5) * 100}%` }} aria-hidden />}
      </div>}
    <TrimBar c={clip} now={now} onSeek={seek} onChange={onChange} />
    <div className="grid grid-cols-[auto_1fr_auto] gap-2 items-center"><button type="button" className="btn quiet !w-12 !p-0" aria-label="A little back" onClick={() => seek(now - 0.1)}><ChevronLeft size={20} /></button><button type="button" className="btn" disabled={!src} onClick={play}>{on ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}{on ? 'Pause' : 'Play'} <span className="mono text-sm">{t1(now)}</span></button><button type="button" className="btn quiet !w-12 !p-0" aria-label="A little forward" onClick={() => seek(now + 0.1)}><ChevronRight size={20} /></button></div>
    <div className="grid grid-cols-2 gap-2"><button type="button" className="btn quiet" onClick={() => onChange({ from: Math.max(0, Math.min(now, clip.moment, clip.to - 0.8)), cut: true })}>Start here</button><button type="button" className="btn quiet" onClick={() => onChange({ to: Math.min(clip.seconds, Math.max(now, clip.moment, clip.from + 0.8)), cut: true })}>End here</button></div>
    <p className="m-0 text-sm text-muted">{clip.set ? `Funny moment at ${t1(clip.moment)}. ` : 'Nothing is tapped yet. '}Uses {t1(clip.from)} to {t1(clip.to)}. End it before anything boring or ugly shows.</p>
    <Toggle label="Remove writing on the clip" hint="For white words another app put on it. A soft patch can stay behind." checked={!!clip.wipe} onChange={(wipe) => onChange({ wipe })} />
    <div className="flex flex-wrap gap-2"><button type="button" className="btn quiet" disabled={rank === count} onClick={() => onMove(-1)}><ArrowUp size={16} aria-hidden />Earlier</button><button type="button" className="btn quiet" disabled={rank === 1} onClick={() => onMove(1)}><ArrowDown size={16} aria-hidden />Later</button><button type="button" className="btn quiet" onClick={onRemove}><Trash2 size={16} aria-hidden />Remove</button></div>
    <button type="button" className="btn accent w-full" disabled={!clip.set} onClick={onClose}>{clip.set ? 'Done' : 'Tap the funny moment first'}</button>
  </div></Sheet>)
}
