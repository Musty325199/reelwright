import { useMemo, useState } from 'react'
import { Link, NavLink, useSearchParams } from 'react-router-dom'
import { ArrowRight, CheckCircle2, FlaskConical, TriangleAlert, FileSearch } from 'lucide-react'
import type { Fact } from '@core'
import { Header, Page } from '../components/Shell'
import { SkeletonRows, ErrorState } from '../components/States'
import { Picker, Toggle, Sheet, FilterChips } from '../components/controls'
import { FactCard, Legend, Disclosure, People, RejectedClaims, Sources, StatusChip, WhatCouldBeWrong } from '../components/Facts'
import { ManualPaste } from '../components/ManualPaste'
import { NICHES, fixtureReplyFor, useResearch, type NicheKey } from '../lib/phase3'
import { FILTER_LABEL, filterOf, summarise, type FactFilter } from '../lib/plain'

export function useStage() {
  const [sp, setSp] = useSearchParams(); const n = sp.get('n'); const niche: NicheKey = n === 'crime' || n === 'antwerp' || n === 'moviepass' ? n : 'business'; const manual = sp.get('manual') === '1' && !NICHES[niche].real
  const set = (p: { n?: NicheKey; manual?: boolean }) => { const x = new URLSearchParams(sp); if (p.n) { x.set('n', p.n); if (NICHES[p.n].real) x.delete('manual') } if (p.manual != null) { if (p.manual) x.set('manual', '1'); else x.delete('manual') } setSp(x, { replace: true }) }
  return { niche, manual, set, qs: sp.toString() ? `?${sp.toString()}` : '' }
}
export function StageNav({ qs, extra }: { qs: string; extra?: boolean }) {
  return <nav className="stage-nav" aria-label="Stage"><NavLink to={`/project/research${qs}`}>1 · Research</NavLink><NavLink to={`/project/script${qs}`}>2 · Script</NavLink><NavLink to="/project/shots">3 · Shots</NavLink>{extra && null}</nav>
}
/** Says what the data on screen is. Practice examples are invented; the Antwerp example is a saved real run. */
export const ExampleNote = ({ niche }: { niche: NicheKey }) => NICHES[niche].real
  ? <div className="fixture-banner" role="note" style={{ background: 'var(--c-surface-2)', color: 'var(--c-text)', borderColor: 'var(--c-line-strong)' }}><FileSearch size={20} className="shrink-0 mt-0.5" aria-hidden /><p className="m-0 text-[0.9375rem]"><b>Saved real run.</b> Real web pages, read and checked on 22 Dec 2026. {niche === 'moviepass' ? 'Research only: no script has been written. ' : 'The script was written by a real model. '}Nothing is fetched or sent when you open this.</p></div>
  : <div className="fixture-banner" role="note"><FlaskConical size={20} className="shrink-0 mt-0.5" aria-hidden /><p className="m-0 text-[0.9375rem]"><b>Practice data.</b> These pages and people are invented to test the pipeline. Nothing here is real, and nothing is sent to a model or a website.</p></div>
export const ExamplePicker = ({ niche, onChange }: { niche: NicheKey; onChange: (n: NicheKey) => void }) => (
  <Picker label="Example" value={niche} onChange={onChange} options={(Object.keys(NICHES) as NicheKey[]).map((k) => ({ value: k, label: NICHES[k].name, sub: NICHES[k].sub }))} />
)

