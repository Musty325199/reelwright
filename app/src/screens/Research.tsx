import { useMemo, useState } from 'react'
import { Link, NavLink, useSearchParams } from 'react-router-dom'
import { ArrowRight, FlaskConical } from 'lucide-react'
import type { Fact } from '@core'
import { Header, Page } from '../components/Shell'
import { SkeletonRows, ErrorState } from '../components/States'
import { Picker, Toggle, Sheet } from '../components/controls'
import { FactCard, People, RejectedClaims, Sources, StatusChip, WhatCouldBeWrong } from '../components/Facts'
import { ManualPaste } from '../components/ManualPaste'
import { NICHES, fixtureReplyFor, useResearch, type NicheKey } from '../lib/phase3'

export function useStage() {
  const [sp, setSp] = useSearchParams(); const niche = (sp.get('n') === 'crime' ? 'crime' : 'business') as NicheKey; const manual = sp.get('manual') === '1'
  const set = (p: { n?: NicheKey; manual?: boolean }) => { const x = new URLSearchParams(sp); if (p.n) x.set('n', p.n); if (p.manual != null) { if (p.manual) x.set('manual', '1'); else x.delete('manual') } setSp(x, { replace: true }) }
  return { niche, manual, set, qs: sp.toString() ? `?${sp.toString()}` : '' }
}
export function StageNav({ qs }: { qs: string }) {
  return <nav className="stage-nav" aria-label="Stage"><NavLink to={`/project/research${qs}`}>1 · Research</NavLink><NavLink to={`/project/script${qs}`}>2 · Script</NavLink></nav>
}
export const FixtureBanner = () => (
  <div className="fixture-banner" role="note"><FlaskConical size={20} className="shrink-0 mt-0.5" aria-hidden /><p className="m-0 text-[0.9375rem]"><b>Fixture data.</b> These pages and people are invented to test the pipeline. Nothing here is real, and nothing is sent to a model or a website.</p></div>
)

export default function Research() {
  const st = useStage(); const { state, submit } = useResearch(st.niche, st.manual); const [detail, setDetail] = useState<Fact | null>(null)
  const table = state.phase === 'ready' ? state.table : null
  const counts = useMemo(() => table ? { c: table.facts.filter((f) => f.status === 'confirmed').length, s: table.facts.filter((f) => f.status === 'single_source').length, u: table.facts.filter((f) => f.status === 'unverified' || f.status === 'low_quality').length, d: table.facts.filter((f) => f.status === 'disputed').length } : null, [table])
  return (
    <><Header kicker={NICHES[st.niche].name} title="Research" back="/" /><Page>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 max-w-3xl">
        <StageNav qs={st.qs} />
        <FixtureBanner />
        <Picker label="Fixture niche" value={st.niche} onChange={(n) => st.set({ n })} options={(Object.keys(NICHES) as NicheKey[]).map((k) => ({ value: k, label: NICHES[k].name, sub: NICHES[k].sub }))} />
        <Toggle label="Manual model mode" hint="Pause at every model step and let me paste the reply." checked={st.manual} onChange={(manual) => st.set({ manual })} />
        {state.phase === 'loading' && <SkeletonRows n={4} />}
        {state.phase === 'error' && <ErrorState what="Research stopped" why={state.message} fix="Try again, or switch on manual model mode." />}
        {state.phase === 'manual' && <ManualPaste request={state.request} reason={state.reason} done={state.done} onSubmit={submit} fixtureReply={() => fixtureReplyFor(st.niche, state.request)} />}
        {table && counts && (<>
          <div className="card grid grid-cols-2 min-[400px]:grid-cols-4 divide-x-2 divide-[var(--c-line)] [&>.stat:nth-child(3)]:max-[399px]:border-l-0 [&>.stat:nth-child(n+3)]:max-[399px]:border-t-2 [&>.stat:nth-child(n+3)]:max-[399px]:border-[var(--c-line)]" role="group" aria-label="Fact counts">
            <div className="stat"><b style={{ color: 'var(--c-success)' }}>{counts.c}</b><span className="label-caps">Confirmed</span></div>
            <div className="stat"><b style={{ color: 'var(--c-warning)' }}>{counts.s}</b><span className="label-caps">One source</span></div>
            <div className="stat"><b style={{ color: 'var(--c-error)' }}>{counts.d}</b><span className="label-caps">Disputed</span></div>
            <div className="stat"><b style={{ color: 'var(--c-error)' }}>{counts.u}</b><span className="label-caps">Unverified</span></div>
          </div>
          <WhatCouldBeWrong table={table} />
          {table.people.length > 0 && <People people={table.people} />}
          <section className="grid gap-3" aria-label="Facts table"><h2 className="text-xl">Facts table</h2>
            <p className="text-muted -mt-1">Every claim carries the quote it came from, copied from the page text. Highlighted parts are what the check matched.</p>
            {table.facts.map((f) => <FactCard key={f.id} fact={f} onOpen={() => setDetail(f)} />)}</section>
          <RejectedClaims table={table} /><Sources sources={table.sources} failures={table.fetchFailures} />
          <Link to={`/project/script${st.qs}`} className="btn accent w-full no-underline">Continue to script<ArrowRight size={20} aria-hidden /></Link>
        </>)}
      </div>
      <Sheet open={!!detail} onOpenChange={(o) => !o && setDetail(null)} title={detail ? `${detail.id} · fact` : 'Fact'}>
        {detail && <div className="grid gap-3"><StatusChip s={detail.status} /><p className="font-semibold">{detail.claim}</p><blockquote className="quote">{detail.quote}</blockquote>
          <p className="mono text-sm text-muted break-words">Reported by {detail.reportedBy}<br />{detail.url}</p>
          <p className="text-sm text-muted">Anchors checked: {detail.anchors.join(' · ')}</p></div>}
      </Sheet>
    </Page></>
  )
}
