import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertOctagon, CheckCircle2, Flag, Pencil, ShieldAlert, TriangleAlert } from 'lucide-react'
import { applyHook, approveScript, isApproved, revokeApproval, supportByParagraph, titleDelivered, type Fact, type Option, type ScriptSentence } from '@core'
import { Header, Page } from '../components/Shell'
import { SkeletonRows } from '../components/States'
import { Checkbox, RadioCards, Segmented, Sheet, TextArea } from '../components/controls'
import { Chip, Disclosure, StatusChip, plainMsg } from '../components/Facts'
import { ExampleNote, ExamplePicker, StageNav, useStage } from './Research'
import { NICHES, checkScript, draftScript, localStore, useGenerated, useResearch, writeJob, type DraftKind } from '../lib/phase3'

type Kind = DraftKind | 'generated'
/** One line on why an option passed or failed, in plain words. */
function why(o: Option, extra?: string): { sub: string; tone: 'ok' | 'bad' } {
  if (o.ok) return { sub: `Passes. Backed by ${o.factIds.join(', ') || 'no fact'}.${extra ? ' ' + extra : ''}`, tone: 'ok' }
  const first = plainMsg(o.problems[0]?.message ?? 'Does not pass the check.').split(/(?<=[.!?])\s/)[0]
  return { sub: `Fails: ${first}${o.problems.length > 1 ? ` (+${o.problems.length - 1} more)` : ''}`, tone: 'bad' }
}

