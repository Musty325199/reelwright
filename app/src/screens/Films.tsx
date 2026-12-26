import { toTop } from '../lib/scroll'
import { loadRank } from '../lib/rank'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Check, Copy, Download, Loader2, Play, Square, Trash2, Volume2 } from 'lucide-react'
import { FILM_ROLES, checkFilmInput, picturesIn, scriptIn, spokenOnly, writerPrompt, speakerOf, type Captions, type Drawn, type FilmInput, type MusicPick, type TopicIdea, type Upload } from '@core'
import { Header, Page } from '../components/Shell'
import { EmptyState, ErrorState, SkeletonRows } from '../components/States'
import { Chip, Disclosure } from '../components/Facts'
import { Picker, RadioCards, Segmented, Sheet, TextArea, TextField, Toggle } from '../components/controls'
import { api, apiImage, isConfigured, useConfig } from '../lib/phone'
import { addFresh, fresh, STYLE_NAME, useFilm, useFilms, type Film, type FilmRow } from '../lib/films'
import { Connect } from './Phone'
import { FindTopic } from './FindTopic'
import { Maker } from '../components/Maker'
import { CAPTIONS0, CaptionPicker, DrawnPicker, MUSIC0, MusicPicker, OwnVoice, VoicePicker } from '../components/Look'

const G = 'grid grid-cols-[minmax(0,1fr)]'
const time = (s?: number) => (s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '')
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ')
export function Pic({ path, alt, tall, className = '' }: { path: string; alt: string; tall?: boolean; className?: string }) {
  const [u, setU] = useState<string | null>(null); useEffect(() => { let on = true; setU(null); void apiImage(path).then((x) => on && setU(x)); return () => { on = false } }, [path])
  return <span className={`block w-full overflow-hidden rounded-[10px] bg-surface2 ${tall ? 'aspect-[9/16]' : 'aspect-video'} ${className}`}>{u ? <img src={u} alt={alt} className="block w-full h-full object-cover" /> : <span className="skeleton block w-full h-full" />}</span>
}
const stateChip = (f: Pick<FilmRow, 'state' | 'waitingFor' | 'stage'>) => f.state === 'done' ? <Chip tone="ok">Ready</Chip> : f.state === 'failed' ? <Chip tone="bad">Failed</Chip> : f.state === 'paused' ? <Chip tone="plain">Paused</Chip> : f.state === 'waiting' ? <Chip tone="warn">{f.waitingFor === 'writer' ? 'Waiting for the best writer' : f.waitingFor === 'script' ? 'Read the script' : 'Check the scenes'}</Chip> : <Chip tone="plain" icon={<Loader2 size={14} className="animate-spin" aria-hidden />}>Working</Chip>
function Row({ f }: { f: FilmRow }) {
  return (
    <Link to={`/film?id=${f.id}`} className="card p-3 no-underline text-inherit flex gap-3 items-center h-full active:translate-y-0.5 lg:hover:border-linestrong">
      {(f.thumb || f.seconds) && f.stage !== 'story' ? <span className={f.format === 'short' ? 'w-14 shrink-0' : 'w-24 shrink-0'}><Pic path={`/films/${f.id}/img/${f.thumb ? 'thumb1' : 's0'}.jpg`} alt="" tall={f.format === 'short'} /></span> : null}
      <span className="min-w-0 flex-1 grid gap-1"><span className="label-caps">{f.rank ? 'Ranking' : STYLE_NAME[f.style]} · {f.format === 'short' ? 'Short' : 'Long'}{f.seconds ? ` · ${time(f.seconds)}` : ''}</span><span className="font-display font-bold text-lg leading-tight break-words">{f.title}</span><span className="flex flex-wrap items-center gap-2">{stateChip(f)}{f.state === 'running' && f.step && <span className="text-sm text-muted">{f.step}</span>}</span></span>
    </Link>)
}
function List({ kicker, title, pick, empty }: { kicker: string; title: string; pick: (f: FilmRow) => boolean; empty: ReactNode }) {
  const { films, error, reload, connected } = useFilms(); const L = films?.filter(pick)
  return (<><Header kicker={kicker} title={title} /><Page><div className={`${G} gap-3 ${L?.length ? 'max-w-2xl lg:max-w-none lg:grid-cols-2 2xl:grid-cols-3 lg:gap-4 items-start' : 'max-w-2xl'}`}>
    {!connected ? <><p className="m-0">Connect this phone to your studio once. After that everything runs from here.</p><Connect /></> : error ? <ErrorState what="Your films could not be loaded" why={error} fix="Check your connection and try again." onRetry={() => void reload()} /> : !L ? <SkeletonRows /> : L.length ? L.map((f) => <Row key={f.id} f={f} />) : empty}
  </div></Page></>)
}
const start = <Link to="/new" className="btn accent no-underline">Make a video</Link>
export const Projects = () => <List kicker="Reelwright" title="Projects" pick={() => true} empty={<EmptyState art="strip" title="No videos yet" body="Give it an idea. It writes, voices, draws and edits the video, and asks you twice on the way." action={start} />} />
export const Live = () => <List kicker="Happening now" title="Live" pick={(f) => f.state !== 'done'} empty={<EmptyState art="slate" title="Nothing is running" body="Videos being made, and videos waiting for you, show here." action={start} />} />
export const Packages = () => <List kicker="Finished" title="Packages" pick={(f) => f.state === 'done'} empty={<EmptyState art="reel" title="No finished videos yet" body="Each finished video lands here with thumbnails, title, description, tags and pinned comment." action={start} />} />

