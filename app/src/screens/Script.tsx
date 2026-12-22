import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertOctagon, CheckCircle2, Flag, Pencil, ShieldAlert } from 'lucide-react'
import { applyHook, approveScript, isApproved, supportByParagraph, titleDelivered, type Fact, type ScriptSentence } from '@core'
import { Header, Page } from '../components/Shell'
import { SkeletonRows } from '../components/States'
import { Checkbox, RadioCards, Segmented, Sheet, TextArea } from '../components/controls'
import { Chip, Disclosure, StatusChip } from '../components/Facts'
import { FixtureBanner, StageNav, useStage } from './Research'
import { NICHES, checkScript, draftScript, localStore, useGenerated, useResearch, writeJob, type DraftKind } from '../lib/phase3'

type Kind = DraftKind | 'generated'

export default function Script() {
  const st = useStage(); const { state } = useResearch(st.niche, false); const table = state.phase === 'ready' ? state.table : null
  const [kind, setKind] = useState<Kind>('clean'); const [hookIdx, setHookIdx] = useState('0'); const [titleIdx, setTitleIdx] = useState('0'); const [approveErr, setApproveErr] = useState<string | null>(null); const [sentences, setSentences] = useState<ScriptSentence[]>([]); const [view, setView] = useState<'all' | 'flagged'>('all')
  const [edit, setEdit] = useState<number | null>(null); const [fact, setFact] = useState<Fact | null>(null); const [reviewed, setReviewed] = useState<Record<string, boolean>>({}); const [approved, setApproved] = useState(false)
  const gen = useGenerated(st.niche, table, kind === 'generated'); const draft = gen.phase === 'ready' ? gen.draft : null
  const jobId = `fixture-${st.niche}-${kind}`
  useEffect(() => { if (table && kind !== 'generated') { setSentences(draftScript(st.niche, kind, table)); setEdit(null); setReviewed({}) } else if (kind === 'generated') { setSentences([]) } }, [table, kind, st.niche])
  useEffect(() => { if (draft) { setSentences(applyHook(draft.sentences, draft.packaging.hooks[+hookIdx])); setEdit(null); setReviewed({}) } }, [draft, hookIdx])
  useEffect(() => { if (table) writeJob({ niche: st.niche, research: true }) }, [table, st.niche])
  const safety = NICHES[st.niche].safety
  // approval is bound to the exact script text: it survives a refresh, and any edit withdraws it
  useEffect(() => { let live = true; if (table && sentences.length) isApproved(localStore, jobId, sentences).then((a) => { if (live) { setApproved(a); writeJob({ niche: st.niche, script: true, approved: a }) } }); return () => { live = false } }, [sentences, table, jobId, st.niche])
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
          <Segmented label="Fixture draft" value={kind} onChange={setKind} options={[{ value: 'clean', label: 'Clean draft' }, { value: 'flawed', label: 'Draft with problems' }, { value: 'generated', label: 'Generated' }]} />
          <p className="text-sm text-muted">Clean and problem drafts are canned, to show what the check blocks. Generated runs the real script generator against the labelled fixture model. Tap a sentence's pencil to edit it and the check re-runs.</p></div>
        {kind === 'generated' && gen.phase === 'error' && <p className="issue" role="alert">The generator stopped: {gen.message}</p>}
        {draft && (<>
          <RadioCards cols={1} label="Hook for the first 15 seconds" value={hookIdx} onChange={setHookIdx} options={draft.packaging.hooks.map((h, i) => ({ value: String(i), label: h.text, sub: `Tied to ${h.factIds.join(', ')}${h.ok ? '' : ` · ${h.problems.length} problem${h.problems.length === 1 ? '' : 's'}`}` }))} />
          <RadioCards cols={1} label="Title" value={titleIdx} onChange={setTitleIdx} options={draft.packaging.titles.map((t, i) => ({ value: String(i), label: t.text, sub: `${t.promise ?? ''} Tied to ${t.factIds.join(', ')}${titleDelivered(t, draft.sentences) ? ' · the script delivers it' : ' · the script does not cover this fact'}${t.ok ? '' : ` · ${t.problems.map((p) => p.message).join(' ')}`}` }))} />
          <Disclosure label="Plan" defaultOpen>
            <div className="card p-4 grid gap-2"><p className="m-0"><b>Promise.</b> {draft.outline.promise}</p>
              <ol className="m-0 pl-5 grid gap-1">{draft.outline.chapters.map((c, i) => <li key={i}><b>{c.title}</b> <span className="text-muted">({c.factIds.join(', ') || 'no facts'}). Re-hook: {c.rehook}</span></li>)}</ol>
              <p className="m-0"><b>Payoff.</b> {draft.outline.payoff}</p>
              {draft.structure.warnings.length === 0 ? <p className="m-0 text-sm text-muted">Structure: opening promise, {draft.structure.chapters} chapters, {draft.structure.rehooks} re-hooks, payoff. Used {draft.structure.usedFacts} of {draft.structure.usableFacts} usable facts; the length follows them.</p> : draft.structure.warnings.map((w) => <p key={w.rule} className="issue m-0">{w.message}</p>)}</div>
          </Disclosure>
        </>)}
        {kind === 'generated' && gen.phase === 'running' && <SkeletonRows n={4} />}
        {kind !== 'generated' && !res && <SkeletonRows n={4} />}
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
          {table && sentences.length > 0 && <Disclosure label="Which facts support each paragraph">
            <ul className="m-0 p-0 list-none grid gap-2 grid-cols-[minmax(0,1fr)]">{supportByParagraph(sentences, table).map((g) => <li key={g.beat + g.sentences[0]} className="card p-3 grid gap-1.5"><span className="label-caps">{g.beat.replace(':', ' ')} · sentence {g.sentences.map((i) => i + 1).join(', ')}</span>
              {g.facts.length === 0 ? <span className="text-muted text-sm">No facts: framing only.</span> : g.facts.map((f) => <button key={f.id} type="button" className="text-left bg-transparent border-0 p-0 text-inherit cursor-pointer min-h-11 flex gap-2 items-start" onClick={() => setFact(f)}><span className="chip chip-plain shrink-0">{f.id}</span><span className="min-w-0 break-words text-[0.9375rem]">{f.claim} <span className="text-muted">({f.status === 'confirmed' ? 'confirmed' : f.status === 'single_source' ? `reported by ${f.reportedBy}` : f.status})</span></span></button>)}</li>)}</ul>
          </Disclosure>}
          {res.warnings.length > 0 && <ul className="m-0 pl-5 text-sm text-muted">{res.warnings.map((w, i) => <li key={i}>Sentence {w.sentence}: {w.message}</li>)}</ul>}
          <div className="action-bar">
            {approved ? <p role="status" className="flex gap-2 items-start m-0"><CheckCircle2 className="text-success shrink-0" aria-hidden /><span>Approved. This exact script is locked in; editing a sentence withdraws the approval. In a real job, voiceover starts now. Fixtures never render.</span></p> : (<>
              <button type="button" className="btn accent w-full" disabled={blocked} onClick={async () => { setApproveErr(null); try { await approveScript(localStore, jobId, sentences, table!, { safety, reviewed: Object.keys(reviewed).filter((k) => reviewed[k]), title: draft?.packaging.titles[+titleIdx]?.text, hook: draft?.packaging.hooks[+hookIdx]?.text }); setApproved(true); writeJob({ niche: st.niche, script: true, approved: true }) } catch (e) { setApproveErr((e as Error).message) } }}>{label}</button>
              {approveErr && <p className="issue m-0" role="alert">{approveErr}</p>}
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
