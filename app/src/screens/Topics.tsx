import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Plus, X } from 'lucide-react'
import { STARTER_PRESETS, estimateTopics, budgetWarnings, isCovered, LIMITS, type TopicCandidate, type TopicRun } from '@core'
import { Header, Page } from '../components/Shell'
import { Picker, Sheet, TextField } from '../components/controls'
import { Chip, Disclosure } from '../components/Facts'
import saved from '../data/topics-wentdark.json'

/** Find topics. The batch shown is a real run (saved from the studio runner): the browser holds no API keys, so a new batch is run from the computer and shown here. */
const BATCH = saved as unknown as { channel: string; niche: { id: string; name: string }; covered: string[]; ranAt: string; httpSearches: number; httpModelRequests: number; run: TopicRun }
const VERDICT: Record<TopicCandidate['strength']['verdict'], { label: string; tone: 'ok' | 'plain' | 'warn'; hint: string }> = {
  strong: { label: 'Strong sourcing', tone: 'ok', hint: 'Official documents and several trusted sites turned up.' },
  workable: { label: 'Workable sourcing', tone: 'plain', hint: 'Some official documents or trusted sites turned up; expect gaps.' },
  thin: { label: 'Thin sourcing', tone: 'warn', hint: 'Little turned up. Research may stall.' },
}
const TIER = { primary: 'Official', major: 'Major outlet', reference: 'Reference', unrated: 'Not rated' } as Record<string, string>
const when = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