const DRAFT = 'rw.film.draft2'; type Draft = { from: 'find' | 'mine' | 'script'; voices: boolean; idea: string; format: 'short' | 'long'; minutes: string; style: FilmInput['style'] | 'auto'; drawn: Drawn | 'auto'; truth: FilmInput['truth'] | 'auto'; voice: string; channel: string; tone: string; role: string; skin: string; lines: string; captions?: Captions; music?: MusicPick; recording?: Upload }
const EMPTY: Draft = { from: 'find', voices: false, idea: '', format: 'short', minutes: '6', style: 'auto', drawn: 'auto', truth: 'auto', voice: 'auto', channel: '', tone: '', role: 'auto', skin: 'auto', lines: '' }
/** "Recommended" everywhere; he can still change each one */
const FRESH: Partial<Draft> = { style: 'auto', drawn: 'auto', truth: 'auto', voice: 'auto', captions: undefined, music: undefined, role: 'auto', skin: 'auto', voices: false, recording: undefined }
/** names in front of a line, like MAYA: ... */
const namesIn = (t: string) => [...new Set(t.split(/\n+/).map((l) => speakerOf(l)?.name.toUpperCase()).filter((n): n is string => !!n && !/^(NARRATOR|N|VOICE ?OVER|VO)$/.test(n)))]
const wordCount = (t: string) => spokenOnly(scriptIn(t)).split(/\n+/).map((l) => speakerOf(l)?.text ?? l).join(' ').trim().split(/\s+/).filter(Boolean).length
const STYLES: { value: FilmInput['style']; label: string; sub: string }[] = [{ value: 'stick', label: 'Stickman', sub: 'Drawn 2D people in four styles. Fastest.' }, { value: 'blocky', label: 'Blocky 3D', sub: '3D characters and sets. Slowest to make.' }, { value: 'real', label: 'Real images', sub: 'Free stock photos and clips with depth and film look.' }, { value: 'body', label: 'Inside the body', sub: '3D organs, blood and nerves. Your phone or laptop makes the video.' }]
/** laptop: the work on the left, the choices and the main button beside it; on a phone the same things in one column */
const SIDE = 'lg:grid-cols-[minmax(0,1fr)_minmax(340px,400px)] lg:gap-x-8 lg:items-start', STICK = 'lg:sticky lg:top-24', isWide = () => typeof matchMedia === 'function' && matchMedia('(min-width: 1024px)').matches
export function NewFilm() {
  const cfg = useConfig(); const nav = useNavigate(); const [params] = useSearchParams(); const [d, setD] = useState<Draft>(() => { try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(DRAFT) ?? '{}'), ...FRESH, idea: params.get('topic') ?? '', ...(params.get('script') ? { from: 'script' as const, lines: '' } : params.get('topic') ? { from: 'mine' as const } : {}) } } catch { return EMPTY } })
  const set = (p: Partial<Draft>) => setD((x) => { const n = { ...x, ...p }; try { localStorage.setItem(DRAFT, JSON.stringify(n)) } catch { /* fine */ } return n }); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const go = async (o: Partial<Draft> = {}) => {
    const x = { ...d, ...o }, mine = x.from === 'script'; if (mine && wordCount(x.lines) < 20) { setErr('Paste the whole script first. It needs at least 20 words.'); return } const c = checkFilmInput({ ...x, lines: mine ? x.lines : '', voices: x.voices ? 'many' : undefined, captions: x.captions ?? 'auto', music: x.music ?? 'auto', minutes: Number(x.minutes), hero: { role: x.role, skin: x.skin } }); if (!c.ok) { setErr(c.message); return } setBusy(true); setErr('')
    const r = await api<{ id: string }>('/films', { method: 'POST', body: c.input }); setBusy(false); if (!r.ok) { setErr(r.message ?? 'Could not start.'); return } if (mine) set({ lines: '', idea: '' }); addFresh({ id: r.body.id, title: c.input.idea.slice(0, 80), at: Date.now() }); nav(`/film?id=${r.body.id}`)
  }
  return (<><Header kicker="Any niche" title="New video" /><Page>
    <div className={`${G} gap-5 max-w-xl lg:max-w-none`}>
      {!isConfigured(cfg) && <Connect />}
      <div className="grid gap-2.5 lg:max-w-xl lg:grid-cols-2"><p className="m-0 font-semibold lg:col-span-2">What are you making?</p>
        <div className="card p-3.5 grid gap-0.5" style={{ borderColor: 'var(--c-accent)' }} aria-current="true"><b>Story or documentary</b><span className="text-sm text-muted">Everything below</span></div>
        <Link to="/rank" className="card p-3.5 grid gap-0.5 no-underline text-inherit active:translate-y-0.5"><b>Ranking Short</b><span className="text-sm text-muted">{loadRank().clips.length || loadRank().title ? 'Continue the one you started' : 'Your own clips, 5 to 1, with jokes and sounds'}</span></Link></div>
      <div className="lg:max-w-xl"><Segmented label="Where the topic comes from" value={d.from} onChange={(from) => set({ from })} options={[{ value: 'find', label: 'Find a topic' }, { value: 'mine', label: 'My idea' }, { value: 'script', label: 'My script' }]} /></div>
      {d.from === 'find' && err && <p role="alert" className="card m-0 p-3 text-error">{err}</p>}
      {d.from === 'find' ? <FindTopic format={d.format} onFormat={(format) => set({ format })} starting={busy} onStart={(t: TopicIdea, format, style) => void go({ ...EMPTY, ...FRESH, from: 'mine', channel: d.channel, minutes: d.minutes, idea: t.idea, truth: t.truth, format, style: style ?? 'auto' })} onPick={(t: TopicIdea, format, style) => { set({ ...FRESH, from: 'mine', idea: t.idea, truth: t.truth, format, style: style ?? 'auto' }); toTop() }} /> : <div className={`${G} gap-5 ${SIDE}`}><div className={`${G} gap-5 ${STICK}`}>
      {d.from === 'script' ? <>
      <TextArea label="Your script" value={d.lines} onChange={(lines) => set({ lines, ...(wordCount(lines) > 0 ? { format: wordCount(lines) > 190 ? 'long' : 'short', ...(picturesIn(lines) > 5 && wordCount(lines) > 190 ? { style: 'real' } : {}) } : {}) })} rows={12} placeholder={'Every day in the park, this old man gave his lunch away.\nVictor laughed at him.\nOne year later, Victor had nothing left.'} hint={d.lines.trim() ? `${wordCount(d.lines)} words, about ${time(Math.round(wordCount(d.lines) / 2.75))}.${picturesIn(d.lines) ? ` ${picturesIn(d.lines)} pictures are written in it.` : ''} It is used word for word. No AI rewrites it.` : 'Paste it here. One voice reads it all, word for word. Put a name in a line and that person appears in the picture.'} />
      {namesIn(d.lines).length > 0 && <Toggle label="A separate voice for each name" hint={`Off: one voice reads everything and the names in front (${namesIn(d.lines).slice(0, 3).join(', ')}) are not said.`} checked={d.voices} onChange={(voices) => set({ voices })} />}
      <WriterPrompt channel={d.channel} />
      </> : <TextArea label="What is the video about?" value={d.idea} onChange={(idea) => set({ idea })} rows={3} placeholder="A night guard notices one painting changes every morning" hint="One or two sentences. Specific beats general." />}
      <RadioCards label="Length" value={d.format} onChange={(format) => set({ format })} options={[{ value: 'short', label: 'Short', sub: '9:16 · 35-55s' }, { value: 'long', label: 'Long video', sub: '16:9 · 3-12 min' }]} />
      {d.format === 'long' && d.from === 'mine' && <Picker label="How long?" value={d.minutes} onChange={(minutes) => set({ minutes })} options={['3', '4', '5', '6', '8', '10', '12'].map((m) => ({ value: m, label: `About ${m} minutes` }))} />}
      {err && <p role="alert" className="card m-0 p-3 text-error">{err}</p>}
      <button type="button" className="btn accent w-full" disabled={busy || !isConfigured(cfg)} onClick={() => void go()}>{busy ? 'Starting...' : d.recording ? 'Use my recording' : d.from === 'script' ? 'Use this script' : 'Write the script'}</button>
      <p className="m-0 text-sm text-muted">You approve the script, then the scenes. Nothing is made before that. You can close the app while it works.</p></div>
      <Disclosure defaultOpen={isWide()} label="Look, voice, captions, music" hint={[d.style !== 'auto', d.voice !== 'auto', !!d.captions, !!d.music].filter(Boolean).length ? 'You changed some of these' : 'All set to Recommended. Open to choose yourself.'}>
        <div className={`${G} gap-5 pt-3`}>
      <RadioCards label="What kind of video?" cols={1} value={d.truth} onChange={(truth) => set({ truth })} options={[{ value: 'auto', label: 'Recommended', sub: 'The studio decides from your idea' }, { value: 'story', label: 'Made-up story', sub: 'Drama, horror, comedy, mystery, moral stories' }, { value: 'true', label: 'True story or facts', sub: 'It searches the web first and only uses facts it finds. You see the sources.' }, { value: 'advice', label: 'Explainer or advice', sub: 'Psychology, money, habits, how things work' }]} />
      <RadioCards label="Look" cols={1} value={d.style} onChange={(style) => set({ style })} options={[{ value: 'auto', label: 'Recommended', sub: 'The studio picks what fits this video best' }, ...STYLES]} />
      {(d.style === 'stick' || d.style === 'auto') && <DrawnPicker auto value={d.drawn} onChange={(drawn) => set({ drawn, ...(drawn !== 'auto' ? { style: 'stick' } : {}) })} />}
      {!d.recording && <VoicePicker auto value={d.voice} onChange={(voice) => set({ voice })} />}
      <CaptionPicker auto value={d.captions} onChange={(captions) => set({ captions })} />
      <MusicPicker auto value={d.music} onChange={(music) => set({ music })} />
          <TextField label="Channel" optional value={d.channel} onChange={(channel) => set({ channel })} hint="Keeps your films grouped and the tone steady." />
          <TextField label="Tone" optional value={d.tone} onChange={(tone) => set({ tone })} placeholder="creepy but funny" />
          {d.style !== 'real' && d.style !== 'body' && <Picker label="Main character" value={d.role} onChange={(role) => set({ role })} options={[{ value: 'auto', label: 'Let it choose' }, ...FILM_ROLES.map((r) => ({ value: r as string, label: cap(r) }))]} />}
          {d.style !== 'real' && d.style !== 'body' && d.role !== 'auto' && <Picker label="Skin" value={d.skin} onChange={(skin) => set({ skin })} options={['auto', 'light', 'tan', 'brown', 'dark'].map((r) => ({ value: r, label: r === 'auto' ? 'Let it choose' : cap(r) }))} />}
          <OwnVoice value={d.recording} onChange={(recording) => set({ recording })} hint="Already recorded the whole video? It writes down what you said and builds the scenes around your voice." />
          {d.from === 'mine' && <Toggle label="Characters speak in their own voices" hint="Off: one voice tells the whole story, like most channels." checked={d.voices} onChange={(voices) => set({ voices })} />}
        </div>
      </Disclosure>
      </div>}
    </div></Page></>)
}