const PAGE = 10
export default function Research() {
  const st = useStage(); const { state, submit } = useResearch(st.niche, st.manual); const [detail, setDetail] = useState<Fact | null>(null)
  const [filter, setFilter] = useState<FactFilter>('all'); const [shown, setShown] = useState(PAGE); const [showMeta, setShowMeta] = useState(false)
  const table = state.phase === 'ready' ? state.table : null
  const sum = useMemo(() => (table ? summarise(table) : null), [table])
  const list = useMemo(() => (table ? table.facts.filter((f) => !f.metadata && (filter === 'all' || filterOf(f) === filter)) : []), [table, filter])
  const chip = (k: FactFilter, count: number) => ({ value: k, label: FILTER_LABEL[k], count })
  return (
    <><Header kicker={NICHES[st.niche].name} title="Research" back="/" /><Page>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 max-w-3xl">
        <StageNav qs={st.qs} />
        <ExampleNote niche={st.niche} />
        <ExamplePicker niche={st.niche} onChange={(n) => { st.set({ n }); setFilter('all'); setShown(PAGE) }} />
        {!NICHES[st.niche].real && <Toggle label="Manual model mode" hint="Pause at every model step and let me paste the reply." checked={st.manual} onChange={(manual) => st.set({ manual })} />}
        {state.phase === 'loading' && <SkeletonRows n={4} />}
        {state.phase === 'error' && <ErrorState what="Research stopped" why={state.message} fix="Try again, or switch on manual model mode." />}
        {state.phase === 'manual' && <ManualPaste request={state.request} reason={state.reason} done={state.done} onSubmit={submit} fixtureReply={() => fixtureReplyFor(st.niche, state.request)} />}
        {table && sum && (<>
          <section className="summary" data-state={sum.ready ? 'ready' : 'attention'} aria-label="Summary">
            <h2>{sum.ready ? <CheckCircle2 size={28} style={{ color: 'var(--c-success)' }} aria-hidden /> : <TriangleAlert size={28} style={{ color: 'var(--c-warning)' }} aria-hidden />}{sum.headline}</h2>
            <p className="m-0 text-[1.0625rem]">{sum.counts}</p>
            {sum.reasons.length > 0 && <ul>{sum.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
            <Link to={`/project/script${st.qs}`} className="btn accent w-full no-underline">Continue to script<ArrowRight size={20} aria-hidden /></Link>
          </section>
          <Disclosure label="What the labels mean" hint="Confirmed, Official document, One source, Disagree, Not usable"><Legend /></Disclosure>
          <WhatCouldBeWrong table={table} />
          {table.people.length > 0 && <People people={table.people} />}
          <Sources sources={table.sources} failures={table.fetchFailures} />
          <RejectedClaims table={table} />
          <section className="grid gap-2" aria-label="Facts table"><h2 className="text-xl m-0">Facts</h2>
            <p className="text-muted m-0">Each fact keeps the quote it came from. Tap "Show the evidence" to read it.</p>
            <FilterChips label="Filter facts" value={filter} onChange={(f) => { setFilter(f); setShown(PAGE) }} options={[chip('all', table.facts.length - sum.n.metadata), chip('confirmed', sum.n.confirmed), chip('primary', sum.n.primary), chip('one', sum.n.one), chip('disagree', sum.n.disagree), chip('unusable', sum.n.unusable)]} />
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3" role="list" aria-label={`${FILTER_LABEL[filter]} facts`}>{list.slice(0, shown).map((f) => <FactCard key={f.id} fact={f} onOpen={() => setDetail(f)} />)}</div>
            {list.length === 0 && <p className="text-muted">No facts in this group.</p>}
            {sum.n.metadata > 0 && <Toggle label="Show metadata" hint={`${sum.n.metadata} ${sum.n.metadata === 1 ? 'fact only says' : 'facts only say'} when a document was issued or filed. Not counted, not used in the script.`} checked={showMeta} onChange={setShowMeta} />}
            {showMeta && <div className="grid grid-cols-[minmax(0,1fr)] gap-3" role="list" aria-label="Metadata facts">{table.facts.filter((f) => f.metadata).map((f) => <FactCard key={f.id} fact={f} onOpen={() => setDetail(f)} />)}</div>}
            {list.length > shown && <button type="button" className="btn quiet w-full" onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, list.length - shown)} more of {list.length - shown} left</button>}
          </section>
        </>)}
      </div>
      <Sheet open={!!detail} onOpenChange={(o) => !o && setDetail(null)} title={detail ? `${detail.id} · fact` : 'Fact'}>
        {detail && <div className="grid gap-3"><StatusChip s={detail.status} /><p className="font-semibold text-lg m-0">{detail.claim}</p><blockquote className="quote">{detail.quote}</blockquote>
          <p className="rw-mono text-muted break-words m-0">{detail.url}</p>
          <p className="text-sm text-muted m-0">Checked against the page: {detail.anchors.join(' · ')}</p></div>}
      </Sheet>
    </Page></>
  )
}
