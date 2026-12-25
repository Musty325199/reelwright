import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronsUpDown, Mic, Pause, Play, Square, Trash2 } from 'lucide-react'
import { CAPTION_COLORS, CAPTION_HEX, FILM_CAPTIONS, MUSIC, MUSIC_MOODS, NARRATORS, type Captions, type Drawn, type MusicPick, type Upload } from '@core'
import { FileButton, Segmented, Sheet } from './controls'
import { api, apiFile, upload } from '../lib/phone'

const G = 'grid grid-cols-[minmax(0,1fr)]', B = import.meta.env.BASE_URL
const DRAWINGS: { value: Drawn; label: string; sub: string }[] = [{ value: 'classic', label: 'Classic', sub: 'Any story' }, { value: 'modern', label: 'Modern', sub: 'Psychology, habits, money' }, { value: 'cartoon', label: 'Detailed cartoon', sub: 'Drama, love, family, crime' }, { value: 'doodle', label: 'Doodle', sub: 'Funny videos, quick facts' }]
/** how the 2D people are drawn; a picture of each */
export function DrawnPicker({ auto, value, rec, onChange }: { auto?: boolean; value: Drawn | 'auto'; rec?: Drawn; onChange: (v: Drawn | 'auto') => void }) {
  const lid = useId(); return (<div className="grid gap-2"><span className="font-semibold" id={lid}>Drawing style</span>
    {auto && <button type="button" aria-pressed={value === 'auto'} className={`btn w-full ${value === 'auto' ? 'accent' : 'quiet'}`} onClick={() => onChange('auto')}>Recommended for this video</button>}
    <div role="group" aria-labelledby={lid} className="grid grid-cols-2 gap-3">{DRAWINGS.map((o) => { const on = value === o.value; return (
      <button key={o.value} type="button" aria-pressed={on} onClick={() => onChange(o.value)} className="card p-2 grid gap-1 text-left content-start text-inherit cursor-pointer" style={on ? { outline: '3px solid var(--c-accent)', outlineOffset: '-1px' } : undefined}>
        <img src={`${B}looks/${o.value}.webp`} alt="" width={480} height={360} className="block w-full h-auto rounded-[8px]" /><span className="font-semibold break-words flex items-center gap-1">{on && <Check size={16} aria-hidden />}{o.label}</span><span className="text-sm text-muted break-words">{o.value === rec ? 'Recommended' : o.sub}</span></button>) })}</div></div>)
}
/* One sound at a time, app-wide. */
let live: { a: HTMLAudioElement; off: () => void } | null = null
const hush = () => { live?.a.pause(); live?.off(); live = null }
export function PlayButton({ src, label }: { src: string | (() => Promise<string | null>); label: string }) {
  const [on, setOn] = useState(false); const mine = useRef<HTMLAudioElement | null>(null)
  useEffect(() => () => { if (mine.current && live?.a === mine.current) hush() }, [])
  const tap = async () => {
    if (on) { hush(); return } hush(); const a = new Audio(); mine.current = a; live = { a, off: () => setOn(false) }; setOn(true); a.onended = () => { if (live?.a === a) hush() }
    try { if (typeof src === 'string') a.src = src; else { a.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA='; void a.play().catch(() => undefined); const u = await src(); if (!u || live?.a !== a) { if (live?.a === a) hush(); return } a.src = u } await a.play() } catch { if (live?.a === a) hush() }
  }
  return <button type="button" className="btn quiet !min-h-11 !w-11 !p-0 shrink-0" aria-label={`${on ? 'Stop' : 'Play'} ${label}`} onClick={() => void tap()}>{on ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}</button>
}
/** A field that opens a sheet. */
function Field({ label, value, title, hint, children }: { label: string; value: string; title?: string; hint?: string; children: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (<div className="grid gap-1.5"><span className="font-semibold">{label}</span>
    <button type="button" className="field picker-trigger" aria-label={`${label}: ${value}. Change`} onClick={() => setOpen(true)}><span className="truncate">{value}</span><ChevronsUpDown size={18} className="shrink-0 text-muted" aria-hidden /></button>{hint && <p className="m-0 text-muted text-sm">{hint}</p>}
    <Sheet open={open} onOpenChange={(o) => { if (!o) hush(); setOpen(o) }} title={title ?? label}>{children(() => { hush(); setOpen(false) })}</Sheet></div>)
}
const Rec = () => <span className="chip chip-ok !min-h-0 !py-0.5 text-xs shrink-0">Recommended</span>
function Choice({ on, title, sub, rec, onPick, children }: { on: boolean; title: string; sub?: string; rec?: boolean; onPick: () => void; children?: React.ReactNode }) {
  return (<li className="flex items-center gap-2 border-0 border-b border-solid border-[var(--c-line)] py-1">{children}
    <button type="button" aria-pressed={on} onClick={onPick} className="flex-1 min-w-0 min-h-12 flex items-center justify-between gap-2 bg-transparent border-0 p-1 text-left text-inherit cursor-pointer"><span className="min-w-0"><span className="font-semibold break-words flex flex-wrap items-center gap-2">{title}{rec && <Rec />}</span>{sub && <span className="block text-sm text-muted">{sub}</span>}</span>{on && <Check size={20} strokeWidth={3} className="shrink-0" aria-hidden />}</button></li>)
}

export const VOICE: Record<string, [string, string]> = { am_michael: ['Michael', 'US man'], am_fenrir: ['Fenrir', 'US man'], am_puck: ['Puck', 'US man'], am_echo: ['Echo', 'US man'], am_onyx: ['Onyx', 'US man, deep'], bm_george: ['George', 'British man'], bm_fable: ['Fable', 'British man'], bm_lewis: ['Lewis', 'British man'], af_heart: ['Heart', 'US woman'], af_bella: ['Bella', 'US woman'], af_nicole: ['Nicole', 'US woman, soft'], af_sarah: ['Sarah', 'US woman'], af_aoede: ['Aoede', 'US woman'], bf_emma: ['Emma', 'British woman'], bf_isabella: ['Isabella', 'British woman'] }
export function VoicePicker({ value, onChange, auto, rec }: { value: string; onChange: (v: string) => void; /** offer "Recommended", decided when the script is written */ auto?: boolean; /** the voice the studio recommended */ rec?: string }) {
  const n = (v: string) => (v === 'auto' ? 'Recommended' : (VOICE[v] ?? [v, '']).filter(Boolean).join(', ') + (v === rec ? ' (recommended)' : ''))
  return (<Field label="Narrator" value={n(value)} title="Narrator voices" hint="Characters get their own different voices.">{(close) => <ul className="m-0 p-0 list-none">{auto && <Choice on={value === 'auto'} title="Recommended" sub="The studio picks the voice that fits this video" onPick={() => { onChange('auto'); close() }} />}{NARRATORS.map((v) => <Choice key={v} rec={v === rec} on={v === value} title={VOICE[v]?.[0] ?? v} sub={VOICE[v]?.[1]} onPick={() => { onChange(v); close() }}><PlayButton src={`${B}voices/${v}.mp3`} label={VOICE[v]?.[0] ?? v} /></Choice>)}</ul>}</Field>)
}

const CAP: Record<Captions['style'], string> = { auto: 'Studio choice', pop: 'Pop', box: 'Box', clean: 'Clean', fill: 'Karaoke fill', one: 'One big word', comic: 'Comic', type: 'Typewriter', glow: 'Neon glow', marker: 'Marker', plate: 'Dark plate', none: 'No captions' }
export const CAPTIONS0: Captions = { style: 'auto', color: 'mix', place: 'low', size: 'normal' }
export const MUSIC0: MusicPick = { track: 'auto', level: 'normal' }
export function CaptionPicker({ value, onChange, auto, rec }: { value?: Captions; onChange: (v: Captions | undefined) => void; auto?: boolean; rec?: Captions }) {
  const isAuto = auto && !value, v = value ?? CAPTIONS0, tuned = v.style !== 'auto' && v.style !== 'none', hue = tuned && !['clean', 'type'].includes(v.style)
  return (<Field label="Captions" value={isAuto ? 'Recommended' : `${CAP[v.style]}${hue ? `, ${v.color === 'mix' ? 'mixed colours' : v.color}` : ''}${rec && rec.style === v.style ? ' (recommended)' : ''}`} title="Caption style">{(close) => <div className={`${G} gap-4`}>
    {auto && <ul className="m-0 p-0 list-none"><Choice on={!!isAuto} title="Recommended" sub="The studio picks the design and colour that fit this video" onPick={() => { onChange(undefined); close() }} /></ul>}
    <ul className="m-0 p-0 list-none grid grid-cols-2 gap-3">{FILM_CAPTIONS.filter((s) => s !== 'auto' || (v.style === 'auto' && !isAuto)).map((s) => <li key={s}><button type="button" aria-pressed={!isAuto && s === v.style} onClick={() => onChange({ ...(rec?.style === s ? rec : v), style: s })} className={`w-full p-0 bg-transparent border-0 text-left text-inherit cursor-pointer grid gap-1 rounded-[10px] ${!isAuto && s === v.style ? 'outline outline-3 outline-offset-2 outline-[var(--c-accent)]' : ''}`}>
      {s === 'none' ? <span className="grid place-items-center w-full aspect-[432/184] rounded-[10px] bg-surface2 text-muted">Off</span> : <img src={`${B}captions/${s}.webp`} alt="" loading="lazy" className="block w-full aspect-[432/184] object-cover rounded-[10px] bg-surface2" />}<span className="text-sm font-semibold px-1 pb-1 flex flex-wrap items-center gap-1">{CAP[s]}{rec?.style === s && <Rec />}</span></button></li>)}</ul>
    {hue && <div className="grid gap-2"><span className="font-semibold">Highlight colour</span><div className="flex flex-wrap gap-2">{CAPTION_COLORS.map((c) => <button key={c} type="button" aria-label={c === 'mix' ? 'Mixed colours' : c} aria-pressed={c === v.color} onClick={() => onChange({ ...v, color: c })} className={`h-11 w-11 rounded-full cursor-pointer border-2 border-solid border-[var(--c-linestrong)] ${c === v.color ? 'outline outline-3 outline-offset-2 outline-[var(--c-accent)]' : ''}`} style={{ background: CAPTION_HEX[c] }} />)}</div>{v.color === 'mix' && <span className="text-sm text-muted">Mixed: the colour changes as he speaks. Danger is red, money is green, love is pink.</span>}</div>}
    {tuned && <><div className="grid gap-2"><span className="font-semibold">Size</span><Segmented label="Caption size" value={v.size} onChange={(size) => onChange({ ...v, size })} options={[{ value: 'small', label: 'Small' }, { value: 'normal', label: 'Normal' }, { value: 'big', label: 'Big' }]} /></div>
      <div className="grid gap-2"><span className="font-semibold">Position</span><Segmented label="Caption position" value={v.place} onChange={(place) => onChange({ ...v, place })} options={[{ value: 'low', label: 'Low' }, { value: 'middle', label: 'Middle' }]} /></div></>}
    <button type="button" className="btn accent w-full" onClick={close}>Use this</button></div>}</Field>)
}

interface Mine { key: string; name: string; url: string }
const MOOD: Record<(typeof MUSIC_MOODS)[number], string> = { mystery: 'Mystery', tense: 'Tense', dark: 'Dark', sad: 'Sad', warm: 'Warm', funny: 'Funny', epic: 'Epic', upbeat: 'Upbeat' }
export function MusicPicker({ value, onChange, auto, rec }: { value?: MusicPick; onChange: (v: MusicPick | undefined) => void; auto?: boolean; rec?: MusicPick }) {
  const v = value ?? MUSIC0, name = v.track === 'auto' ? 'Follows the story' : v.track === 'none' ? 'No music' : v.track === 'mine' ? v.mine?.name ?? 'My track' : MUSIC.find((m) => m.id === v.track)?.title ?? 'Track'
  return (<Field label="Background music" value={auto && !value ? 'Recommended' : `${name}${rec && rec.track === v.track ? ' (recommended)' : ''}`}>{(close) => <MusicSheet v={v} isAuto={auto && !value} auto={auto} rec={rec?.track} onChange={onChange} close={close} />}</Field>)
}
function MusicSheet({ v, isAuto, auto, rec, onChange, close }: { v: MusicPick; isAuto?: boolean; auto?: boolean; rec?: string; onChange: (v: MusicPick | undefined) => void; close: () => void }) {
  const [mood, setMood] = useState<(typeof MUSIC_MOODS)[number]>(MUSIC.find((m) => m.id === (isAuto ? '' : v.track))?.mood ?? MUSIC.find((m) => m.id === rec)?.mood ?? 'mystery'); const [mine, setMine] = useState<Mine[] | null>(null); const [busy, setBusy] = useState(''); const [err, setErr] = useState('')
  const load = () => api<{ tracks: Mine[] }>('/music').then((r) => { setMine(r.ok ? r.body.tracks : []); if (!r.ok) setErr(r.message ?? '') }); useEffect(() => { void load() }, [])
  const add = async (f: File) => { setErr(''); setBusy('Uploading...'); const r = await upload(f, 'music', f.name); setBusy(''); if (!r.ok) { setErr(r.message ?? 'It could not be uploaded.'); return } onChange({ ...v, track: 'mine', mine: { url: r.body.url, name: r.body.name } }); void load() }
  const drop = async (t: Mine) => { const r = await api('/music/remove', { method: 'POST', body: { key: t.key } }); if (!r.ok) { setErr(r.message ?? 'Not removed.'); return } if (v.mine?.url === t.url) onChange({ track: 'auto', level: v.level }); void load() }
  const pick = (track: string) => onChange({ track, level: v.level })
  return (<div className={`${G} gap-4`}>
    <ul className="m-0 p-0 list-none">{auto && <Choice on={!!isAuto} title="Recommended" sub="The studio picks a real track that fits this video" onPick={() => { onChange(undefined); close() }} />}<Choice on={!isAuto && v.track === 'auto'} title="Follows the story" sub="The studio's own music. It changes mood with the scenes." onPick={() => pick('auto')} /><Choice on={v.track === 'none'} title="No music" sub="Voice and sound effects only" onPick={() => pick('none')} /></ul>
    {!isAuto && v.track !== 'none' && <div className="grid gap-2"><span className="font-semibold">Loudness</span><Segmented label="Music loudness" value={v.level} onChange={(level) => onChange({ ...v, level })} options={[{ value: 'soft', label: 'Soft' }, { value: 'normal', label: 'Normal' }, { value: 'loud', label: 'Loud' }]} /></div>}
    <section className="grid gap-2" aria-label="My music"><h3 className="m-0 text-base">My music</h3>
      {!!mine?.length && <ul className="m-0 p-0 list-none">{mine.map((t) => <li key={t.key} className="flex items-center gap-1"><ul className="m-0 p-0 list-none flex-1 min-w-0"><Choice on={v.track === 'mine' && v.mine?.url === t.url} title={t.name} onPick={() => onChange({ track: 'mine', level: v.level, mine: { url: t.url, name: t.name } })}><PlayButton src={() => apiFile(t.url)} label={t.name} /></Choice></ul><button type="button" className="btn quiet !min-h-11 !w-11 !p-0 shrink-0" aria-label={`Remove ${t.name}`} onClick={() => void drop(t)}><Trash2 size={18} aria-hidden /></button></li>)}</ul>}
      {busy ? <p role="status" className="m-0 text-muted">{busy}</p> : <div><FileButton label="Upload a track" accept="audio/*,.mp3,.m4a,.wav" onFile={(f) => void add(f)} /></div>}{err && <p role="alert" className="m-0 text-error">{err}</p>}</section>
    <section className="grid gap-2" aria-label="Music shelf"><h3 className="m-0 text-base">Music shelf</h3>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Mood">{MUSIC_MOODS.map((m) => <button key={m} type="button" aria-pressed={m === mood} onClick={() => setMood(m)} className={`btn !min-h-11 ${m === mood ? '' : 'quiet'}`}>{MOOD[m]}</button>)}</div>
      <ul className="m-0 p-0 list-none">{MUSIC.filter((m) => m.mood === mood).map((m) => <Choice key={m.id} rec={m.id === rec} on={v.track === m.id} title={m.title} onPick={() => pick(m.id)}><PlayButton src={`${B}music/${m.id}.mp3`} label={m.title} /></Choice>)}</ul>
      <p className="m-0 text-sm text-muted">Real tracks by Kevin MacLeod, free for monetised videos with a credit. The credit is added to your description for you.</p></section>
    <button type="button" className="btn accent w-full" onClick={close}>Use this</button></div>)
}

/** His own voice: record here or upload a file. The words are matched to the script on the studio's side. */
export function OwnVoice({ value, onChange, hint }: { value?: Upload; onChange: (u: Upload | undefined) => void; hint: string }) {
  const [busy, setBusy] = useState(''); const [err, setErr] = useState(''); const [rec, setRec] = useState<MediaRecorder | null>(null); const [sec, setSec] = useState(0); const [take, setTake] = useState<{ blob: Blob; url: string; name: string } | null>(null); const stream = useRef<MediaStream | null>(null)
  useEffect(() => { if (!rec) return; setSec(0); const t = setInterval(() => setSec((s) => s + 1), 1000); return () => clearInterval(t) }, [rec]); useEffect(() => () => stream.current?.getTracks().forEach((t) => t.stop()), [])
  const send = async (b: Blob, name: string) => { setErr(''); setBusy('Uploading your recording...'); const r = await upload(b, 'voice', name); setBusy(''); if (!r.ok) { setErr(r.message ?? 'It could not be uploaded.'); return } setTake(null); onChange({ url: r.body.url, name: r.body.name }) }
  const start = async () => {
    setErr(''); hush(); try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); stream.current = s; const type = ['audio/mp4', 'audio/webm;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t)); const m = new MediaRecorder(s, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 128_000 }), parts: Blob[] = []
      m.ondataavailable = (e) => { if (e.data.size) parts.push(e.data) }; m.onstop = () => { s.getTracks().forEach((t) => t.stop()); setRec(null); const b = new Blob(parts, { type: m.mimeType || 'audio/mp4' }); setTake({ blob: b, url: URL.createObjectURL(b), name: `My voice.${/webm/.test(b.type) ? 'webm' : 'm4a'}` }) }; m.start(1000); setRec(m)
    } catch { setErr('The microphone was not allowed. Allow it for this app in your phone settings, or upload a file instead.') }
  }
  const t = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
  return (<section className={`card p-3 ${G} gap-3`} aria-label="My own voice"><div><h3 className="m-0 text-base">Use my own voice</h3><p className="m-0 text-sm text-muted">{hint}</p></div>
    {value ? <div className="flex items-center justify-between gap-2"><span className="flex items-center gap-2 min-w-0"><Check size={18} strokeWidth={3} aria-hidden className="shrink-0" /><span className="truncate">{value.name}</span></span><button type="button" className="btn quiet !min-h-11" onClick={() => onChange(undefined)}>Remove</button></div>
      : busy ? <p role="status" className="m-0">{busy}</p> : rec ? <button type="button" className="btn w-full" onClick={() => rec.stop()}><Square size={18} aria-hidden />Stop recording ({t})</button>
        : take ? <div className={`${G} gap-2`}><audio controls src={take.url} className="w-full" /><div className="flex flex-wrap gap-2"><button type="button" className="btn" onClick={() => void send(take.blob, take.name)}>Use this take</button><button type="button" className="btn quiet" onClick={() => void start()}>Record again</button></div></div>
          : <div className="flex flex-wrap gap-2"><button type="button" className="btn quiet" onClick={() => void start()}><Mic size={18} aria-hidden />Record now</button><FileButton label="Upload a recording" accept="audio/*,.mp3,.m4a,.wav,.aac" onFile={(f) => void send(f, f.name)} /></div>}
    {err && <p role="alert" className="m-0 text-error">{err}</p>}</section>)
}
