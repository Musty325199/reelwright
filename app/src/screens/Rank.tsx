import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Reorder, useDragControls } from 'motion/react'
import { ArrowLeft, Check, Copy, Download, GripVertical, Loader2, Pause, Play, Plus } from 'lucide-react'
import { FEEL_NOTE, MUSIC, checkRank, giveSounds, jokePrompt, readJokes, TEMPLATE_NOTE, type RankTemplate, type Sound, type SoundFeel } from '@core'
import { Header, Page } from '../components/Shell'
import { Chip, Disclosure } from '../components/Facts'
import { FileButton, Picker, Segmented, TextArea, TextField } from '../components/controls'
import { OwnVoice, PlayButton, VoicePicker } from '../components/Look'
import { ClipEditor, TrimBar } from '../components/ClipEditor'
import { api, isConfigured, upload, useConfig } from '../lib/phone'
import { addFresh, useFilm } from '../lib/films'
import { clearRank, clipSheet, clipSrc, fromInput, guess, keepFile, loadRank, NEW_RANK, openVideo, rankOf, saveRank, soundFile, toInput, useSounds, type Clip, type RankDraft } from '../lib/rank'
import { toTop } from '../lib/scroll'
import { Connect } from './Phone'

const G = 'grid grid-cols-[minmax(0,1fr)]', COL: Record<number, string> = { 1: '#FF3C3C', 2: '#5096FF', 3: '#FFE100', 4: '#EBEBEB', 5: '#FF8C28' }, STEPS = ['Style', 'Clips', 'Jokes', 'Check']
const FEEL: Record<SoundFeel, string> = { fail: 'When it goes wrong', shock: 'When somebody is silly', awkward: 'Awkward', laugh: 'Laughing', win: 'A win', lead: 'Before number 1' }
const lines = (t: string): [string, string, string] => { const w = t.trim().split(/\s+/), i = Math.max(0, w.findIndex((x) => x.length > 2 && x === x.toUpperCase() && /[A-Z]/.test(x))), k = w.some((x) => x.length > 2 && x === x.toUpperCase() && /[A-Z]/.test(x)) ? i : Math.min(1, w.length - 1); return [w.slice(0, k).join(' '), w[k] ?? '', w.slice(k + 1).join(' ')] }