/** Free Claude or ChatGPT writes better than the free models in here, so it gets a prompt that also asks for every picture. */
function WriterPrompt({ topic = '', channel }: { topic?: string; channel?: string }) {
  const [t, setT] = useState(topic), [min, setMin] = useState('8'), [ok, setOk] = useState(false)
  return (<Disclosure label="Get a script from Claude or ChatGPT" hint="For long videos with real pictures. Free."><div className={`${G} gap-3 pt-3`}><p className="m-0">Copy this prompt into Claude or ChatGPT. It checks the facts, writes the script and chooses every picture. Then paste its whole answer above.</p>
    <TextArea label="Topic" value={t} onChange={setT} rows={2} placeholder="How FTX lost 8 billion dollars" /><Picker label="How long?" value={min} onChange={setMin} options={['5', '6', '8', '10', '12'].map((m) => ({ value: m, label: `About ${m} minutes` }))} />
    <button type="button" className="btn w-full" disabled={t.trim().length < 4} onClick={() => { void navigator.clipboard.writeText(writerPrompt({ topic: t, minutes: Number(min), channel })).then(() => { setOk(true); setTimeout(() => setOk(false), 2000) }) }}>{ok ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}{ok ? 'Copied' : 'Copy the prompt'}</button></div></Disclosure>)
}
function CopyBox({ label, text }: { label: string; text: string }) {
  const [ok, setOk] = useState(false); if (!text) return null
  return (<section className={`card p-3 ${G} gap-2`} aria-label={label}><div className="flex items-center justify-between gap-2"><h3 className="m-0 text-base">{label}</h3><button type="button" className="btn quiet !min-h-10" onClick={() => { void navigator.clipboard.writeText(text).then(() => { setOk(true); setTimeout(() => setOk(false), 1600) }) }}>{ok ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}{ok ? 'Copied' : 'Copy'}</button></div><p className="m-0 whitespace-pre-wrap break-words text-sm">{text}</p></section>)
}
function Working({ film, starting }: { film: Film; starting: boolean }) {
  const at = film.busyUntil && !starting ? new Date(film.busyUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''
  const long = film.input?.format === 'long', t = film.stopping ? 'This takes up to a minute. What is already made is kept.' : at ? `The best writers are busy. Trying again at ${at}. If they are still busy after that, it stops and asks for your script.` : starting || film.state === 'queued' ? 'GitHub is starting. This takes up to a minute.' : film.stage === 'story' ? (film.input?.truth === 'true' ? 'Searching and checking facts takes about 3 to 6 minutes.' : 'Usually 5 to 15 minutes: it plans, writes, then a strict editor checks it.') : film.rank ? 'It cuts your clips, records the voice and edits everything. About 6 to 8 minutes.' : film.stage === 'board' ? (long ? 'Planning, voices and previews. A long video takes about 10 to 20 minutes.' : 'Planning, voices and previews. About 4 to 6 minutes.') : long ? 'Several machines are drawing it. About 15 to 30 minutes.' : 'Several machines are drawing it. About 3 to 8 minutes.'
  return (<section className={`card p-4 ${G} gap-2`} role="status"><p className="m-0 font-semibold flex items-center gap-2"><Loader2 size={18} className="animate-spin" aria-hidden />{starting ? 'Starting' : at ? 'Waiting for the best writer' : film.step ?? 'Waiting to start'}</p><p className="m-0 text-muted">{t} You can close the app.</p></section>)
}
function Verdict({ v }: { v: NonNullable<NonNullable<Film['story']>['verdict']> }) {
  const list = <ul className="m-0 pl-5 grid gap-1">{v.notes.map((n) => <li key={n} className="text-sm break-words">{n}</li>)}</ul>
  return (<section className={`card p-3 ${G} gap-2`} aria-label="Strict check"><div className="flex items-center justify-between gap-2"><h2 className="m-0 text-base">Strict check</h2>{v.pass ? <Chip tone="ok">Passed</Chip> : <Chip tone="bad">Not good enough</Chip>}</div>
    <p className="m-0 text-sm">Hook {v.hook}/10, clear {v.clear}/10, logic {v.logic}/10, ending {v.ending}/10</p>
    {v.retell && <p className="m-0 text-sm text-muted">What a stranger understood: {v.retell}</p>}{v.notes.length > 0 && (v.pass ? <Disclosure label="Small things it noticed" count={v.notes.length}><div className="pt-2">{list}</div></Disclosure> : list)}</section>)
}
/** His own script goes into this same video, so nothing is left waiting behind it. */
function PasteOwn({ step, busy, main }: { step: (b: Record<string, unknown>) => Promise<boolean>; busy: boolean; main?: boolean }) {
  const [open, setOpen] = useState(false), [text, setText] = useState(''), [sending, setSending] = useState(false), n = wordCount(text)
  return (<><button type="button" className={`btn ${main ? 'accent' : 'quiet'}`} onClick={() => setOpen(true)}>Use my own script</button>
    <Sheet open={open} onOpenChange={setOpen} title="Your script"><div className={`${G} gap-4`}>
      <TextArea label="Paste the whole script" rows={10} value={text} onChange={setText} hint={n ? `${n} words, about ${time(Math.round(n / 2.75))}. It is used word for word. No AI rewrites it.` : 'It is used word for word in this same video. No AI rewrites it.'} />
      <button type="button" className="btn accent w-full" disabled={busy || sending || n < 20} onClick={() => { setSending(true); void step({ step: 'script', text }).then((ok) => { setSending(false); if (ok) { setOpen(false); setText('') } }) }}>{sending ? 'Sending...' : 'Use this script'}</button></div></Sheet></>)
}
/** The script could not be written, so it asks for his. */
function NeedScript({ film, step, busy }: { film: Film; step: (b: Record<string, unknown>) => Promise<boolean>; busy: boolean }) {
  return (<section className={`card p-4 ${G} gap-3`} role="status"><p className="m-0 font-semibold">This video needs a script</p><p className="m-0">{film.message}</p><div className="flex gap-2 flex-wrap"><PasteOwn step={step} busy={busy} main /></div>{film.input?.format === 'long' && <WriterPrompt topic={film.input?.idea} channel={film.input?.channel} />}</section>)
}
/** Parked until the best writers are free. Nothing to do, but he can try now or bring his own script. */
function WriterWait({ film, step, busy }: { film: Film; step: (b: Record<string, unknown>) => Promise<boolean>; busy: boolean }) {
  return (<section className={`card p-4 ${G} gap-3`} role="status"><p className="m-0 font-semibold">Waiting for the best writer</p><p className="m-0">{(film.message ?? '').replace(/^Waiting for the best writer\. /, '')}</p>
    <div className="flex gap-2 flex-wrap"><button type="button" className="btn" disabled={busy} onClick={() => void step({ step: 'resume' })}>Try now</button><PasteOwn step={step} busy={busy} /></div></section>)
}
function ScriptStep({ film, step, busy }: { film: Film; step: (b: Record<string, unknown>) => Promise<boolean>; busy: boolean }) {
  const [own, setOwn] = useState<Upload | undefined>(film.input?.recording); const [style, setStyle] = useState<FilmInput['style']>(film.input?.style ?? 'stick'); const [drawn, setDrawn] = useState<Drawn>(film.input?.drawn ?? 'classic'); const [voice, setVoice] = useState(film.input?.voice ?? 'am_michael'); const { look, fields } = useLook(film); const rec = film.picks
  const s = film.story!; const [text, setText] = useState(s.text); const [note, setNote] = useState(''); useEffect(() => setText(s.text), [s.hash]) // eslint-disable-line react-hooks/exhaustive-deps
  const said = spokenOnly(text), pics = picturesIn(text), lines = said.split('\n').filter((l) => l.trim()).length, words = said.replace(/^[A-Za-z0-9 ]+:/gm, '').trim().split(/\s+/).filter(Boolean).length, edited = text.trim() !== s.text
  return (<section className={`${G} gap-4 ${SIDE} lg:grid-rows-[auto_1fr]`} aria-label="Script"><div className={`${G} gap-4`}>
    {s.verdict && <Verdict v={s.verdict} />}
    {(s.unsourced.length > 0 || s.problems.length > 0) && <div className={`card p-3 ${G} gap-1`} role="note"><p className="m-0 font-semibold">Look at this before you approve</p>{s.unsourced.map((u) => <p key={`${u.line}${u.number}`} className="m-0 text-sm">Line {u.line + 1}: the number {u.number} was not found in any source.</p>)}{s.problems.map((p) => <p key={p} className="m-0 text-sm">{p}</p>)}</div>}
    <TextArea label="Script" value={text} onChange={setText} rows={Math.min(24, Math.max(12, lines + 6))} hint={`${words} words, about ${time(Math.round(words / 2.75 + lines * 0.12))}. Edit any line.${/^[A-Z0-9 ]+:/m.test(text) ? ' The name before the colon is who says it.' : ' One voice reads it all.'}${pics ? ` The ${pics} lines in [brackets] are the pictures. They are not read out.` : ''}`} /></div>
    <div className={`${G} gap-4 lg:row-span-2 lg:col-start-2 lg:row-start-1`}><OwnVoice value={own} onChange={setOwn} hint="Read this script out loud. Pauses and small slips are fine: it finds every word and cuts the scenes and captions to your voice." />
    <section className={`${G} gap-4`} aria-label="Look and sound"><div><h2 className="text-xl m-0">Look and sound</h2>{rec?.why && <p className="m-0 text-muted">{rec.why}</p>}</div>
      <RadioCards label="Look" cols={1} value={style} onChange={setStyle} options={STYLES.map((o) => (o.value === rec?.style ? { ...o, label: `${o.label} (recommended)` } : o))} />
      {style === 'stick' && <DrawnPicker value={drawn} rec={rec?.drawn} onChange={(v) => v !== 'auto' && setDrawn(v)} />}
      {!own && <VoicePicker value={voice} rec={rec?.voice} onChange={setVoice} />}{fields}</section>
    <button type="button" className="btn accent w-full lg:order-first" disabled={busy} onClick={() => void step({ step: 'board', hash: s.hash, text, recording: own ?? null, style, drawn, voice, look })}>{edited ? 'Approve my version' : 'Approve the script'}</button></div>
    <div className={`${G} gap-4 lg:content-start`}><div className={`card p-3 ${G} gap-3`}><TextField label="Or ask for a change" value={note} onChange={setNote} placeholder="Make the ending darker" /><button type="button" className="btn quiet justify-self-start" disabled={busy || !note.trim()} onClick={() => void step({ step: 'rewrite', note }).then((ok) => { if (ok) setNote('') })}>Rewrite it</button></div>
    {!!film.facts?.length && <Disclosure label="Facts it used" count={film.facts.length}><ul className="m-0 pl-5 grid gap-2 pt-2">{film.facts.map((f) => <li key={f.claim} className="text-sm break-words">{f.claim} {f.url && <a href={f.url} target="_blank" rel="noreferrer">{new URL(f.url).hostname.replace('www.', '')}</a>}{f.status === 'single_source' && <span className="text-muted"> (one source)</span>}</li>)}</ul></Disclosure>}
    {!!s.hooks.length && <Disclosure label="Other first lines" count={s.hooks.length}><ul className="m-0 pl-5 grid gap-1 pt-2">{s.hooks.map((h) => <li key={h}>{h}</li>)}</ul></Disclosure>}</div>
  </section>)
}
function VoiceCheck({ id, rev }: { id: string; rev?: number }) {
  const [u, setU] = useState(''); const [e, setE] = useState(''); useEffect(() => setU(''), [rev])
  return u ? <audio controls playsInline autoPlay src={u} className="w-full" onError={() => { setU(''); setE('It could not be played. Tap to try again.') }} /> : <div><button type="button" className="btn quiet" onClick={() => void api<{ url: string; play?: string }>(`/films/${id}/link/voice`).then((r) => (r.ok ? (setE(''), setU(r.body.play ?? r.body.url)) : setE(r.message ?? 'Not ready.')))}><Volume2 size={18} aria-hidden />Listen to the voices and music</button>{e && <p className="m-0 text-error">{e}</p>}</div>
}
const useLook = (film: Film, noMusic = false) => { const [captions, setCaptions] = useState(film.input?.captions ?? CAPTIONS0); const [music, setMusic] = useState(film.input?.music ?? MUSIC0); return { look: { captions, music }, fields: <><CaptionPicker value={captions} rec={film.picks?.captions} onChange={(v) => v && setCaptions(v)} />{!noMusic && <MusicPicker value={music} rec={film.picks?.music} onChange={(v) => v && setMusic(v)} />}</> } }
/** New captions or music on a finished video. The script, voices and scenes stay as they are. */
function Redo({ film, step }: { film: Film; step: (b: Record<string, unknown>) => Promise<boolean> }) {
  const { look, fields } = useLook(film); return (<Disclosure label="Change the captions or music"><div className={`${G} gap-4 pt-3`}>{fields}<button type="button" className="btn w-full" onClick={() => void step({ step: 'render', boardRev: film.boardRev, look })}>Make it again with these</button><p className="m-0 text-sm text-muted">The script, voices and scenes stay the same. The new video replaces this one, so save this one first if you want both.</p></div></Disclosure>)
}
function ScenesStep({ film, step, busy }: { film: Film; step: (b: Record<string, unknown>) => Promise<boolean>; busy: boolean }) {
  const [fix, setFix] = useState<Record<number, string>>({}); const [open, setOpen] = useState<number | null>(null); const [draft, setDraft] = useState(''); const tall = film.input?.format === 'short', S = film.scenes ?? [], n = Object.keys(fix).length; useEffect(() => setFix({}), [film.boardRev])
  const real = film.input?.style === 'real', body = film.input?.style === 'body'; const { look, fields } = useLook(film, body)
  return (<section className={`${G} gap-4 ${SIDE}`} aria-label="Scenes"><div className={`${G} gap-4`}>
    {film.boardNote && <p className="card m-0 p-3" role="note">{film.boardNote}</p>}
    <VoiceCheck id={film.id} rev={film.rev} />
    <p className="m-0 text-muted">{S.length} scenes, {time(film.seconds)}. Tap a scene to change it.</p>
    <ul className={`m-0 p-0 list-none grid gap-3 ${tall ? 'grid-cols-3 md:grid-cols-5 lg:grid-cols-4 xl:grid-cols-6' : 'grid-cols-2 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3'}`}>{S.map((s, i) => (
      <li key={i}><button type="button" className="w-full p-0 bg-transparent border-0 text-left text-inherit cursor-pointer grid gap-1" onClick={() => { setOpen(i); setDraft(fix[i] ?? '') }} aria-label={`Scene ${i + 1}: ${s.what}`}>
        <Pic path={`/films/${film.id}/img/s${i}.jpg?r=${film.boardRev ?? 0}`} alt={s.what} tall={tall} className={i in fix ? 'outline outline-3 outline-[var(--c-accent)]' : ''} /><span className="text-xs text-muted leading-tight">{i + 1}. {i in fix ? 'Will change' : s.what}</span></button></li>))}</ul></div>
    <div className={`${G} gap-4 ${STICK}`}>
    {n > 0 && <button type="button" className="btn w-full" disabled={busy} onClick={() => void step({ step: 'fix', fixes: Object.entries(fix).map(([scene, note]) => ({ scene: +scene, note })) })}>Change {n} scene{n > 1 ? 's' : ''}</button>}
    {fields}
    {body ? n === 0 && <Maker film={film} captions={look.captions} onMade={(minutes) => void step({ step: 'made', boardRev: film.boardRev, minutes })} backup={tall ? () => void step({ step: 'render', boardRev: film.boardRev, look }) : undefined} />
      : <button type="button" className={`btn w-full ${n ? 'quiet' : 'accent'}`} disabled={busy} onClick={() => void step({ step: 'render', boardRev: film.boardRev, look })}><Play size={18} aria-hidden />Make the video</button>}</div>
    <Sheet open={open != null} onOpenChange={(o) => !o && setOpen(null)} title={`Scene ${(open ?? 0) + 1}`}>{open != null && S[open] && <div className={`${G} gap-4`}>
      <div className={tall ? 'w-40 mx-auto' : ''}><Pic path={`/films/${film.id}/img/s${open}.jpg?r=${film.boardRev ?? 0}`} alt={S[open].what} tall={tall} /></div><p className="m-0">{S[open].text}</p>
      {real && S[open].what.startsWith('picture:') && <button type="button" className="btn quiet" onClick={() => { setFix({ ...fix, [open]: '' }); setOpen(null) }}>Try another picture</button>}
      <TextArea label="What should it show?" rows={3} value={draft} onChange={setDraft} placeholder={real ? 'A courthouse in Canada, or [number: $26 MILLION | frozen by a bank]' : body ? 'Go closer and show the clot forming' : 'She drops the letter and steps back, scared'} />
      <div className="flex gap-2 flex-wrap"><button type="button" className="btn accent" disabled={!draft.trim()} onClick={() => { setFix({ ...fix, [open]: draft.trim() }); setOpen(null) }}>Add this change</button>{open in fix && <button type="button" className="btn quiet" onClick={() => { const x = { ...fix }; delete x[open]; setFix(x); setOpen(null) }}>Keep it as it is</button>}</div></div>}</Sheet>
  </section>)
}
function DoneStep({ film, step }: { film: Film; step: (b: Record<string, unknown>) => Promise<boolean> }) {
  const [u, setU] = useState(''); const [e, setE] = useState(''); const tall = film.input?.format === 'short', p = film.pack; const link = (n: string) => api<{ url: string; play?: string }>(`/films/${film.id}/link/${n}`)
  const own = film.madeOn === 'device', { look, fields } = useLook(film, true)
  useEffect(() => { if (own) return; void link('video').then((r) => (r.ok ? setU(r.body.play ?? r.body.url) : setE(r.message ?? 'Not ready.'))) }, [film.id, film.rev]) // eslint-disable-line react-hooks/exhaustive-deps
  const save = async (n: string) => { const r = await link(n); if (r.ok) window.location.href = r.body.url; else setE(r.message ?? 'Could not get the file.') }
  const words = p && <><h2 className="text-xl m-0">For YouTube</h2>{p.titles.map((t, i) => <CopyBox key={t} label={i ? `Title option ${i + 1}` : 'Title'} text={t} />)}<CopyBox label="Description" text={p.description} /><CopyBox label="Tags" text={p.tags.join(', ')} /><CopyBox label="Pinned comment" text={p.pinned} /></>
  if (own) return (<section className={`${G} gap-4 ${SIDE}`} aria-label="Finished video"><div className={`${G} gap-4`}><Maker film={film} captions={look.captions} onMade={() => undefined} /><Disclosure label="Change the captions"><div className="pt-3">{fields}</div></Disclosure></div><div className={`${G} gap-4`}>{words}</div></section>)
  return (<section className={`${G} gap-4 ${SIDE}`} aria-label="Finished video"><div className={`${G} gap-4`}>
    <div className={tall ? 'w-full max-w-xs mx-auto' : ''}>{u ? <video controls playsInline preload="metadata" src={u} className={`w-full rounded-[12px] bg-black ${tall ? 'aspect-[9/16]' : 'aspect-video'}`} /> : <span className={`skeleton block w-full rounded-[12px] ${tall ? 'aspect-[9/16]' : 'aspect-video'}`} />}</div>
    {e && <p role="alert" className="m-0 text-error">{e}</p>}
    <button type="button" className="btn accent w-full" onClick={() => void save('video')}><Download size={18} aria-hidden />Download the video{film.files?.video?.bytes ? ` (${Math.round(film.files.video.bytes / 1e6)} MB)` : ''}</button>
    {film.tookMinutes != null && <p className="m-0 text-sm text-muted">Made in {film.tookMinutes} minute{film.tookMinutes === 1 ? '' : 's'}.</p>}
    {!film.rank && <Redo film={film} step={step} />}
    <h2 className="text-xl m-0">{film.rank ? 'First frame' : 'Thumbnails'}</h2>
    <p className="m-0 text-muted">{film.rank ? 'This is what people see before it plays.' : 'Four different ideas. Pick the one you would stop for.'}</p>
    <ul className={`m-0 p-0 list-none grid gap-3 ${tall ? (film.files?.thumb4 ? 'grid-cols-2' : 'grid-cols-3') : 'grid-cols-1 md:grid-cols-2'}`}>{(film.rank ? [1] : film.files?.thumb4 ? [1, 2, 3, 4] : [1, 2, 3]).map((n) => <li key={n} className="grid gap-2"><Pic path={`/films/${film.id}/img/thumb${n}.jpg?r=${film.rev}`} alt={`Thumbnail ${n}: ${p?.thumbs[n - 1]?.text ?? ''}`} tall={tall} /><button type="button" className="btn quiet !min-h-10" onClick={() => void save(`thumb${n}`)}><Download size={16} aria-hidden />Save</button></li>)}</ul></div>
    <div className={`${G} gap-4`}>{words}</div>
  </section>)
}
/** Stop, continue and delete, on every video. */
function Manage({ film, busy, starting, stop, step, remove }: { film: Film; busy: boolean; starting: boolean; stop: () => Promise<void>; step: (b: Record<string, unknown>) => Promise<boolean>; remove: () => Promise<boolean> }) {
  const [ask, setAsk] = useState(false); const [wait, setWait] = useState(''); const nav = useNavigate(); const run = async (w: string, f: () => Promise<unknown>) => { setWait(w); await f(); setWait('') }
  return (<div className="flex gap-2 flex-wrap" role="group" aria-label="Manage this video">
    {(busy || film.waitingFor === 'writer') && !film.stopping && <button type="button" className="btn" disabled={!!wait} onClick={() => void run('stop', stop)}><Square size={16} aria-hidden />{wait === 'stop' ? 'Stopping...' : 'Stop'}</button>}
    {film.state === 'paused' && !starting && <button type="button" className={`btn ${film.stage === 'story' ? 'quiet' : 'accent'}`} disabled={!!wait} onClick={() => void run('go', () => step({ step: 'continue' }))}><Play size={16} aria-hidden />{wait === 'go' ? 'Starting...' : 'Continue'}</button>}
    <button type="button" className="btn quiet" onClick={() => setAsk(true)}><Trash2 size={16} aria-hidden />Delete</button>
    <Sheet open={ask} onOpenChange={setAsk} title="Delete this video?"><div className={`${G} gap-4`}><p className="m-0">{film.title ? `"${film.title}"` : 'This video'} and everything made for it (script, scenes, voice, video, thumbnails) will be removed. You cannot get it back.{film.state === 'done' ? ' Download the video first if you want to keep it.' : ''}</p>
      <button type="button" className="btn accent w-full" disabled={!!wait} onClick={() => void run('del', async () => { const ok = await remove(); setAsk(false); if (ok) nav('/') })}>{wait === 'del' ? 'Deleting...' : 'Yes, delete it'}</button><button type="button" className="btn quiet w-full" onClick={() => setAsk(false)}>Keep it</button></div></Sheet>
  </div>)
}
export function FilmPage() {
  const [params] = useSearchParams(); const id = params.get('id') ?? ''; const { film, error, step, stop, remove, busy, starting } = useFilm(id); const connected = isConfigured(useConfig())
  const mine = useMemo(() => fresh().find((f) => f.id === id), [id]), ranking = !!(film?.rank || mine?.rank); const at = useMemo(() => ranking ? (film?.state === 'done' ? 3 : 2) : (!film || !film.stage || film.stage === 'story' ? 0 : film.stage === 'board' ? 1 : film.state === 'done' ? 3 : 2), [film, ranking]); const [show, setShow] = useState(false); const [edit, setEdit] = useState(false); useEffect(() => { if (busy) setEdit(false) }, [busy])
  return (<><Header kicker={film?.input ? `${film.rank ? 'Ranking' : STYLE_NAME[film.input.style]} · ${film.input.format === 'short' ? 'Short' : 'Long'}` : ranking ? 'Ranking Short' : 'Video'} title={film?.title || mine?.title || 'Your video'} back="/" /><Page><div className={`${G} gap-5 max-w-2xl lg:max-w-none`}>
    {!connected ? <Connect /> : <>
      <ol className="m-0 p-0 list-none grid grid-cols-4 gap-1" aria-label="Steps">{(ranking ? ['Style', 'Clips', 'Making', 'Ready'] : ['Script', 'Scenes', 'Making', 'Ready']).map((l, i) => <li key={l} aria-current={i === at ? 'step' : undefined} className="grid gap-1"><span aria-hidden className="h-1.5 rounded-full" style={{ background: i <= at ? 'var(--c-accent)' : 'var(--c-line)' }} /><span className={`text-sm ${i === at ? 'font-semibold' : 'text-muted'}`}>{l}</span></li>)}</ol>
      {error && <p role="alert" className="card m-0 p-3 text-error">{error}</p>}
      {!film ? <SkeletonRows /> : busy ? <Working film={film} starting={starting} /> : film.state === 'failed' ? <ErrorState what="It stopped" why={film.message ?? 'Something went wrong.'} fix={film.rank ? 'Your clips and jokes are safe. Open it below, change what is needed, and make it again.' : film.waitingFor ? 'Your work is safe. Use the button below to try again.' : 'Start again with a clearer idea.'} /> : film.waitingFor === 'writer' ? <WriterWait film={film} step={step} busy={busy} /> : film.state === 'paused' && film.stage === 'story' ? <NeedScript film={film} step={step} busy={busy} /> : (film.state === 'waiting' || film.state === 'paused') && film.message ? <div className="grid gap-3 justify-items-start"><p className="m-0">{film.message}</p></div> : null}
      {film && <Manage film={film} busy={busy} starting={starting} stop={stop} step={step} remove={remove} />}
      {film && !busy && film.story && (film.waitingFor === 'script' || (film.state === 'failed' && film.stage === 'story')) && <ScriptStep film={film} step={step} busy={busy} />}
      {film && !busy && film.waitingFor === 'scenes' && <ScenesStep film={film} step={step} busy={busy} />}
      {film?.state === 'done' && !busy && film.madeOn !== 'device' && !!film.scenes?.length && <div className="grid gap-2 justify-items-start"><button type="button" className="btn" onClick={() => setEdit(!edit)}>{edit ? 'Back to the video' : 'Change a scene'}</button>{edit && <p className="m-0 text-muted">Tap the scenes you want to change. The script and the voice stay the same. Your finished video stays here until you make it again.</p>}</div>}
      {film?.state === 'done' && !busy && (edit ? <ScenesStep film={film} step={step} busy={busy} /> : <DoneStep film={film} step={step} />)}
      {film?.story && film.waitingFor !== 'script' && <div className="flex gap-2 flex-wrap"><button type="button" className="btn quiet" onClick={() => setShow(!show)}>{show ? 'Hide the script' : 'Show the script'}</button></div>}
      {show && film?.story && <p className="card m-0 p-3 whitespace-pre-wrap">{film.story.text}</p>}
      {film?.rank && !busy && (film.state === 'failed' || film.state === 'done' || film.state === 'paused') && <Link to={`/rank?id=${film.id}`} className={`btn no-underline justify-self-start ${film.state === 'done' ? '' : 'accent'}`}>{film.state === 'done' ? 'Change a joke, sound or clip' : 'Open it'}</Link>}
      {film?.state === 'failed' && !film.rank && !film.waitingFor && <Link to={`/new?topic=${encodeURIComponent(film.input?.idea ?? '')}`} className="btn accent no-underline justify-self-start">Try again</Link>}
    </>}
  </div></Page></>)
}
