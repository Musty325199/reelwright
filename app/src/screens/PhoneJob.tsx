import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Copy, Download } from 'lucide-react'
import { Header, Page } from '../components/Shell'
import { Checkbox } from '../components/controls'
import { Chip, Disclosure } from '../components/Facts'
import { StateChip } from './Phone'
import { api, apiImage, KIND_LABEL, type PackageT, type Status } from '../lib/phone'

interface FactRow { id: string; claim: string; status: string; reportedBy: string; url: string; quote: string; dispute?: string }
interface ResearchResult { topic: string; counts: Record<string, number>; facts: number; factList?: FactRow[] }
interface Sentence { text: string; kind: 'claim' | 'framing'; factIds: string[]; beat?: string }
interface ScriptResult { sentences: Sentence[]; scriptHash: string; format: string; check: { ok: boolean; errors: { rule: string; message: string }[]; warnings: { rule: string; message: string }[]; reviewFlags: { name: string; sentences: number[] }[] }; packaging?: { titles: { text: string; ok: boolean }[]; hooks: { text: string; ok: boolean }[] } }
interface TopicsResult { candidates: { id: string; title: string; story: string; strength: { verdict: string; primary: number; origins: number } }[] }
const STATUS_WORDS: Record<string, string> = { confirmed: 'Confirmed by 2 or more independent sources', primary_document: 'Official document', single_source: 'One source (reported by)', disputed: 'Sources disagree', unverified: 'Not verified (left out)', low_quality: 'Low-quality source only', metadata: 'Only says when a document was filed' }
const ORDER = ['confirmed', 'primary_document', 'single_source', 'disputed', 'unverified', 'low_quality', 'metadata']

function Facts({ r, id, onChanged }: { r: ResearchResult; id: string; onChanged: () => void }) {
  const [read, setRead] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  const groups = ORDER.map((k) => [k, (r.factList ?? []).filter((f) => f.status === k)] as const).filter(([, l]) => l.length)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <p className="m-0"><strong>{r.facts} facts</strong> on "{r.topic}": {ORDER.filter((k) => r.counts[k]).map((k) => `${r.counts[k]} ${STATUS_WORDS[k].toLowerCase()}`).join(', ')}.</p>
      {groups.map(([k, list]) => (
        <Disclosure key={k} label={STATUS_WORDS[k]} count={list.length} defaultOpen={k === 'disputed'} tone={k === 'disputed' ? 'warn' : undefined}>
          <ul className="m-0 p-0 list-none grid gap-3">{list.map((f) => (
            <li key={f.id} className="card p-3 grid grid-cols-[minmax(0,1fr)] gap-1.5"><span className="mono text-sm font-bold">{f.id}</span><span className="break-words">{f.claim}</span>
              <span className="text-sm text-muted break-words">Reported by {f.reportedBy}. “{f.quote}”</span>{f.dispute && <span className="text-sm" style={{ color: 'var(--c-warning)' }}>{f.dispute}</span>}
              <a className="text-sm break-all" href={f.url} target="_blank" rel="noreferrer">{f.url}</a></li>))}</ul>
        </Disclosure>))}
      <Checkbox label="I have read the facts table" hint="Approving does not write anything yet. It only lets a script be written from these facts." checked={read} onChange={setRead} />
      {err && <p role="alert" className="card m-0 p-3 text-error">{err}</p>}
      <button type="button" className="btn accent justify-self-start" disabled={!read || busy} onClick={async () => { setBusy(true); setErr(''); const a = await api(`/jobs/${id}/approve`, { method: 'POST', body: { what: 'facts' } }); setBusy(false); if (a.ok) onChanged(); else setErr(a.message ?? 'Failed.') }}>{busy ? 'Sending...' : 'Approve these facts'}</button>
    </div>
  )
}