/** a small picture of the style, drawn with his own title */
function Face({ t, title, count, rank, joke, big }: { t: RankTemplate; title: string; count: number; rank?: number; joke?: string; big?: boolean }) {
  const [a, b, c] = lines(title || 'Ranking FUNNIEST Cat Moments'), now = rank ?? 3, N = Array.from({ length: count }, (_, i) => count - i)
  return (<span className={`rw-face ${big ? 'big' : ''}`} aria-hidden><span className="ti"><i>{a} <em>{b}</em></i><i className="s">{c}</i></span>
    {t === 'talk' && <span className="nr">{N.map((n) => <b key={n} className={n === now ? 'on' : ''} style={{ background: n >= now ? COL[n] : '#24262e', color: n >= now && n > 2 ? '#111' : '#fff' }}>{n === 1 && now !== 1 ? '?' : n}</b>)}</span>}
    {t === 'number' && <span className="bn" style={{ background: COL[now] }}>{now}</span>}
    {t === 'list' && <span className="li">{[...N].reverse().map((n) => <i key={n} style={{ color: COL[n] }}>{n}. <em>{n === 1 && now !== 1 ? '???' : n >= now ? '•••' : ''}</em></i>)}</span>}
    {joke !== undefined && <span className={`jk ${t}`}>{joke}</span>}</span>)
}
function ClipRow({ c, rank, open }: { c: Clip; rank: number; open: () => void }) {
  const drag = useDragControls()
  return (<Reorder.Item value={c} dragListener={false} dragControls={drag} className="card p-2 grid grid-cols-[2.4rem_3.6rem_minmax(0,1fr)_2.75rem] gap-2.5 items-center list-none select-none">
    <span className="grid place-items-center w-9 h-9 rounded-full font-display font-bold text-lg text-[#16140F]" style={{ background: COL[rank] }}>{rank}</span>
    <button type="button" className="p-0 border-0 bg-transparent cursor-pointer" onClick={open} aria-label={`Open clip ${rank}`}>{c.poster ? <img src={c.poster} alt="" className="block w-14 h-[4.6rem] object-cover rounded-[8px]" /> : <span className="grid place-items-center w-14 h-[4.6rem] rounded-[8px] bg-surface2">{c.busy ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Play size={18} aria-hidden />}</span>}</button>
    <button type="button" className="p-0 border-0 bg-transparent text-left text-inherit cursor-pointer grid gap-1.5 min-w-0" onClick={open}><span className="font-semibold truncate">{c.name}</span><TrimBar c={c} /><span className="text-sm">{c.error ? <span className="text-error">{c.error}</span> : c.busy ? <span className="text-muted">Uploading...</span> : c.set ? <span className="text-muted">Funny moment {c.moment.toFixed(1)}s</span> : <Chip tone="warn">Tap the funny moment</Chip>}</span></button>
    <span className="grid place-items-center h-14 touch-none cursor-grab text-muted" onPointerDown={(e) => drag.start(e)} role="img" aria-label="Drag to change the order"><GripVertical size={22} /></span>
  </Reorder.Item>)
}
/** Plays one number on the phone: his clip, the words on it, and the sound where it will hit. The voice comes when it is made. */
function Preview({ d, i, sounds }: { d: RankDraft; i: number; sounds: Sound[] }) {
  const c = d.clips[Math.min(i, d.clips.length - 1)], v = useRef<HTMLVideoElement>(null), a = useRef<HTMLAudioElement | null>(null), hit = useRef(false); const [src, setSrc] = useState<string | null>(null); const [on, setOn] = useState(false); const [past, setPast] = useState(false); const s = sounds.find((x) => x.id === c?.soundId)
  useEffect(() => { let live = true; setSrc(null); setOn(false); setPast(false); if (c) void clipSrc(c).then((x) => live && setSrc(x)); return () => { live = false } }, [c?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { let live = true; a.current = null; if (!s) return; const f = soundFile(s); void (typeof f === 'string' ? Promise.resolve(f) : f()).then((u) => { if (live && u) { a.current = new Audio(u); a.current.preload = 'auto' } }); return () => { live = false } }, [s])
  useEffect(() => { let f = 0; const go = () => { const x = v.current; if (x && c && !x.paused) { if (!hit.current && x.currentTime >= c.moment + 0.05) { hit.current = true; setPast(true); void a.current?.play().catch(() => undefined) } if (x.currentTime >= c.to) { x.pause(); setOn(false) } } f = requestAnimationFrame(go) }; go(); return () => cancelAnimationFrame(f) }, [c])
  if (!c) return null
  const play = () => { const x = v.current; if (!x) return; if (!x.paused) { x.pause(); setOn(false); return } if (a.current) { a.current.muted = true; void a.current.play().then(() => { a.current?.pause(); if (a.current) { a.current.currentTime = 0; a.current.muted = false } }).catch(() => undefined) } hit.current = false; setPast(false); x.currentTime = Math.max(c.from, c.moment - 2.2); void x.play().then(() => setOn(true)).catch(() => undefined) }
  return (<button type="button" className="relative mx-auto block w-[13.5rem] aspect-[9/16] rounded-[14px] overflow-hidden border-0 p-0 bg-black cursor-pointer" onClick={play} aria-label={on ? 'Stop' : 'Play this number'}>
    {src ? <video ref={v} src={src} playsInline preload="auto" className="block w-full h-full object-cover" onLoadedMetadata={(e) => { e.currentTarget.currentTime = c.moment }} /> : <span className="skeleton block w-full h-full" />}
    <Face t={d.template} title={d.title} count={d.count} rank={rankOf(d, i)} joke={past || !on ? c.joke.toUpperCase().replace(/[.]+$/, '') : ''} big />
    {!on && <span className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-black/60 grid place-items-center text-white"><Play size={26} aria-hidden /></span>}{on && <span className="sr-only"><Pause /></span>}</button>)
}
function SoundPick({ label, value, onChange, sounds, lead }: { label: string; value?: string; onChange: (id: string) => void; sounds: Sound[]; lead?: boolean }) {
  const order: SoundFeel[] = lead ? ['lead', 'shock', 'fail', 'awkward', 'laugh', 'win'] : ['fail', 'shock', 'awkward', 'laugh', 'win', 'lead'], L = [...sounds].sort((a, b) => order.indexOf(a.feel) - order.indexOf(b.feel)), cur = sounds.find((s) => s.id === value)
  return (<div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-end"><Picker label={label} value={value ?? ''} onChange={onChange} options={[...L.map((s) => ({ value: s.id, label: s.name, group: FEEL[s.feel] })), ...(lead ? [{ value: 'none', label: 'No sound', group: 'Quiet' }] : [])]} />{cur && <PlayButton src={soundFile(cur)} label={cur.name} />}</div>)
}

export default function Rank() {
  const cfg = useConfig(), nav = useNavigate(), [params] = useSearchParams(), from = params.get('id') ?? '', { all: sounds } = useSounds(), { film } = useFilm(from)
  const [d, setD] = useState<RankDraft>(() => (from ? { ...NEW_RANK, film: from } : loadRank())); const [open, setOpen] = useState<string | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(''); const [copied, setCopied] = useState(false); const [answer, setAnswer] = useState(''); const [at, setAt] = useState(0); const loaded = useRef(false)
  const set = (p: Partial<RankDraft>) => setD((x) => ({ ...x, ...p })), clip = (id: string, p: Partial<Clip>) => setD((x) => ({ ...x, clips: x.clips.map((c) => (c.id === id ? { ...c, ...p } : c)) }))
  useEffect(() => { if (!from) saveRank(d) }, [d, from]); useEffect(() => { if (from && film?.rank && !loaded.current) { loaded.current = true; setD(fromInput(from, film.rank, sounds)) } }, [film, from, sounds])
  const go = (step: number) => { setErr(''); set({ step }); toTop() }
  const add = async (files: File[]) => {
    setErr(''); const room = d.count - d.clips.length, L = files.slice(0, room); if (files.length > room) setErr(`Only ${d.count} clips fit, so the last ${files.length - room} were left out.`)
    const N = L.map((f, i) => ({ f, c: { id: `c${Date.now()}${i}`, name: f.name.replace(/\.[a-z0-9]{2,4}$/i, '').slice(0, 40) || `Clip ${i + 1}`, busy: true, seconds: 1, from: 0, to: 1, moment: 0.5, set: false, label: '', joke: '' } as Clip })); for (const n of N) keepFile(n.c.id, n.f); setD((x) => ({ ...x, clips: [...x.clips, ...N.map((n) => n.c)] }))
    for (const { f, c } of N) {
      try { const v = await openVideo((await clipSrc(c))!), g = await guess(v); clip(c.id, { seconds: v.duration, ...g }) } catch { clip(c.id, { error: 'Your phone cannot play this file. Try another clip.', busy: false }); continue }
      const r = await upload(f, 'clip', f.name); clip(c.id, r.ok ? { url: r.body.url, busy: false, error: undefined } : { busy: false, error: r.message ?? 'It could not be uploaded.' })
    }
  }
  const titleOk = d.title.trim().split(/\s+/).length > 1, full = d.clips.length === d.count, ready = full && d.clips.every((c) => c.set && c.url && !c.error)
  const prompt = useMemo(() => jokePrompt({ title: d.title, count: d.count, sounds }), [d.title, d.count, sounds])
  const picture = async () => { setErr(''); setBusy('Making the picture...'); try { const b = await clipSheet(d, (i) => setBusy(`Making the picture, clip ${i + 1} of ${d.count}...`)), f = new File([b], 'my-clips.jpg', { type: 'image/jpeg' }); if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] }).catch((e: Error) => { if (e.name !== 'AbortError') throw e }); else { const u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60_000) } } catch (e) { setErr((e as Error).message && !/seeked|loadeddata|error/.test((e as Error).message) ? (e as Error).message : 'The picture could not be made. Try once more.') } setBusy('') }
  const use = () => { const j = readJokes(answer, d.count, sounds); if (j.missing.length) { setErr(j.missing.length > d.count ? 'That does not look like the answer. Copy the whole reply and paste it again.' : `Missing: ${j.missing.join(', ')}. Paste the whole answer again.`); return } const S = giveSounds(d.clips.map((_, i) => j.ranks[d.count - i]?.sound), sounds); setD((x) => ({ ...x, hook: j.hook!, hookRank: j.hookRank && j.hookRank > 1 && j.hookRank <= x.count ? j.hookRank : x.count, end: j.end || x.end || 'Subscribe, or you are next.', description: j.description, tags: j.tags, pinned: j.pinned, clips: x.clips.map((c, i) => ({ ...c, joke: j.ranks[x.count - i].joke!, label: j.ranks[x.count - i].label || c.label || c.name, soundId: S[i].id })) })); setAnswer(''); go(3) }
  const own = () => { setD((x) => { const S = giveSounds(x.clips.map(() => undefined), sounds); return { ...x, end: x.end || 'Subscribe, or you are next.', clips: x.clips.map((c, i) => ({ ...c, soundId: c.soundId ?? S[i].id })) } }); go(3) }
  const make = async () => {
    const x = toInput(d, sounds), c = checkRank(x); if (!c.ok) { setErr(c.message); return } setErr(''); setBusy('Starting...'); const again = !!film?.files?.project, r = d.film ? await api(`/films/${d.film}/step`, { method: 'POST', body: { step: 'rank', again, rank: x } }) : await api<{ id: string }>('/films', { method: 'POST', body: { rank: x } }); setBusy(''); if (!r.ok) { setErr(r.message ?? 'Could not start.'); return }
    const id = d.film ?? (r.body as { id: string }).id; if (!d.film) { addFresh({ id, title: d.title, at: Date.now(), rank: true }); clearRank() } nav(`/film?id=${id}${d.film ? `&was=${film?.rev ?? 0}` : ''}`)
  }
  const cur = d.clips.find((c) => c.id === open) ?? null, curI = d.clips.findIndex((c) => c.id === open), step = Math.min(d.step, !titleOk ? 0 : !ready ? 1 : 3), chip = Math.min(at, d.clips.length + 1)
  if (from && !loaded.current && !film?.rank) return (<><Header kicker="Ranking Short" title="Opening" back={`/film?id=${from}`} /><Page><span className="skeleton block h-64 rounded-[12px]" /></Page></>)
  return (<><Header kicker={d.film ? 'Change your Short' : 'Ranking Short'} title={['Style', 'Your clips', 'Jokes', 'Check it'][step]} back={d.film ? `/film?id=${d.film}` : '/new'} /><Page><div className={`${G} gap-5 max-w-xl`}>
    <ol className="m-0 p-0 list-none grid grid-cols-4 gap-1" aria-label="Steps">{STEPS.map((l, i) => <li key={l} aria-current={i === step ? 'step' : undefined}><button type="button" disabled={i > step} onClick={() => go(i)} className="w-full p-0 border-0 bg-transparent text-left text-inherit grid gap-1 cursor-pointer"><span aria-hidden className="h-1.5 rounded-full" style={{ background: i <= step ? 'var(--c-accent)' : 'var(--c-line)' }} /><span className={`text-sm ${i === step ? 'font-semibold' : 'text-muted'}`}>{l}</span></button></li>)}</ol>
    {!isConfigured(cfg) && <Connect />}
    {step === 0 && <>
      <div className="grid gap-2"><span className="font-semibold">Template</span><div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Template">{(Object.keys(TEMPLATE_NOTE) as RankTemplate[]).map((t) => <button key={t} type="button" role="radio" aria-checked={d.template === t} onClick={() => set({ template: t })} className={`rw-tpl ${d.template === t ? 'on' : ''}`}><span className="bg"><Face t={t} title={d.title} count={d.count} joke="THE JOKE" /></span><b>{TEMPLATE_NOTE[t].label}</b></button>)}</div><p className="m-0 text-sm text-muted">{TEMPLATE_NOTE[d.template].sub}.</p></div>
      <TextField label="Title on the video" value={d.title} onChange={(title) => set({ title })} placeholder="Ranking FUNNIEST Cat Moments" maxLength={60} hint="Write the strongest word in CAPITALS. It turns yellow." />
      <div className="grid gap-1.5"><span className="font-semibold">How many clips?</span><Segmented label="How many clips?" value={String(d.count) as '3' | '5'} onChange={(v) => set({ count: v === '3' ? 3 : 5, clips: d.clips.slice(0, v === '3' ? 3 : 5) })} options={[{ value: '3', label: 'Top 3' }, { value: '5', label: 'Top 5' }]} /></div>
      <button type="button" className="btn accent w-full" disabled={!titleOk} onClick={() => go(1)}>Next: clips</button></>}
    {step === 1 && <>
      <p className="m-0 text-muted">Number {d.count} plays first and number 1 plays last, so the funniest goes at the bottom. Hold the dots to drag.</p>
      <Reorder.Group axis="y" values={d.clips} onReorder={(clips: Clip[]) => set({ clips })} className="m-0 p-0 grid gap-2.5">{d.clips.map((c, i) => <ClipRow key={c.id} c={c} rank={full ? rankOf(d, i) : d.count - i} open={() => setOpen(c.id)} />)}</Reorder.Group>
      {!full && <FileButton label={d.clips.length ? `Add ${d.count - d.clips.length} more` : `Add your ${d.count} clips`} accept="video/*" className={`btn w-full ${d.clips.length ? '' : 'accent'}`} onFiles={(f) => void add(f)} />}
      <Disclosure label="A reaction clip before number 1" hint={d.reaction ? d.reaction.name : 'Optional. About one second, full screen.'}><div className="grid gap-2 pt-3">{d.reaction && <p className="m-0">{d.reaction.name}</p>}<div className="flex gap-2 flex-wrap"><FileButton label={d.reaction ? 'Choose another' : 'Add a reaction clip'} accept="video/*" onFile={(f) => { setBusy('Uploading the reaction...'); void upload(f, 'clip', f.name).then((r) => { setBusy(''); if (r.ok) set({ reaction: { url: r.body.url, name: r.body.name } }); else setErr(r.message ?? 'It could not be uploaded.') }) }} />{d.reaction && <button type="button" className="btn quiet" onClick={() => set({ reaction: undefined })}>Remove it</button>}</div></div></Disclosure>
      <button type="button" className="btn accent w-full" disabled={!ready} onClick={() => go(2)}>{!full ? `Add ${d.count - d.clips.length} more clip${d.count - d.clips.length === 1 ? '' : 's'}` : d.clips.some((c) => c.busy) ? 'Uploading...' : d.clips.some((c) => c.error) ? 'One clip has a problem' : ready ? 'Next: jokes' : `Tap the funny moment in ${d.clips.filter((c) => !c.set).length} clip${d.clips.filter((c) => !c.set).length === 1 ? '' : 's'}`}</button></>}
    {step === 2 && <>
      <section className={`card p-4 ${G} gap-3`}><h2 className="text-lg m-0">1. Save the picture of your clips</h2><p className="m-0 text-muted">It shows what happens in each clip, so the jokes fit.</p><button type="button" className="btn w-full" disabled={!!busy} onClick={() => void picture()}>{busy ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Download size={18} aria-hidden />}{busy || 'Save the picture'}</button></section>
      <section className={`card p-4 ${G} gap-3`}><h2 className="text-lg m-0">2. Send it to Claude or ChatGPT with this</h2><button type="button" className="btn w-full" onClick={() => void navigator.clipboard.writeText(prompt).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500) })}>{copied ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}{copied ? 'Copied' : 'Copy the prompt'}</button><p className="m-0 text-sm text-muted">Attach the picture, paste the prompt, send. If it asks about a clip, answer it.</p></section>
      <section className={`card p-4 ${G} gap-3`}><h2 className="text-lg m-0">3. Paste the whole answer</h2><TextArea label="The answer" value={answer} onChange={setAnswer} rows={7} placeholder={`HOOK: Bruh, don't lean\nHOOK CLIP: 5\n5 LABEL: Free swim\n5 JOKE: ...`} /><button type="button" className="btn accent w-full" disabled={answer.trim().length < 20} onClick={use}>Use these jokes</button></section>
      <button type="button" className="btn quiet w-full" onClick={own}>I will write them myself</button></>}
    {step === 3 && <>
      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Parts">{['Start', ...d.clips.map((_, i) => String(rankOf(d, i))), 'End'].map((l, i) => <button key={l} type="button" role="tab" aria-selected={chip === i} onClick={() => setAt(i)} className={`rw-part ${chip === i ? 'on' : ''}`}>{l}</button>)}</div>
      <Preview d={d} i={chip === 0 ? Math.max(0, d.count - d.hookRank) : chip > d.clips.length ? d.clips.length - 1 : chip - 1} sounds={sounds} />
      <p className="m-0 text-sm text-muted text-center">Your clip, the words and the sound. When it is made, the voice is added, and black bars and any writing you chose to remove come off.</p>
      {chip === 0 ? <><TextField label="First line" value={d.hook} onChange={(hook) => set({ hook })} placeholder="Bruh, don't lean" hint="2 to 6 words, said just before it goes wrong. It is on the very first frame." /><Picker label="It opens on clip" value={String(d.hookRank)} onChange={(v) => set({ hookRank: Number(v) })} options={d.clips.map((c, i) => ({ value: String(rankOf(d, i)), label: `Number ${rankOf(d, i)}`, sub: c.name }))} /></>
        : chip > d.clips.length ? <TextField label="Last line" value={d.end} onChange={(end) => set({ end })} placeholder="Subscribe, or your plate is next" />
          : (() => { const c = d.clips[chip - 1], r = rankOf(d, chip - 1); return (<><TextArea label={`Joke of number ${r}`} value={c.joke} onChange={(joke) => clip(c.id, { joke })} rows={2} placeholder="He was only checking the temperature." /><SoundPick label="Sound" value={c.soundId} onChange={(soundId) => clip(c.id, { soundId })} sounds={sounds} />{r === 1 && <SoundPick lead label="Sound just before number 1" value={d.leadId || 'none'} onChange={(leadId) => set({ leadId: leadId === 'none' ? '' : leadId })} sounds={sounds} />}{d.template === 'list' && <TextField label="Name in the list" value={c.label} onChange={(label) => clip(c.id, { label })} maxLength={22} />}
            <div className="grid gap-1.5"><span className="font-semibold">While the joke is said</span><Segmented label="While the joke is said" value={c.show ?? 'auto'} onChange={(v) => clip(c.id, { show: v === 'auto' ? undefined : (v as 'replay' | 'on') })} options={[{ value: 'auto', label: 'Best fit' }, { value: 'replay', label: 'Slow replay' }, { value: 'on', label: 'Play on' }]} /></div><button type="button" className="btn quiet justify-self-start" onClick={() => setOpen(c.id)}>Change the cut or the moment</button></>) })()}
      <Disclosure label="Voice, music and style" hint="All set already"><div className={`${G} gap-4 pt-3`}><OwnVoice value={d.recording as never} onChange={(u) => set({ recording: u as RankDraft['recording'] })} hint="Read these in one go: the first line, each joke from the first number to number 1, then the last line." />{!d.recording && <VoicePicker value={d.voice} onChange={(voice) => set({ voice })} />}
        <Picker label="Music" value={d.track} onChange={(track) => set({ track })} options={[...MUSIC.filter((m) => m.mood === 'funny' || m.mood === 'upbeat').map((m) => ({ value: m.id, label: m.title, group: m.mood === 'funny' ? 'Funny' : 'Upbeat' })), { value: 'none', label: 'No music', group: 'Quiet' }]} /><Segmented label="How loud the music is" value={d.level} onChange={(level) => set({ level })} options={[{ value: 'soft', label: 'Soft' }, { value: 'normal', label: 'Normal' }, { value: 'loud', label: 'Loud' }]} />
        <Picker label="Template" value={d.template} onChange={(template) => set({ template })} options={(Object.keys(TEMPLATE_NOTE) as RankTemplate[]).map((t) => ({ value: t, label: TEMPLATE_NOTE[t].label, sub: TEMPLATE_NOTE[t].sub }))} /></div></Disclosure>
      {d.recording && <p className="card m-0 p-3 text-sm whitespace-pre-line">{`Read this:\n${[d.hook, ...d.clips.map((c) => c.joke), d.end].join('\n')}`}</p>}
      <button type="button" className="btn accent w-full" disabled={!!busy || !isConfigured(cfg)} onClick={() => void make()}><Play size={18} aria-hidden />{busy || (d.film ? 'Make it again' : 'Make the video')}</button><p className="m-0 text-sm text-muted">Takes about 6 to 8 minutes. You can close the app.</p></>}
    {err && <p role="alert" className="card m-0 p-3 text-error">{err}</p>}
    {!d.film && (d.clips.length > 0 || d.title) && <button type="button" className="btn quiet justify-self-start" onClick={() => { clearRank(); setD(NEW_RANK); setErr(''); setAnswer('') }}><Plus size={16} className="rotate-45" aria-hidden />Start over</button>}
    {step > 0 && <button type="button" className="btn quiet justify-self-start" onClick={() => go(step - 1)}><ArrowLeft size={16} aria-hidden />Back</button>}
  </div>
  <ClipEditor clip={cur} rank={curI < 0 ? 1 : d.count - curI} count={d.count} onChange={(p) => cur && clip(cur.id, p)} onClose={() => setOpen(null)} onMove={(k) => setD((x) => { const L = [...x.clips], j = curI + k; if (j < 0 || j >= L.length) return x; [L[curI], L[j]] = [L[j], L[curI]]; return { ...x, clips: L } })} onRemove={() => { const id = open; setOpen(null); setD((x) => ({ ...x, clips: x.clips.filter((c) => c.id !== id) })) }} />
  </Page></>)
}
export const feelText = (f: SoundFeel) => FEEL_NOTE[f]
