import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Check, ExternalLink, ImageOff, Lock, LockOpen, Palette, RefreshCw, Upload } from 'lucide-react'
import { Header, Page } from '../components/Shell'
import { Segmented, Sheet } from '../components/controls'
import { Chip } from '../components/Facts'
import { api, apiImage, JOBS_REPO, saveJob, type ShotCandidate, type ShotChoiceT, type ShotEntryT, type ShotsT, type Status, type UploadsT } from '../lib/phone'

/** One shot's state as the person sees it, before it is saved: the server's entry plus what they changed on this screen. */
type Edit = { choice: ShotChoiceT; locked: boolean }
const sameChoice = (a: ShotChoiceT, b: ShotChoiceT) => a.type === b.type && (a as { id?: string }).id === (b as { id?: string }).id && (a as { file?: string }).file === (b as { file?: string }).file
const serverEdit = (e: ShotEntryT): Edit => ({ choice: e.choice.type === 'upload' ? { type: 'upload', file: e.uploadFile } : e.choice, locked: e.locked })

function Thumb({ job, c, size = 72 }: { job: string; c?: ShotCandidate; size?: number }) {
  const [src, setSrc] = useState<string | null>(null); const [gone, setGone] = useState(false)
  useEffect(() => { let live = true; setSrc(null); setGone(false); if (c?.thumbFile) void apiImage(`/jobs/${job}/thumb/${c.thumbFile.replace(/^thumbs\//, '')}`).then((u) => { if (!live) return; if (u) setSrc(u); else setGone(true) }); else setGone(true); return () => { live = false } }, [job, c?.thumbFile])
  const box = { width: size, height: Math.round(size * 0.75) }
  return src ? <img src={src} alt={c?.title ?? 'Preview'} className="rounded-md object-cover shrink-0 bg-sunken" style={box} /> : <div className="rounded-md shrink-0 grid place-items-center bg-sunken text-muted" style={box} aria-label={gone ? 'No preview' : 'Loading preview'}>{gone ? <ImageOff size={18} aria-hidden /> : null}</div>
}
function UploadThumb({ name, size = 72 }: { name: string; size?: number }) {
  return <div className="rounded-md shrink-0 grid place-items-center bg-sunken text-muted" style={{ width: size, height: Math.round(size * 0.75) }} aria-hidden><Upload size={18} /><span className="sr-only">{name}</span></div>
}

function describe(e: ShotEntryT, ed: Edit): { what: string; who?: string; needs?: boolean } {
  if (ed.choice.type === 'candidate') { const c = e.candidates.find((x) => x.id === (ed.choice as { id: string }).id); return { what: c ? `${c.kind === 'video' ? 'Stock video' : 'Stock photo'}${c.creator ? ` by ${c.creator}` : ''}` : 'Stock picture', who: c?.license } }
  if (ed.choice.type === 'card') return { what: 'Drawn card', who: 'made by the studio, no licence needed' }
  return ed.choice.file ? { what: `Your upload: ${ed.choice.file}` } : { what: 'Waiting for your own photo', needs: true }
}