function Script({ r, id, onChanged }: { r: ScriptResult; id: string; onChanged: () => void }) {
  const [reviewed, setReviewed] = useState<string[]>([]); const [read, setRead] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  const flags = r.check.reviewFlags; const allReviewed = flags.every((f) => reviewed.includes(f.name)); const can = r.check.ok && allReviewed && read
  const title = r.packaging?.titles.find((t) => t.ok)?.text; const hook = r.packaging?.hooks.find((t) => t.ok)?.text
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {title && <p className="m-0"><span className="label-caps">Title</span><br /><strong className="break-words">{title}</strong></p>}
      {hook && <p className="m-0"><span className="label-caps">Hook</span><br />{hook}</p>}
      <p className="m-0 text-sm text-muted">{r.sentences.length} sentences · {r.format === 'short' ? 'Short' : 'Long form'} · fingerprint {r.scriptHash.slice(0, 12)}</p>
      {r.check.errors.length > 0 && <div role="alert" className="card p-3 grid gap-1"><strong className="text-error">{r.check.errors.length} problem{r.check.errors.length === 1 ? '' : 's'} block approval</strong>{r.check.errors.map((e, i) => <span key={i} className="break-words">{e.message}</span>)}</div>}
      {r.check.warnings.length > 0 && <Disclosure label="Warnings" count={r.check.warnings.length}><ul className="m-0 pl-5 grid gap-1">{r.check.warnings.map((w, i) => <li key={i} className="break-words">{w.message}</li>)}</ul></Disclosure>}
      <ol className="m-0 p-0 list-none grid gap-2" aria-label="The whole script">{r.sentences.map((s, i) => (
        <li key={i} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-2"><span className="mono text-sm text-muted pt-0.5">{i + 1}</span><span className="break-words">{s.text}{s.kind === 'claim' && <span className="text-sm text-muted"> [{s.factIds.join(', ')}]</span>}</span></li>))}</ol>
      {flags.length > 0 && <div className="grid gap-2"><p className="m-0 font-semibold">People named in the script</p>{flags.map((f) => (
        <Checkbox key={f.name} label={`I reviewed how ${f.name} is described`} hint={`Sentence${f.sentences.length === 1 ? '' : 's'} ${f.sentences.map((n) => n + 1).join(', ')}`} checked={reviewed.includes(f.name)} onChange={(v) => setReviewed(v ? [...reviewed, f.name] : reviewed.filter((x) => x !== f.name))} />))}</div>}
      <Checkbox label="I have read the whole script" hint="Approving it lets a voice and a video be made from exactly this text. If it changes later, the approval is void." checked={read} onChange={setRead} />
      {err && <p role="alert" className="card m-0 p-3 text-error">{err}</p>}
      <button type="button" className="btn accent justify-self-start" disabled={!can || busy} onClick={async () => { setBusy(true); setErr(''); const a = await api(`/jobs/${id}/approve`, { method: 'POST', body: { what: 'script', scriptHash: r.scriptHash, reviewed } }); setBusy(false); if (a.ok) onChanged(); else setErr(a.message ?? 'Failed.') }}>{busy ? 'Sending...' : 'Approve this script'}</button>
    </div>
  )
}

function Download_({ id, st }: { id: string; st: Status }) {
  const [link, setLink] = useState<{ url: string; name: string; expiresInSeconds: number | null } | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const get = async () => { setBusy(true); setErr(''); const r = await api<{ url: string; name: string; expiresInSeconds: number | null }>(`/jobs/${id}/download`); setBusy(false); if (r.ok) setLink(r.body); else setErr(r.message ?? 'No link.') }
  const mb = st.release?.bytes ? ` (${(st.release.bytes / 1e6).toFixed(0)} MB)` : ''
  return (
    <div className="grid gap-3">
      <p className="m-0">Your video is ready{mb}. The link comes from GitHub and works for about an hour; get a new one any time.</p>
      {!link && <button type="button" className="btn accent justify-self-start" disabled={busy} onClick={get}>{busy ? 'Getting the link...' : 'Get the download link'}</button>}
      {link && <a className="btn accent justify-self-start no-underline" href={link.url} download={link.name}><Download size={18} aria-hidden />Download {link.name}</a>}
      {link?.expiresInSeconds != null && <p className="m-0 text-sm text-muted">Valid for about {Math.max(1, Math.round(link.expiresInSeconds / 60))} minutes.</p>}
      {err && <p role="alert" className="card m-0 p-3 text-error">{err}</p>}
    </div>
  )
}

function CopyBtn({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false)
  return <button type="button" className="btn quiet !min-h-10" aria-label={`Copy ${label}`} onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1800) } catch { setDone(false) } }}><Copy size={16} aria-hidden />{done ? 'Copied' : 'Copy'}</button>
}
function Block({ label, text, children }: { label: string; text?: string; children?: React.ReactNode }) {
  return <div className="grid gap-1.5"><div className="flex items-center justify-between gap-2"><span className="label-caps">{label}</span>{text && <CopyBtn text={text} label={label.toLowerCase()} />}</div>{children ?? <pre className="m-0 whitespace-pre-wrap break-words font-[inherit] text-[length:inherit]">{text}</pre>}</div>
}
/** Titles, description, tags, hashtags, pinned comment, chapters and the thumbnail, built from the final timeline. Read from the job folder; nothing here is made up on the phone. */
function Publish({ id }: { id: string }) {
  const [pkg, setPkg] = useState<PackageT | null | 'none'>(null); const [thumb, setThumb] = useState<string | null>(null)
  useEffect(() => { let live = true; void api<PackageT>(`/jobs/${id}/package`).then(async (r) => { if (!live) return; if (!r.ok) { setPkg('none'); return } setPkg(r.body); if (r.body.thumbnailFile) { const u = await apiImage(`/jobs/${id}/thumbnail`); if (live) setThumb(u) } }); return () => { live = false } }, [id])
  if (pkg === null) return <p className="m-0 text-muted">Loading the publish package...</p>
  if (pkg === 'none') return <p className="card m-0 p-3">No publish package was made for this video.</p>
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-4" aria-label="Publish package">
      <h2 className="text-xl m-0">Publish package</h2>
      <p className="m-0 text-sm text-muted">Made from the finished video's real timeline. It is for you to paste into YouTube Studio; nothing is uploaded for you. Nothing here predicts views.</p>
      {thumb ? <div className="grid gap-1.5"><span className="label-caps">Thumbnail (1280 x 720)</span><img src={thumb} alt={`Thumbnail with the words ${pkg.thumbnail?.text ?? ''}`} className="rounded-md w-full" style={{ aspectRatio: '16 / 9' }} /><a className="btn quiet !min-h-10 justify-self-start no-underline" href={thumb} download="thumbnail.jpg"><Download size={16} aria-hidden />Save the thumbnail</a><p className="m-0 text-sm text-muted">Frame at {pkg.thumbnail?.seconds}s: {pkg.thumbnail?.reason}. Words: {pkg.thumbnail?.textBasis}.</p></div> : <p className="card m-0 p-3 text-sm">No thumbnail was made.</p>}
      <Block label="Title options">{<ul className="m-0 p-0 list-none grid gap-2">{pkg.titles.map((t, i) => <li key={i} className="card p-3 grid gap-1.5"><span className="break-words font-semibold">{t.text}</span><span className="text-sm text-muted">{t.basis === 'checked title' ? 'Checked: rests on confirmed facts or a court outcome only' : 'Built from the topic name only'} · {t.text.length} characters</span><CopyBtn text={t.text} label={`title ${i + 1}`} /></li>)}</ul>}</Block>
      <Block label="Description" text={pkg.description} />
      <Block label="Tags (comma separated)" text={pkg.tagsLine} />
      <Block label="Hashtags" text={pkg.hashtags.join(' ')} />
      <Block label="Pinned comment" text={pkg.pinnedComment} />
      {pkg.chapters.length > 0 && <Block label="Chapters" text={pkg.chapters.map((c) => `${c.time} ${c.title}`).join('\n')} />}
      {pkg.notes.length > 0 && <Disclosure label="Notes" count={pkg.notes.length} defaultOpen><ul className="m-0 pl-5 grid gap-1">{pkg.notes.map((n, i) => <li key={i} className="break-words">{n}</li>)}</ul></Disclosure>}
    </section>
  )
}