export default function Topics() {
  const [channel, setChannel] = useState(BATCH.channel); const [niche, setNiche] = useState(BATCH.niche.id); const [covered, setCovered] = useState<string[]>(BATCH.covered); const [draft, setDraft] = useState('')
  const [sheet, setSheet] = useState<null | 'more' | 'none'>(null)
  const est = useMemo(() => estimateTopics(5, 12), []); const warn = useMemo(() => budgetWarnings(est), [est])
  const add = () => { const v = draft.trim(); if (v && !covered.some((c) => c.toLowerCase() === v.toLowerCase())) setCovered([...covered, v]); setDraft('') }
  const changed = covered.join('|') !== BATCH.covered.join('|') || channel !== BATCH.channel || niche !== BATCH.niche.id
  const stale = BATCH.run.candidates.filter((c) => isCovered(c.title, covered)).length
  const cmd = `npm run topics -- --channel "${channel}" --niche ${niche} --covered "${covered.join(';')}" --exclude "${BATCH.run.candidates.map((c) => c.title).join(';')}" --cap 12`
  return (
    <><Header kicker="New video" title="Find topics" /><Page>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 max-w-2xl">
        <p className="card m-0" role="note"><strong>This ranks how well a topic can be sourced.</strong> It does not predict views, demand or income. It counts official documents and trusted sites found in a web search; it has not opened the pages.</p>
        <section className="grid gap-3" aria-label="Your channel">
          <h2 className="text-xl m-0">Your channel</h2>
          <TextField label="Channel" value={channel} onChange={setChannel} />
          <Picker label="Niche" value={niche} onChange={setNiche} options={STARTER_PRESETS.map((p) => ({ value: p.id, label: p.name }))} />
          <div className="grid gap-2"><span className="font-semibold">Already covered</span>
            <ul className="m-0 p-0 list-none flex flex-wrap gap-2" aria-label="Already covered topics">{covered.length === 0 && <li className="text-muted">Nothing yet.</li>}{covered.map((c) => <li key={c} className="chip chip-plain gap-1">{c}<button type="button" className="inline-grid place-items-center min-w-8 min-h-8 -mr-2" aria-label={`Remove ${c}`} onClick={() => setCovered(covered.filter((x) => x !== c))}><X size={14} aria-hidden /></button></li>)}</ul>
            <div className="flex gap-2 items-end"><div className="flex-1 min-w-0"><TextField label="Add a covered topic" value={draft} onChange={setDraft} placeholder="e.g. Quibi" /></div><button type="button" className="btn !min-h-12" onClick={add} disabled={!draft.trim()}><Plus size={18} aria-hidden />Add</button></div>
          </div>
        </section>
        <section className="card grid gap-2" aria-label="Cost of a batch"><h2 className="text-lg m-0">What a batch costs</h2>
          <p className="m-0">{est.searches} searches ({est.candidatesChecked} candidates, 2 searches each) out of {LIMITS.tavilyPerMonth.toLocaleString('en-GB')} free a month, and {est.modelCalls} model call. Nothing here costs money.</p>
          <p className="m-0"><strong>vidIQ demand check: off.</strong> It is never called unless you turn it on, and then it quotes its cost and waits for your yes.</p>
          {warn.map((w) => <p key={w} className="text-sm text-muted m-0">{w}</p>)}
        </section>
        <section className="grid gap-3" aria-label="Candidate topics">
          <h2 className="text-xl m-0">Five candidates</h2>
          <p className="text-muted m-0">Saved batch from {when(BATCH.ranAt)} for {BATCH.channel}, covered: {BATCH.covered.join(', ') || 'nothing'}. It used {BATCH.run.searchesUsed} of {BATCH.run.searchCap} searches and {BATCH.httpModelRequests} model call.</p>
          {changed && <p className="card m-0" role="status">Your channel, niche or covered list differs from this saved batch{stale ? `, and ${stale} candidate${stale === 1 ? ' is' : 's are'} now on your covered list` : ''}. Run a new batch to refresh it.</p>}
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3" role="list" aria-label="Candidates">
            {BATCH.run.candidates.map((c) => { const v = VERDICT[c.strength.verdict]; const isCov = isCovered(c.title, covered)
              return (
                <article key={c.id} role="listitem" className="card grid grid-cols-[minmax(0,1fr)] gap-2 min-w-0" aria-label={`${c.id}: ${c.title}`}>
                  <div className="flex items-center justify-between gap-3"><span className="mono text-sm font-bold bg-surface2 px-2 py-0.5 rounded-md border border-line">{c.id}</span><Chip tone={v.tone}>{v.label}</Chip></div>
                  <h3 className="text-lg m-0 break-words">{c.title}</h3>
                  <p className="m-0">{c.story}</p>
                  <p className="m-0 font-semibold">{c.strength.primary} official document{c.strength.primary === 1 ? '' : 's'} · {c.strength.origins} trusted site{c.strength.origins === 1 ? '' : 's'}</p>
                  <p className="text-sm text-muted m-0">{v.hint} Plus {c.strength.other} other site{c.strength.other === 1 ? '' : 's'} not rated. Found in search results; pages not opened.</p>
                  <p className="text-sm m-0"><span className="font-semibold">Why it may fit (the model's view, not checked):</span> {c.whyFits}</p>
                  {isCov && <p className="text-sm m-0" style={{ color: 'var(--c-warning)' }}>On your covered list now ({isCov}).</p>}
                  <Disclosure label="What the search found" count={c.strength.found.length}>
                    <ul className="m-0 p-0 list-none grid grid-cols-[minmax(0,1fr)] gap-2">{c.strength.found.map((f, i) => <li key={i} className="grid grid-cols-[minmax(0,1fr)] gap-0.5 min-w-0"><span className="rw-mono break-all">{f.host} · {TIER[f.tier] ?? f.tier}</span><span className="text-sm text-muted break-all">{f.title}</span></li>)}</ul>
                  </Disclosure>
                  <Link className="btn accent justify-self-start" to={`/new?topic=${encodeURIComponent(c.title)}`}>Research this topic<ArrowRight size={18} aria-hidden /></Link>
                </article>) })}
          </div>
          <div className="flex gap-2 flex-wrap"><button type="button" className="btn" onClick={() => setSheet('more')}>Give me 5 more</button><button type="button" className="btn quiet" onClick={() => setSheet('none')}>None of these</button></div>
          {BATCH.run.dropped.length > 0 && <Disclosure label="Left out" count={BATCH.run.dropped.length} hint="Covered, duplicate or ranked lower">{BATCH.run.dropped.map((d) => <p key={d.title} className="m-0 break-words"><strong>{d.title}</strong><br /><span className="text-sm text-muted">{d.reason}</span></p>)}</Disclosure>}
        </section>
      </div>
      <Sheet open={sheet !== null} onOpenChange={(o) => !o && setSheet(null)} title={sheet === 'none' ? 'None of these' : 'Give me 5 more'} description="A new batch needs your search and model keys, which the app never holds.">
        <div className="grid gap-3">
          <p className="m-0">{sheet === 'none' ? 'Add what you want to avoid to the covered list above, then run a fresh batch. The titles already shown are excluded automatically.' : 'The titles already shown are excluded automatically.'}</p>
          <p className="m-0">Cost: {est.searches} searches, {est.modelCalls} model call. vidIQ stays off.</p>
          <p className="m-0 font-semibold">Run on your computer, in the core folder:</p>
          <pre className="rw-mono m-0 p-3 rounded-lg bg-surface2 border border-line whitespace-pre-wrap break-all text-sm">{cmd}</pre>
          <p className="text-sm text-muted m-0">Running it from the phone needs the Worker described in SETUP.md (a later step).</p>
        </div>
      </Sheet>
    </Page></>)
}