export default function Script() {
  const st = useStage(); const real = !!NICHES[st.niche].real
  const { state } = useResearch(st.niche, false); const table = state.phase === 'ready' ? state.table : null
  const [kind, setKind] = useState<Kind>(real ? 'generated' : 'clean'); const [hookIdx, setHookIdx] = useState('0'); const [titleIdx, setTitleIdx] = useState('0'); const [approveErr, setApproveErr] = useState<string | null>(null); const [sentences, setSentences] = useState<ScriptSentence[]>([]); const [view, setView] = useState<'all' | 'flagged'>('all')
  const [edit, setEdit] = useState<number | null>(null); const [fact, setFact] = useState<Fact | null>(null); const [reviewed, setReviewed] = useState<Record<string, boolean>>({}); const [approved, setApproved] = useState(false)
  useEffect(() => { setKind(real ? 'generated' : 'clean'); setHookIdx('0'); setTitleIdx('0') }, [st.niche, real])
  const gen = useGenerated(st.niche, table, kind === 'generated'); const draft = gen.phase === 'ready' ? gen.draft : null
  const jobId = `fixture-${st.niche}-${kind}`
  useEffect(() => { if (table && kind !== 'generated') { setSentences(draftScript(st.niche as 'business' | 'crime', kind, table)); setEdit(null); setReviewed({}) } else if (kind === 'generated') { setSentences([]) } }, [table, kind, st.niche])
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
  const undo = async () => { await revokeApproval(localStore, jobId); setApproved(false); writeJob({ niche: st.niche, approved: false }) }
  return (
    <><Header kicker={NICHES[st.niche].name} title="Script" back={`/project/research${st.qs}`} /><Page>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 max-w-3xl">
        <StageNav qs={st.qs} /><ExampleNote niche={st.niche} />
        <ExamplePicker niche={st.niche} onChange={(n) => st.set({ n })} />
        {!real && <div className="grid gap-1.5"><span className="font-semibold">Draft to look at</span>
          <Segmented label="Draft to look at" value={kind} onChange={setKind} options={[{ value: 'clean', label: 'Clean draft' }, { value: 'flawed', label: 'Draft with problems' }, { value: 'generated', label: 'Generated' }]} />
          <p className="text-sm text-muted m-0">The first two are written by hand to show what the check blocks. "Generated" runs the real script writer on the practice model.</p></div>}
        {kind === 'generated' && gen.phase === 'error' && <p className="issue" role="alert">The script writer stopped: {gen.message}</p>}
        {res && !approved && (
          <section className="summary" data-state={res.ok && unreviewed.length === 0 ? 'ready' : res.ok ? 'attention' : 'blocked'} role="status" aria-label="Summary">
            <h2>{res.ok && unreviewed.length === 0 ? <CheckCircle2 size={28} style={{ color: 'var(--c-success)' }} aria-hidden /> : res.ok ? <TriangleAlert size={28} style={{ color: 'var(--c-warning)' }} aria-hidden /> : <AlertOctagon size={28} style={{ color: 'var(--c-error)' }} aria-hidden />}{res.ok && unreviewed.length === 0 ? 'Ready to approve' : 'Needs your attention'}</h2>
            <p className="m-0 text-[1.0625rem]">{sentences.length} sentences. {res.ok ? 'Every number, date, name and quote traces to a checked fact.' : `${res.errors.length} problem${res.errors.length === 1 ? '' : 's'} in ${badSentences} sentence${badSentences === 1 ? '' : 's'}. Each is listed under its sentence.`}</p>
            {unreviewed.length > 0 && <p className="m-0">{unreviewed.length} named {unreviewed.length === 1 ? 'person is' : 'people are'} not convicted on the record. Review below.</p>}
            <p className="m-0 text-sm text-muted">This check proves the script matches the facts, not that the facts are right.</p>
          </section>)}
        {draft && (<>
          <RadioCards cols={1} label="Opening hook (first 15 seconds)" value={hookIdx} onChange={setHookIdx} options={draft.packaging.hooks.map((h, i) => ({ value: String(i), label: h.text, ...why(h) }))} />
          <RadioCards cols={1} label="Title" value={titleIdx} onChange={setTitleIdx} options={draft.packaging.titles.map((t, i) => { const d = titleDelivered(t, draft.sentences); const w = why(t, d ? 'The script delivers it.' : ''); return { value: String(i), label: t.text, sub: !t.ok || d ? w.sub : `${w.sub} The script does not cover everything it leans on.`, tone: t.ok && d ? 'ok' as const : 'bad' as const } })} />
        </>)}
        {kind === 'generated' && gen.phase === 'running' && <SkeletonRows n={4} />}
        {kind !== 'generated' && !res && <SkeletonRows n={4} />}
        {res && (<>
          {res.reviewFlags.length > 0 && (
            <section className="card p-4 grid gap-2" style={{ borderColor: 'var(--c-warning)' }} aria-label="People to review">
              <p className="font-semibold flex items-center gap-2 m-0"><ShieldAlert size={18} aria-hidden style={{ color: 'var(--c-warning)' }} />Named people who are not convicted</p>
              <p className="text-sm text-muted m-0">The script names them and the record shows no conviction. Confirm the wording is careful and fair.</p>
              {res.reviewFlags.map((f) => <Checkbox key={f.name} checked={!!reviewed[f.name]} onChange={(v) => setReviewed({ ...reviewed, [f.name]: v })} label={<>I reviewed how <b>{f.name}</b> is described <span className="text-muted">(sentence {f.sentences.join(', ')}; {f.legalStatus})</span></>} />)}
            </section>)}
          <h2 className="text-xl m-0">The script</h2>
          <Segmented label="Show" value={view} onChange={setView} options={[{ value: 'all', label: `All ${sentences.length}` }, { value: 'flagged', label: `Flagged ${nFlagged}` }]} />
          <ol className="m-0 p-0 list-none grid gap-3" aria-label="Script sentences">
            {sentences.map((s, i) => (view === 'flagged' && !flagged(i) ? null : (
              <li key={i} className="s-card" data-bad={issuesBy(i).length > 0} data-flag={issuesBy(i).length === 0 && reviewFlagged(i)}>
                <div className="flex items-center justify-between gap-2"><span className="mono text-sm font-bold">{String(i + 1).padStart(2, '0')}</span>
                  <span className="flex items-center gap-1.5 flex-wrap justify-end">
                    {s.kind === 'framing' ? <Chip tone="plain">Framing</Chip> : s.factIds.length === 0 ? <Chip tone="bad">No fact</Chip> : s.factIds.map((id) => { const f = table!.facts.find((x) => x.id === id); return <button key={id} type="button" className="chip chip-plain cursor-pointer min-h-[32px]" onClick={() => f && setFact(f)} aria-label={`Open fact ${id}`}>{id}</button> })}
                    <button type="button" className="btn quiet !min-h-11 !w-11 !p-0" aria-label={`Edit sentence ${i + 1}`} onClick={() => setEdit(edit === i ? null : i)}><Pencil size={16} aria-hidden /></button></span></div>
                {edit === i ? <TextArea label={`Sentence ${i + 1}`} value={s.text} rows={3} onChange={(v) => setSentences(sentences.map((x, k) => (k === i ? { ...x, text: v } : x)))} /> : <p className="text-[1.0625rem] leading-snug m-0">{s.text}</p>}
                {issuesBy(i).map((e, k) => <p key={k} className="issue m-0" role="alert"><AlertOctagon size={16} className="mt-1 shrink-0" aria-hidden /><span>{plainMsg(e.message)}</span></p>)}
                {issuesBy(i).length === 0 && reviewFlagged(i) && <p className="flex gap-2 text-sm m-0" style={{ color: 'var(--c-warning)' }}><Flag size={16} className="mt-0.5 shrink-0" aria-hidden />Names someone not convicted. Needs your review.</p>}
              </li>)))}
          </ol>
          {view === 'flagged' && nFlagged === 0 && <p className="text-muted">Nothing flagged.</p>}
          {draft && <Disclosure label="The plan" hint="Promise, chapters, re-hooks and payoff">
            <div className="card p-4 grid gap-2"><p className="m-0"><b>Promise.</b> {draft.outline.promise}</p>
              <ol className="m-0 pl-5 grid gap-1">{draft.outline.chapters.map((c, i) => <li key={i}><b>{c.title}</b>{c.rehook ? <span className="text-muted"> Re-hook: {c.rehook}</span> : null}</li>)}</ol>
              <p className="m-0"><b>Payoff.</b> {draft.outline.payoff}</p>
              {draft.structure.warnings.length === 0 ? <p className="m-0 text-sm text-muted">{draft.structure.chapters} chapters, {draft.structure.rehooks} re-hooks. Used {draft.structure.usedFacts} of {draft.structure.usableFacts} usable facts; the length follows them.</p> : <ul className="m-0 pl-5 text-sm" style={{ color: 'var(--c-warning)' }}>{draft.structure.warnings.map((w) => <li key={w.rule}>{plainMsg(w.message)}</li>)}</ul>}</div>
          </Disclosure>}
          {table && sentences.length > 0 && <Disclosure label="Which facts support each paragraph" hint="Tap a fact to read its quote">
            <ul className="m-0 p-0 list-none grid gap-2 grid-cols-[minmax(0,1fr)]">{supportByParagraph(sentences, table).map((g) => <li key={g.beat + g.sentences[0]} className="card p-3 grid gap-1.5"><span className="label-caps">{g.beat.replace(':', ' ')} · sentence {g.sentences.map((i) => i + 1).join(', ')}</span>
              {g.facts.length === 0 ? <span className="text-muted text-sm">No facts: framing only.</span> : g.facts.map((f) => <button key={f.id} type="button" className="text-left bg-transparent border-0 p-0 text-inherit cursor-pointer min-h-11 flex gap-2 items-start" onClick={() => setFact(f)}><span className="chip chip-plain shrink-0">{f.id}</span><span className="min-w-0 flex-1">{f.claim}</span><StatusChip s={f.status} /></button>)}</li>)}</ul>
          </Disclosure>}
          {res.warnings.length > 0 && <ul className="m-0 pl-5 text-sm text-muted">{res.warnings.map((w, i) => <li key={i}>Sentence {w.sentence}: {plainMsg(w.message)}</li>)}</ul>}
          <div className={`action-bar ${approved ? 'approved-bar' : ''}`}>
            {approved ? (
              <div className="flex items-center gap-3" role="status"><CheckCircle2 className="text-success shrink-0" size={26} aria-hidden /><div className="min-w-0 flex-1"><p className="font-semibold m-0">Approved</p><p className="text-sm text-muted m-0">This exact script is locked in. Editing any sentence withdraws it.</p></div>
                <button type="button" className="btn quiet shrink-0" onClick={undo}>Undo</button></div>
            ) : (<>
              <button type="button" className="btn accent w-full" disabled={blocked} onClick={async () => { setApproveErr(null); try { await approveScript(localStore, jobId, sentences, table!, { safety, reviewed: Object.keys(reviewed).filter((k) => reviewed[k]), title: draft?.packaging.titles[+titleIdx]?.text, hook: draft?.packaging.hooks[+hookIdx]?.text }); setApproved(true); writeJob({ niche: st.niche, script: true, approved: true }) } catch (e) { setApproveErr((e as Error).message) } }}>{label}</button>
              {approveErr && <p className="issue m-0" role="alert">{approveErr}</p>}
              {blocked && <p className="text-sm text-muted m-0 text-center">Nothing is voiced or rendered until this is approved.</p>}</>)}
          </div>
          <Link to={`/project/research${st.qs}`} className="btn quiet w-full no-underline">Back to the research</Link>
        </>)}
      </div>
      <Sheet open={!!fact} onOpenChange={(o) => !o && setFact(null)} title={fact ? `${fact.id} · fact` : 'Fact'}>
        {fact && <div className="grid gap-3"><StatusChip s={fact.status} /><p className="font-semibold text-lg m-0">{fact.claim}</p><blockquote className="quote">{fact.quote}</blockquote><p className="rw-mono text-muted break-words m-0">{fact.url}</p></div>}
      </Sheet>
    </Page></>
  )
}