export default function PhoneJob() {
  const [params] = useSearchParams(); const id = params.get('id') ?? ''; const [st, setSt] = useState<Status | null>(null); const [res, setRes] = useState<unknown>(null); const [err, setErr] = useState('')
  const load = useCallback(async () => {
    const s = await api<Status>(`/jobs/${id}`); if (!s.ok) { setErr(s.message ?? 'Could not read the job.'); return }
    setErr(''); setSt(s.body)
    if (s.body.state === 'waiting' || s.body.state === 'done') { const r = await api(`/jobs/${id}/result`); if (r.ok) setRes(r.body) }
  }, [id])
  useEffect(() => { void load() }, [load])
  useEffect(() => { if (!st || (st.state !== 'queued' && st.state !== 'running')) return; const t = setInterval(() => void load(), 6000); return () => clearInterval(t) }, [st, load])
  const kind = st?.kind
  return (
    <><Header kicker="Phone run" title={kind ? KIND_LABEL[kind] : 'Job'} back="/phone" /><Page>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 max-w-2xl">
        <p className="mono text-sm m-0 break-all text-muted">{id}</p>
        {err && <p role="alert" className="card m-0 p-3 text-error">{err}</p>}
        {st && <div className="flex items-center gap-2 flex-wrap"><StateChip s={st.state} />{st.step && <span className="text-muted">{st.step}</span>}</div>}
        {st?.message && <p className="m-0 break-words" role="status">{st.message}</p>}
        {st?.state === 'failed' && <p className="m-0 text-sm text-muted">Nothing was approved or published. You can start it again from the Phone run page.</p>}
        {st && (st.state === 'queued' || st.state === 'running') && <p className="m-0 text-sm text-muted">This page checks again every few seconds. You can close it; the job keeps going in GitHub.</p>}
        {kind === 'topics' && st?.state === 'done' && !!res && <ul className="m-0 p-0 list-none grid gap-3" aria-label="Topic candidates">{(res as TopicsResult).candidates?.map((c) => (
          <li key={c.id ?? c.title} className="card p-3 grid gap-1"><div className="flex justify-between gap-2"><strong className="break-words">{c.title}</strong><Chip tone={c.strength?.verdict === 'strong' ? 'ok' : c.strength?.verdict === 'thin' ? 'warn' : 'plain'}>{c.strength?.verdict} sourcing</Chip></div><span className="break-words">{c.story}</span>
            <Link className="btn quiet !min-h-10 justify-self-start no-underline" to={`/phone?kind=research`}>Research this</Link></li>))}</ul>}
        {kind === 'research' && st?.state === 'waiting' && !!res && <Facts r={res as ResearchResult} id={id} onChanged={load} />}
        {kind === 'research' && st?.state === 'done' && <Link className="btn accent justify-self-start no-underline" to={`/phone?kind=script&from=${id}`}>Write a script from these facts</Link>}
        {kind === 'script' && st?.state === 'waiting' && !!res && <Script r={res as ScriptResult} id={id} onChanged={load} />}
        {kind === 'script' && st?.state === 'done' && <Link className="btn accent justify-self-start no-underline" to={`/phone?kind=plan&from=${id}`}>Plan the shots for this script</Link>}
        {kind === 'plan' && st?.state === 'done' && <Link className="btn accent justify-self-start no-underline" to={`/phone/shots?id=${id}`}>Review the shots</Link>}
        {kind === 'render' && st?.state === 'done' && <><Download_ id={id} st={st} /><Publish id={id} /></>}
      </div>
    </Page></>
  )
}
