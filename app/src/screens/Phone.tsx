import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Check, CircleAlert, CircleDashed, Loader2, MinusCircle, RefreshCw } from 'lucide-react'
import { STARTER_PRESETS, estimateTopics } from '@core'
import { Header, Page } from '../components/Shell'
import { Picker, Segmented, TextField, Toggle } from '../components/controls'
import { Chip } from '../components/Facts'
import { api, forgetJob, forgetPassphrase, isConfigured, KIND_LABEL, loadJobs, saveJob, setConfig, STATE_LABEL, useConfig, type Kind, type SavedJob, type Status } from '../lib/phone'

interface SelfTest { ok: boolean; checks: { name: string; ok: boolean | 'skipped'; status?: number; note: string; needs?: string }[] }
const tone = (s: Status['state']) => (s === 'done' ? 'ok' : s === 'failed' ? 'bad' : s === 'waiting' ? 'warn' : 'plain') as 'ok' | 'bad' | 'warn' | 'plain'
export const StateChip = ({ s }: { s: Status['state'] }) => <Chip tone={tone(s)} icon={s === 'running' || s === 'queued' ? <Loader2 size={14} className="animate-spin" aria-hidden /> : undefined}>{STATE_LABEL[s]}</Chip>

export function Connect() {
  const cfg = useConfig(); const [busy, setBusy] = useState<'' | 'auth' | 'test'>(''); const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null); const [test, setTest] = useState<SelfTest | null>(null)
  const run = async (what: 'auth' | 'test') => {
    setBusy(what); setNote(null); setTest(null)
    const r = await api<SelfTest>(what === 'auth' ? '/auth' : '/selftest')
    if (!r.ok) setNote({ ok: false, text: r.message ?? 'Failed.' }); else if (what === 'auth') setNote({ ok: true, text: 'Connected. The passphrase is right.' }); else setTest(r.body)
    setBusy('')
  }
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-3" aria-label="Connect">
      <h2 className="text-xl m-0">Connect</h2>
      <p className="m-0 text-muted">The address and passphrase stay on this phone. The passphrase is sent only in a request header, never in a link.</p>
      <TextField label="Worker address" value={cfg.url} onChange={(v) => setConfig({ url: v })} inputMode="url" placeholder="https://reelwright.your-name.workers.dev" hint="Starts with https://. The deploy run prints it." />
      <TextField label="Passphrase" secret value={cfg.passphrase} onChange={(v) => setConfig({ passphrase: v })} hint="The one you set as APP_PASSPHRASE." />
      <Toggle label="Remember the passphrase on this phone" hint="Off: it is forgotten when you close the browser tab." checked={cfg.remember} onChange={(v) => setConfig({ remember: v })} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" disabled={!isConfigured(cfg) || !!busy} onClick={() => run('auth')}>{busy === 'auth' ? 'Checking...' : 'Check connection'}</button>
        <button type="button" className="btn quiet" disabled={!isConfigured(cfg) || !!busy} onClick={() => run('test')}>{busy === 'test' ? 'Testing...' : 'Run self-test'}</button>
        {cfg.passphrase && <button type="button" className="btn quiet" onClick={forgetPassphrase}>Forget passphrase</button>}
      </div>
      {note && <p role={note.ok ? 'status' : 'alert'} className={`card m-0 p-3 ${note.ok ? '' : 'text-error'}`}>{note.text}</p>}
      {test && (
        <div className="card grid gap-2 p-3" role="status" aria-label="Self-test result">
          <p className="m-0 font-semibold">{test.ok ? 'Every call passed.' : 'Something failed. Fix the line marked Failed, then run it again.'}</p>
          <ul className="m-0 p-0 list-none grid gap-2">{test.checks.map((c) => (
            <li key={c.name} className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 items-start">
              {c.ok === true ? <Check size={18} className="mt-0.5" style={{ color: 'var(--c-success)' }} aria-label="Passed" /> : c.ok === 'skipped' ? <MinusCircle size={18} className="mt-0.5 text-muted" aria-label="Skipped" /> : <CircleAlert size={18} className="mt-0.5 text-error" aria-label="Failed" />}
              <div className="min-w-0"><div className="font-semibold break-words">{c.name}{c.status ? ` · HTTP ${c.status}` : ''}</div><div className="text-sm text-muted break-words">{c.note}</div>{c.ok === false && c.needs && <div className="text-sm break-words">Needs: {c.needs}</div>}</div>
            </li>))}</ul>
        </div>)}
    </section>
  )
}