export default function PhoneShots() {
  const [params] = useSearchParams(); const id = params.get('id') ?? ''; const nav = useNavigate()
  const [plan, setPlan] = useState<ShotsT | null>(null); const [edits, setEdits] = useState<Record<number, Edit>>({}); const [lockAll, setLockAll] = useState(false)
  const [uploads, setUploads] = useState<UploadsT['files']>([]); const [err, setErr] = useState(''); const [note, setNote] = useState(''); const [saving, setSaving] = useState(false)
  const [open, setOpen] = useState<number | null>(null); const [page, setPage] = useState(0); const [captions, setCaptions] = useState<'plain' | 'editorial'>('plain'); const [making, setMaking] = useState(false)

  const load = useCallback(async () => {
    const r = await api<ShotsT>(`/jobs/${id}/shots`); if (!r.ok) { setErr(r.status === 404 ? 'The shots have not been planned yet. Open the job and wait until it says Done.' : (r.message ?? 'Could not read the shots.')); return null }
    setErr(''); setPlan(r.body); return r.body
  }, [id])
  const loadUploads = useCallback(async () => { const u = await api<UploadsT>(`/jobs/${id}/uploads`); if (u.ok) setUploads(u.body.files ?? []) }, [id])
  useEffect(() => { void load(); void loadUploads() }, [load, loadUploads])

  const view = useMemo(() => (plan?.entries ?? []).map((e) => ({ e, ed: edits[e.sentence] ?? serverEdit(e) })), [plan, edits])
  const changed = useMemo(() => view.filter(({ e, ed }) => { const s = serverEdit(e); return !sameChoice(s.choice, ed.choice) || s.locked !== ed.locked }), [view])
  const lockedNow = view.filter(({ ed }) => ed.locked).length; const total = view.length
  const needUpload = view.filter(({ ed }) => ed.choice.type === 'upload' && !(ed.choice as { file?: string }).file)
  const allSaved = !!plan && changed.length === 0 && !lockAll && plan.entries.every((e) => e.locked) && !plan.entries.some((e) => e.choice.type === 'upload' && !e.uploadFile)

  const set = (n: number, patch: Partial<Edit>) => setEdits((p) => { const e = plan?.entries[n]; if (!e) return p; const cur = p[n] ?? serverEdit(e); const next = { ...cur, ...patch }; if (patch.choice && !sameChoice(patch.choice, cur.choice) && patch.locked === undefined) next.locked = false; return { ...p, [n]: next } })
  const doLockAll = () => { if (needUpload.length) { setNote(`Cannot lock every shot yet: sentence ${needUpload.map(({ e }) => e.sentence + 1).join(', ')} still waits for your photo. Pick an upload or a drawn card for ${needUpload.length === 1 ? 'it' : 'each'}.`); return } setNote(''); setLockAll(true); setEdits((p) => Object.fromEntries((plan?.entries ?? []).map((e) => [e.sentence, { ...(p[e.sentence] ?? serverEdit(e)), locked: true }]))) }

  const save = async () => {
    if (!plan) return; setSaving(true); setErr(''); setNote('')
    const decisions = changed.map(({ e, ed }) => ({ sentence: e.sentence, choice: ed.choice, locked: ed.locked }))
    const r = await api(`/jobs/${id}/shots`, { method: 'POST', body: { decisions, ...(lockAll ? { lockAll: true } : {}) } })
    if (!r.ok) { setSaving(false); setErr(r.message ?? 'Could not save.'); return }
    setNote('Saving to GitHub. This takes about half a minute.')
    const started = Date.now(); const before = plan.rev
    for (;;) {
      await new Promise((res) => setTimeout(res, (globalThis as { __rwPoll?: number }).__rwPoll ?? 5000)); const p = await load()
      if (p && p.rev > before) { setEdits({}); setLockAll(false); setSaving(false); const s = await api<Status>(`/jobs/${id}`); setNote(s.ok && s.body.message ? s.body.message : 'Saved.'); return }
      if (Date.now() - started > 150_000) { setSaving(false); const s = await api<Status>(`/jobs/${id}`); setErr(s.ok && s.body.message?.startsWith('Not saved') ? s.body.message : 'Saving is taking longer than expected. Check the run in GitHub Actions, then reload this page.'); return }
      const s = await api<Status>(`/jobs/${id}`); if (s.ok && s.body.message?.startsWith('Not saved') && new Date(s.body.updatedAt ?? 0).getTime() > started - 5000) { setSaving(false); setErr(s.body.message); return }
    }
  }

  const make = async () => {
    if (!plan?.scriptJob) { setErr('This plan does not say which script it belongs to.'); return }
    setMaking(true); setErr('')
    const r = await api<{ id: string }>('/jobs', { method: 'POST', body: { kind: 'render', input: { from: plan.scriptJob, job: id, captions } } }); setMaking(false)
    if (!r.ok) { setErr(r.message ?? 'Could not start the video.'); return }
    saveJob({ id, kind: 'render', label: 'Video from reviewed shots', at: new Date().toISOString(), from: plan.scriptJob }); nav(`/phone/job?id=${id}`)
  }

  const cur = open === null ? null : view.find((v) => v.e.sentence === open) ?? null
  const options = cur ? cur.e.candidates.filter((c) => !(cur.ed.choice.type === 'candidate' && cur.ed.choice.id === c.id)) : []
  const shown = options.slice(page * 3, page * 3 + 3)

  return (
    <><Header kicker="Phone run" title="Shots" back={`/phone/job?id=${id}`} /><Page>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 max-w-2xl">
        <p className="mono text-sm m-0 break-all text-muted">{id}</p>
        {err && <p role="alert" className="card m-0 p-3 text-error">{err}</p>}
        {!plan && !err && <p className="m-0 text-muted">Loading the shots...</p>}
        {plan && <>
          <div className="card p-3 grid gap-2" role="status" aria-label="Shot summary">
            <p className="m-0"><strong>{total} shots</strong> · {lockedNow} locked · {total - lockedNow} open{needUpload.length ? ` · ${needUpload.length} waiting for your photo` : ''}</p>
            <p className="m-0 text-sm text-muted">The video is made only when every shot is locked. A real video never uses a picture you have not seen. Your own photos are always allowed; the studio never fetches photos of real people by itself.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn" onClick={doLockAll} disabled={saving || lockedNow === total}><Lock size={18} aria-hidden />Lock all</button>
              <button type="button" className="btn accent" onClick={save} disabled={saving || (changed.length === 0 && !lockAll)}>{saving ? 'Saving...' : changed.length || lockAll ? `Save ${changed.length || ''} change${changed.length === 1 ? '' : 's'}${lockAll ? ' and lock all' : ''}`.replace('Save  change', 'Save') : 'Nothing to save'}</button>
            </div>
            {note && <p role="status" className="m-0 text-sm">{note}</p>}
          </div>

          <ol className="m-0 p-0 list-none grid gap-3" aria-label="Shots">{view.map(({ e, ed }) => {
            const d = describe(e, ed); const c = ed.choice.type === 'candidate' ? e.candidates.find((x) => x.id === (ed.choice as { id: string }).id) : undefined; const pending = changed.some((x) => x.e.sentence === e.sentence)
            return (
              <li key={e.sentence} className="card p-3 grid grid-cols-[minmax(0,1fr)] gap-2" aria-label={`Shot ${e.sentence + 1}`}>
                <div className="flex items-center justify-between gap-2"><span className="label-caps">Shot {e.sentence + 1}</span><span className="flex gap-1.5 flex-wrap justify-end">{pending && <Chip tone="plain">Not saved</Chip>}{ed.locked ? <Chip tone="ok" icon={<Lock size={14} aria-hidden />}>Locked</Chip> : d.needs ? <Chip tone="bad">Needs your photo</Chip> : <Chip tone="warn" icon={<LockOpen size={14} aria-hidden />}>Open</Chip>}</span></div>
                <p className="m-0 break-words">{e.text}</p>
                <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 items-center">
                  {ed.choice.type === 'candidate' ? <Thumb job={id} c={c} /> : ed.choice.type === 'upload' ? <UploadThumb name={(ed.choice as { file?: string }).file ?? 'none'} /> : <div className="rounded-md shrink-0 grid place-items-center bg-sunken text-muted" style={{ width: 72, height: 54 }} aria-hidden><Palette size={18} /></div>}
                  <div className="min-w-0"><div className="font-semibold break-words">{d.what}</div>{d.who && <div className="text-sm text-muted break-words">{d.who}</div>}</div>
                </div>
                <div className="flex gap-2 flex-wrap">
                  <button type="button" className="btn !min-h-10" onClick={() => { setOpen(e.sentence); setPage(0) }}>Change</button>
                  <button type="button" className="btn quiet !min-h-10" disabled={d.needs} onClick={() => set(e.sentence, { locked: !ed.locked })}>{ed.locked ? <><LockOpen size={16} aria-hidden />Unlock</> : <><Lock size={16} aria-hidden />Lock</>}</button>
                </div>
              </li>) })}</ol>

          {allSaved && (
            <div className="card p-3 grid gap-3" aria-label="Make the video">
              <p className="m-0 flex gap-2 items-center"><Check size={18} aria-hidden style={{ color: 'var(--c-success)' }} /><strong>Every shot is locked and saved.</strong></p>
              <Segmented label="Caption style" value={captions} onChange={setCaptions} options={[{ value: 'plain', label: 'Plain' }, { value: 'editorial', label: 'Editorial' }]} />
              <button type="button" className="btn accent justify-self-start" onClick={make} disabled={making}>{making ? 'Starting...' : 'Make the video'}</button>
              <p className="m-0 text-sm text-muted">It takes a while to voice and render. You can close this page; the job keeps going in GitHub.</p>
            </div>)}
        </>}
      </div>

      <Sheet open={cur !== null} onOpenChange={(o) => { if (!o) setOpen(null) }} title={cur ? `Shot ${cur.e.sentence + 1}` : 'Shot'} description={cur?.e.text}>
        {cur && (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
            <section className="grid gap-2" aria-label="Stock pictures">
              <h3 className="m-0 text-base">Other pictures</h3>
              {options.length === 0 ? <p className="m-0 text-muted">No other picture passed the relevance check for this sentence.</p> : (
                <ul className="m-0 p-0 list-none grid gap-2">{shown.map((c) => (
                  <li key={c.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-3 items-center"><Thumb job={id} c={c} /><div className="min-w-0"><div className="font-semibold break-words">{c.kind === 'video' ? 'Stock video' : 'Stock photo'}{c.creator ? ` by ${c.creator}` : ''}</div><div className="text-sm text-muted break-words">{c.title ?? c.id}</div></div>
                    <button type="button" className="btn !min-h-10" onClick={() => { set(cur.e.sentence, { choice: { type: 'candidate', id: c.id } }); setOpen(null) }}>Use</button></li>))}</ul>)}
              {options.length > 3 && <button type="button" className="btn quiet !min-h-10 justify-self-start" onClick={() => setPage((p) => ((p + 1) * 3 >= options.length ? 0 : p + 1))}><RefreshCw size={16} aria-hidden />Show the next 3</button>}
            </section>
            <section className="grid gap-2" aria-label="Drawn card">
              <h3 className="m-0 text-base">A drawn card</h3>
              <p className="m-0 text-sm text-muted">The studio draws a plain card for this sentence in the video's own look. No licence is involved.</p>
              <button type="button" className="btn justify-self-start" onClick={() => { set(cur.e.sentence, { choice: { type: 'card' } }); setOpen(null) }}><Palette size={18} aria-hidden />Use a drawn card</button>
            </section>
            <section className="grid gap-2" aria-label="My upload">
              <h3 className="m-0 text-base">My own photo</h3>
              <p className="m-0 text-sm text-muted">Add the photo to your private repository, in the folder <span className="mono break-all">uploads/{id}</span> (JPG, PNG or WebP; a photo added in the browser can be at most 25 MiB). Then come back here and press Refresh.</p>
              <div className="flex gap-2 flex-wrap">
                <a className="btn quiet !min-h-10 no-underline" href={`https://github.com/${JOBS_REPO}/upload/main/uploads/${id}`} target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden />Open GitHub's upload page</a>
                <button type="button" className="btn quiet !min-h-10" onClick={() => void loadUploads()}><RefreshCw size={16} aria-hidden />Refresh the list</button>
              </div>
              {uploads.length === 0 ? <p className="m-0 text-sm text-muted">Nothing uploaded yet.</p> : (
                <ul className="m-0 p-0 list-none grid gap-2" aria-label="Uploaded files">{uploads.map((f) => (
                  <li key={f.name} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 items-center"><div className="min-w-0"><div className="font-semibold break-all">{f.name}</div><div className="text-sm text-muted">{(f.size / 1e6).toFixed(1)} MB{f.usable ? '' : ' · not usable: use JPG, PNG or WebP (a phone photo saved as HEIC will not work)'}</div></div>
                    <button type="button" className="btn !min-h-10" disabled={!f.usable} onClick={() => { set(cur.e.sentence, { choice: { type: 'upload', file: f.name } }); setOpen(null) }}>Use</button></li>))}</ul>)}
              <p className="m-0 text-sm text-muted">Only use pictures you took or have the right to use. If it shows a real person, that is your call; the studio never fetches such photos itself.</p>
            </section>
          </div>)}
      </Sheet>
    </Page></>
  )
}
