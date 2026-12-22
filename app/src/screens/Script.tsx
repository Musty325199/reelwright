import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertOctagon, CheckCircle2, Flag, Pencil, ShieldAlert } from 'lucide-react'
import type { Fact, ScriptSentence } from '@core'
import { Header, Page } from '../components/Shell'
import { SkeletonRows } from '../components/States'
import { Checkbox, Segmented, Sheet, TextArea } from '../components/controls'
import { Chip, StatusChip } from '../components/Facts'
import { FixtureBanner, StageNav, useStage } from './Research'
import { NICHES, checkScript, draftScript, useResearch, type DraftKind } from '../lib/phase3'

export default function Script() {
  const st = useStage(); const { state } = useResearch(st.niche, false); const table = state.phase === 'ready' ? state.table : null
  const [kind, setKind] = useState<DraftKind>('clean'); const [sentences, setSentences] = useState<ScriptSentence[]>([]); const [view, setView] = useState<'all' | 'flagged'>('all')
  const [edit, setEdit] = useState<number | null>(null); const [fact, setFact] = useState<Fact | null>(null); const [reviewed, setReviewed] = useState<Record<string, boolean>>({}); const [approved, setApproved] = useState(false)
  useEffect(() => { if (table) { setSentences(draftScript(st.niche, kind, table)); setEdit(null); setApproved(false); setReviewed({}) } }, [table, kind, st.niche])
  const safety = NICHES[st.niche].safety
  const res = useMemo(() => (table && sentences.length ? checkScript(sentences, table, { safety }) : null), [table, sentences, safety])
  const issuesBy = (i: number) => res?.errors.filter((e) => e.sentence === i + 1) ?? []
  const reviewFlagged = (i: number) => !!res?.reviewFlags.some((f) => f.sentences.includes(i + 1))
  const flagged = (i: number) => issuesBy(i).length > 0 || reviewFlagged(i)
  const nFlagged = sentences.filter((_, i) => flagged(i)).length
  const unreviewed = res?.reviewFlags.filter((f) => !reviewed[f.name]) ?? []
  const blocked = !res || !res.ok || unreviewed.length > 0
  const badSentences = res ? new Set(res.errors.map((e) => e.sentence)).size : 0
  const label = !res ? 'Checking' : !res.ok ? `Fix ${res.errors.length} problem${res.errors.length === 1 ? '' : 's'} to approve` : unreviewed.length ? `Review ${unreviewed.length} named ${unreviewed.length === 1 ? 'person' : 'people'} to approve` : 'Approve script'
  return (
    <><Header kicker={NICHES[st.niche].name} title="Script" back={`/project/research${st.qs}`} /><Page>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 max-w-3xl">
        <StageNav qs={st.qs} /><FixtureBanner />
        <div className="grid gap-1.5"><span className="font-semibold">Fixture draft</span>
          <Segmented label="Fixture draft" value={kind} onChange={setKind} options={[{ value: 'clean', label: 'Clean draft' }, { value: 'flawed', label: 'Draft with problems' }]} />
          <p className="text-sm text-muted">Two canned drafts to show what the check blocks. Tap a sentence's pencil to edit it and the check re-runs.</p></div>
        {!res && <SkeletonRows n={4} />}
        {res && (<>
          <div className="card p-4 flex gap-3 items-start" role="status" style={{ borderColor: res.ok ? 'var(--c-success)' : 'var(--c-error)' }}>
            {res.ok ? <CheckCircle2 className="shrink-0 text-success" aria-hidden /> : <AlertOctagon className="shrink-0 text-error" aria-hidden />}
            <div className="min-w-0"><p className="font-semibold">{res.ok ? 'Every number, date, name and quote traces to a verified fact.' : `Approval is blocked: ${res.errors.length} problem${res.errors.length === 1 ? '' : 's'} in ${badSentences} sentence${badSentences === 1 ? '' : 's'}.`}</p>
              <p className="text-muted text-sm">{res.ok ? 'This check proves the script matches the facts table, not that the facts are right.' : 'Each problem is listed under its sentence. Edit the sentence or remove it.'}</p></div>
          </div>
          {res.reviewFlags.length > 0 && (
            <section className="card p-4 grid gap-1" style={{ borderColor: 'var(--c-warning)' }} aria-label="People to review">
              <p className="font-semibold flex items-center gap-2"><ShieldAlert size={18} aria-hidden style={{ color: 'var(--c-warning)' }} />Named people not convicted: review before approval</p>
              <p className="text-sm text-muted">The script names them and the record does not show a conviction. Confirm the wording is careful and fair.</p>
              {res.reviewFlags.map((f) => <Checkbox key={f.name} checked={!!reviewed[f.name]} onChange={(v) => setReviewed({ ...reviewed, [f.name]: v })} label={<>I reviewed how <b>{f.name}</b> is described <span className="text-muted">(sentence {f.sentences.join(', ')}; {f.legalStatus})</span></>} />)}
            </section>)}
          <Segmented label="Show" value={view} onChange={setView} options={[{ value: 'all', label: `All ${sentences.length}` }, { value: 'flagged', label: `Flagged ${nFlagged}` }]} />
          <ol className="m-0 p-0 list-none grid gap-3" aria-label="Script sentences">
            {sentences.map((s, i) => (view === 'flagged' && !flagged(i) ? null : (
              <li key={i} className="s-card" data-bad={issuesBy(i).length > 0} data-flag={issuesBy(i).length === 0 && reviewFlagged(i)}>
                <div className="flex items-center justify-between gap-2"><span className="mono text-sm font-bold">{String(i + 1).padStart(2, '0')}</span>
                  <span className="flex items-center gap-1.5 flex-wrap justify-end">
                    {s.kind === 'framing' ? <Chip tone="plain">Framing</Chip> : s.factIds.length === 0 ? <Chip tone="bad">No fact</Chip> : s.factIds.map((id) => { const f = table!.facts.find((x) => x.id === id); return <button key={id} type="button" className="chip chip-plain cursor-pointer min-h-[32px]" onClick={() => f && setFact(f)}>{id}</button> })}
                    <button type="button" className="btn quiet !min-h-11 !w-11 !p-0" aria-label={`Edit sentence ${i + 1}`} onClick={() => setEdit(edit === i ? null : i)}><Pencil size={16} aria-hidden /></button></span></div>
                {edit === i ? <TextArea label={`Sentence ${i + 1}`} value={s.text} rows={3} onChange={(v) => setSentences(sentences.map((x, k) => (k === i ? { ...x, text: v } : x)))} /> : <p className="text-[1.0625rem] leading-snug">{s.text}</p>}
                {issuesBy(i).map((e, k) => <p key={k} className="issue" role="alert"><AlertOctagon size={16} className="mt-1 shrink-0" aria-hidden /><span>{e.message}</span></p>)}
                {issuesBy(i).length === 0 && reviewFlagged(i) && <p className="flex gap-2 text-sm" style={{ color: 'var(--c-warning)' }}><Flag size={16} className="mt-0.5 shrink-0" aria-hidden />Names someone not convicted. Needs your review.</p>}
              </li>)))}
          </ol>
          {view === 'flagged' && nFlagged === 0 && <p className="text-muted">Nothing flagged.</p>}
          {res.warnings.length > 0 && <ul className="m-0 pl-5 text-sm text-muted">{res.warnings.map((w, i) => <li key={i}>Sentence {w.sentence}: {w.message}</li>)}</ul>}
          <div className="action-bar">
            {approved ? <p role="status" className="flex gap-2 items-start m-0"><CheckCircle2 className="text-success shrink-0" aria-hidden /><span>Approved. In a real job, voiceover starts now. Fixtures never render.</span></p> : (<>
              <button type="button" className="btn accent w-full" disabled={blocked} onClick={() => setApproved(true)}>{label}</button>
              {blocked && <p className="text-sm text-muted m-0 text-center">Nothing is voiced or rendered until this is approved.</p>}</>)}
            <Link to={`/project/research${st.qs}`} className="btn quiet w-full no-underline">Back to facts</Link>
          </div>
        </>)}
      </div>
      <Sheet open={!!fact} onOpenChange={(o) => !o && setFact(null)} title={fact ? `${fact.id} · fact` : 'Fact'}>
        {fact && <div className="grid gap-3"><StatusChip s={fact.status} /><p className="font-semibold">{fact.claim}</p><blockquote className="quote">{fact.quote}</blockquote><p className="mono text-sm text-muted break-words">Reported by {fact.reportedBy}</p></div>}
      </Sheet>
    </Page></>
  )
}