function Start({ jobs, onStarted, preset }: { jobs: SavedJob[]; onStarted: (j: SavedJob) => void; preset?: { kind: Kind; from?: string } }) {
  const cfg = useConfig(); const [kind, setKind] = useState<Kind>(preset?.kind ?? 'research'); const [channel, setChannel] = useState(''); const [niche, setNiche] = useState(STARTER_PRESETS[0].id); const [covered, setCovered] = useState('')
  const [topic, setTopic] = useState(''); const [from, setFrom] = useState(preset?.from ?? ''); const [format, setFormat] = useState<'short' | 'long'>('long'); const [captions, setCaptions] = useState<'plain' | 'editorial'>('plain')
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  const need: Kind | null = kind === 'script' ? 'research' : kind === 'plan' ? 'script' : kind === 'render' ? 'plan' : null; const choices = jobs.filter((j) => j.kind === need)
  useEffect(() => { if (preset) { setKind(preset.kind); setFrom(preset.from ?? '') } }, [preset?.kind, preset?.from]) // eslint-disable-line react-hooks/exhaustive-deps
  const est = estimateTopics(5, 12)
  const valid = kind === 'topics' ? !!channel.trim() : kind === 'research' ? topic.trim().length >= 3 : !!from
  const start = async () => {
    setBusy(true); setErr('')
    const input: Record<string, unknown> = kind === 'topics' ? { channel: channel.trim(), niche, covered: covered.split(';').map((x) => x.trim()).filter(Boolean), cap: 12 } : kind === 'research' ? { topic: topic.trim() } : kind === 'script' ? { from, format } : kind === 'plan' ? { from } : { from: choices.find((c) => c.id === from)?.from ?? from, job: from, captions }
    const r = await api<{ id: string }>('/jobs', { method: 'POST', body: { kind, input } }); setBusy(false)
    if (!r.ok) { setErr(r.message ?? 'Could not start.'); return }
    const label = kind === 'topics' ? `Topics for ${channel.trim()}` : kind === 'research' ? topic.trim() : `${KIND_LABEL[kind]} of ${choices.find((c) => c.id === from)?.label ?? from}`
    onStarted({ id: r.body.id, kind, label: label.slice(0, 80), at: new Date().toISOString(), from: from || undefined })
  }
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-3" aria-label="Start a job">
      <h2 className="text-xl m-0">2. Start a job</h2>
      <Picker label="What to do" value={kind} onChange={setKind} options={[{ value: 'topics', label: 'Find topics', sub: 'about 12 searches and 1 model call' }, { value: 'research', label: 'Research a topic', sub: 'facts table with sources, then you approve it' }, { value: 'script', label: 'Write a script', sub: 'needs approved facts' }, { value: 'plan', label: 'Plan the shots', sub: 'needs an approved script; then you review every shot' }, { value: 'render', label: 'Make the video', sub: 'needs shots you reviewed and locked' }]} />
      {kind === 'topics' && <>
        <TextField label="Channel" value={channel} onChange={setChannel} placeholder="Your channel name" />
        <Picker label="Niche" value={niche} onChange={setNiche} options={STARTER_PRESETS.map((p) => ({ value: p.id, label: p.name }))} />
        <TextField label="Already covered" optional value={covered} onChange={setCovered} hint="Separate topics with a semicolon." />
        <p className="m-0 text-sm text-muted">Costs {est.searches} of the 1,000 free searches a month. It ranks how well a topic can be sourced, not how many people will watch it.</p></>}
      {kind === 'research' && <><TextField label="Topic" value={topic} onChange={setTopic} placeholder="What is the video about?" /><p className="m-0 text-sm text-muted">Runs searches and reads pages, which uses free search and model allowances. Nothing is written or voiced until you approve the facts.</p></>}
      {need && (choices.length === 0
        ? <p className="card m-0 p-3">No {need} job on this phone yet. {need === 'research' ? 'Start a research job first.' : need === 'script' ? 'Write and approve a script first.' : 'Plan the shots first, then review and lock them.'}</p>
        : <Picker label={need === 'research' ? 'Which research' : need === 'script' ? 'Which script' : 'Which shot plan'} value={from} onChange={setFrom} options={choices.map((c) => ({ value: c.id, label: c.label, sub: c.id }))} />)}
      {kind === 'script' && <Segmented label="Format" value={format} onChange={setFormat} options={[{ value: 'long', label: 'Long form' }, { value: 'short', label: 'Short' }]} />}
      {kind === 'render' && <Segmented label="Caption style" value={captions} onChange={setCaptions} options={[{ value: 'plain', label: 'Plain' }, { value: 'editorial', label: 'Editorial' }]} />}
      {err && <p role="alert" className="card m-0 p-3 text-error">{err}</p>}
      <button type="button" className="btn accent justify-self-start" disabled={!isConfigured(cfg) || !valid || busy} onClick={start}>{busy ? 'Starting...' : 'Start'}</button>
      {!isConfigured(cfg) && <p className="m-0 text-sm text-muted">Connect first (step 1).</p>}
    </section>
  )
}

function Jobs({ jobs, setJobs }: { jobs: SavedJob[]; setJobs: (j: SavedJob[]) => void }) {
  const cfg = useConfig(); const [st, setSt] = useState<Record<string, Status | 'error'>>({}); const [busy, setBusy] = useState(false)
  const refresh = useCallback(async () => {
    if (!isConfigured(cfg)) return; setBusy(true)
    const out: Record<string, Status | 'error'> = {}
    await Promise.all(jobs.slice(0, 8).map(async (j) => { const r = await api<Status>(`/jobs/${j.id}`); out[j.id] = r.ok ? r.body : 'error' }))
    setSt((p) => ({ ...p, ...out })); setBusy(false)
  }, [cfg, jobs])
  useEffect(() => { void refresh() }, [refresh])
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-3" aria-label="Your jobs">
      <div className="flex items-center justify-between gap-3"><h2 className="text-xl m-0">3. Your jobs</h2>
        <button type="button" className="btn quiet !min-h-10" onClick={() => void refresh()} disabled={busy || !isConfigured(cfg)}><RefreshCw size={16} aria-hidden className={busy ? 'animate-spin' : ''} />Refresh</button></div>
      {jobs.length === 0 && <p className="card m-0 p-3 flex gap-2 items-center"><CircleDashed size={18} aria-hidden />Nothing started from this phone yet.</p>}
      <ul className="m-0 p-0 list-none grid gap-3" aria-label="Jobs">{jobs.map((j) => { const s = st[j.id]
        return (
          <li key={j.id} className="card p-3 grid grid-cols-[minmax(0,1fr)] gap-2">
            <div className="flex items-center justify-between gap-2"><span className="label-caps">{KIND_LABEL[j.kind]}</span>{s && s !== 'error' ? <StateChip s={s.state} /> : <Chip tone="plain">{s === 'error' ? 'Status unavailable' : '...'}</Chip>}</div>
            <p className="m-0 font-semibold break-words">{j.label}</p>
            {s && s !== 'error' && (s.step || s.message) && <p className="m-0 text-sm text-muted break-words">{s.step ?? s.message}</p>}
            <div className="flex gap-2 flex-wrap"><Link to={`/phone/job?id=${j.id}`} className="btn !min-h-10 no-underline">Open</Link><button type="button" className="btn quiet !min-h-10" onClick={() => setJobs(forgetJob(j.id))}>Remove from this list</button></div>
          </li>) })}</ul>
      <p className="m-0 text-sm text-muted">This list is kept on this phone only. The job files themselves are in your private repository.</p>
    </section>
  )
}

export default function Phone() {
  const [params] = useSearchParams(); const [jobs, setJobs] = useState<SavedJob[]>(loadJobs)
  const preset = params.get('kind') ? { kind: params.get('kind') as Kind, from: params.get('from') ?? undefined } : undefined
  return (
    <><Header kicker="Phone run" title="Run from your phone" /><Page>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 max-w-2xl">
        <p className="card m-0 p-3" role="note">Jobs run in GitHub, not on this phone or your computer. You approve the facts and the script here; the video is made only from a script you approved.</p>
        <Connect />
        <Start jobs={jobs} preset={preset} onStarted={(j) => setJobs(saveJob(j))} />
        <Jobs jobs={jobs} setJobs={setJobs} />
      </div>
    </Page></>
  )
}
