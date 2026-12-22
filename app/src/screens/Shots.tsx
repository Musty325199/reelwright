import { useEffect, useMemo, useState } from 'react'
import { Check, CheckCircle2, ImageOff, Lock, Palette, Repeat, Upload } from 'lucide-react'
import type { Candidate, ShotEntry, ShotPlan } from '@core'
import { Header, Page } from '../components/Shell'
import { Sheet } from '../components/controls'
import { Chip } from '../components/Facts'
import { StageNav } from './Research'
import plan from '../data/test20-shots.json'

/** The shot review screen. Shows the plan the render runner made (same file the cloud render reads), lets you swap or lock each shot, and exports the confirmed file. */
const PLAN = plan as unknown as ShotPlan
const JOB = 'test20'
type Pick = { type: 'candidate'; id: string } | { type: 'card' } | { type: 'upload' }
interface State { choice: Record<number, Pick>; locked: Record<number, boolean> }
const KEY = `rw.shots.${JOB}.v1`
const initial = (): State => { try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (s?.choice) return s } catch { /* fresh */ } return { choice: Object.fromEntries(PLAN.entries.map((e) => [e.sentence, e.choice as Pick])), locked: {} } }
const src = (id: string) => ({ pixabay: 'Pixabay', commons: 'Wikimedia Commons', openverse: 'Openverse' } as Record<string, string>)[id.split(':')[0]] ?? id.split(':')[0]
const thumbUrl = (c: Candidate) => c.thumbFile ? `${import.meta.env.BASE_URL}shots/${JOB}/${c.thumbFile.replace('thumbs/', '')}` : null
const cardName = (e: ShotEntry) => ({ title: 'Title card', document: 'Document card', quote: 'Quote card', counter: 'Number card', drawn: 'Drawn scene', clip_slot: 'Clip slot' } as Record<string, string>)[e.fallback] ?? 'Card'

function Thumb({ e, pick }: { e: ShotEntry; pick: Pick }) {
  if (pick.type === 'candidate') { const c = e.candidates.find((x) => x.id === pick.id); const u = c && thumbUrl(c); return <div className="shot-thumb" data-kind="stock">{u ? <img src={u} alt={`Preview: ${c?.title ?? 'stock file'}`} /> : <ImageOff size={22} aria-label="No preview" />}</div> }
  if (pick.type === 'upload') return <div className="shot-thumb" data-kind="card"><span><Upload size={22} className="mx-auto mb-1" aria-hidden />Your upload</span></div>
  return <div className="shot-thumb" data-kind="card"><span><Palette size={22} className="mx-auto mb-1" aria-hidden />{cardName(e)}</span></div>
}

export default function Shots() {
  const [st, setSt] = useState<State>(initial); const [swap, setSwap] = useState<ShotEntry | null>(null)
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(st)) }, [st])
  const entries = PLAN.entries
  const weakOf = (e: ShotEntry, p: Pick) => { if (p.type !== 'candidate') return p.type === 'card' && e.mode === 'stock' ? 'No stock passed the check, so a card is used' : null; const c = e.candidates.find((x) => x.id === p.id); return c && e.intent.setting.length && !c.matched.some((m) => e.intent.setting.includes(m)) ? `Does not show the setting (${e.intent.setting.join(', ')})` : null }
  const nLocked = entries.filter((e) => st.locked[e.sentence]).length; const all = nLocked === entries.length
  const kinds = useMemo(() => { let stock = 0, card = 0, up = 0, weak = 0; for (const e of entries) { const p = st.choice[e.sentence]; if (p.type === 'candidate') stock++; else if (p.type === 'upload') up++; else card++; if (weakOf(e, p)) weak++ } return { stock, card, up, weak } }, [st]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (n: number, p: Pick) => setSt((s) => ({ choice: { ...s.choice, [n]: p }, locked: { ...s.locked, [n]: false } }))
  const lock = (n: number, v: boolean) => setSt((s) => ({ ...s, locked: { ...s.locked, [n]: v } }))
  const lockAll = () => setSt((s) => ({ ...s, locked: Object.fromEntries(entries.map((e) => [e.sentence, true])) }))
  const exportFile = () => {
    const out: ShotPlan = { ...PLAN, entries: entries.map((e) => ({ ...e, choice: st.choice[e.sentence], locked: !!st.locked[e.sentence] })) }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' })); a.download = 'shots.json'; a.click()
  }
  const state = all ? 'ready' : 'attention'
  return (
    <><Header kicker="Pipeline test (20 s)" title="Shots" back="/" /><Page>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 max-w-3xl">
        <StageNav qs="" />
        <div className="fixture-banner" role="note"><p className="m-0 text-[0.9375rem]"><b>Practice job.</b> The 20-second pipeline test: invented narration, real licensed Pixabay files. A real render uses only shots you lock here.</p></div>
        <section className="summary" data-state={state} role="status" aria-label="Shot review summary">
          <h2>{all ? <><CheckCircle2 size={28} className="text-success" aria-hidden />All shots confirmed</> : `${nLocked} of ${entries.length} shots confirmed`}</h2>
          <p className="m-0">{kinds.stock} stock {kinds.stock === 1 ? 'file' : 'files'}, {kinds.card} {kinds.card === 1 ? 'card' : 'cards'}, {kinds.up} upload {kinds.up === 1 ? 'slot' : 'slots'}.{kinds.weak ? ` ${kinds.weak} ${kinds.weak === 1 ? 'shot is' : 'shots are'} weak: look at ${kinds.weak === 1 ? 'it' : 'them'} first.` : ''}</p>
        </section>
        <ol className="m-0 p-0 list-none grid gap-3" aria-label="Shots, one per sentence">
          {entries.map((e) => { const p = st.choice[e.sentence]; const c = p.type === 'candidate' ? e.candidates.find((x) => x.id === p.id) : undefined; const weak = weakOf(e, p); const locked = !!st.locked[e.sentence]
            const label = p.type === 'candidate' ? `${c?.kind === 'video' ? 'Stock video' : 'Stock photo'} · ${src(p.id)}` : p.type === 'upload' ? 'Your upload slot' : cardName(e)
            const why = p.type === 'candidate' ? `Query "${c?.query}"; matches ${c?.matched.join(', ')}.` : p.type === 'upload' ? (e.slot ? 'The slot for your clip. Nothing uploaded yet: a labelled placeholder shows.' : 'You chose your upload for this sentence.') : (e.mode === 'stock' ? e.why : e.intent.why)
            return (
              <li key={e.sentence} className="shot-card" data-locked={locked}>
                <Thumb e={e} pick={p} />
                <div className="grid gap-1.5 min-w-0">
                  <p className="shot-text"><span className="rw-mono text-muted">{e.sentence + 1}</span> {e.text}</p>
                  <p className="m-0 font-semibold text-[0.9375rem]">{label}</p>
                  {c && <p className="shot-src">{c.license}{c.creator ? ` · ${c.creator}` : ''}</p>}
                  <p className="shot-src">{why}</p>
                  {weak && <div><Chip tone="warn">Weak: {weak}</Chip></div>}
                  <div className="shot-actions">
                    <button type="button" className="btn quiet" onClick={() => setSwap(e)} disabled={locked && false}><Repeat size={18} aria-hidden />Swap</button>
                    <button type="button" className={`btn ${locked ? 'quiet' : 'accent'}`} aria-pressed={locked} onClick={() => lock(e.sentence, !locked)}>{locked ? <><Check size={18} aria-hidden />Locked</> : <><Lock size={18} aria-hidden />Lock</>}</button>
                  </div>
                </div>
              </li>) })}
        </ol>
        <div className={`action-bar ${all ? 'approved-bar' : ''}`}>
          {all ? (<><p className="m-0 text-sm text-muted text-center">Every shot is locked. A real render uses only these.</p><button type="button" className="btn accent w-full" onClick={exportFile}>Export confirmed shots.json</button></>)
            : (<button type="button" className="btn accent w-full" onClick={lockAll}>Lock all {entries.length - nLocked} remaining shots</button>)}
        </div>
      </div>
      <Sheet open={!!swap} onOpenChange={(o) => !o && setSwap(null)} title={swap ? `Swap shot for sentence ${swap.sentence + 1}` : 'Swap'} description={swap?.text}>
        {swap && (() => { const cur = st.choice[swap.sentence]; const alts = swap.candidates.filter((c) => !(cur.type === 'candidate' && cur.id === c.id)).slice(0, 3)
          const pick = (p: Pick) => { set(swap.sentence, p); setSwap(null) }
          return (<div className="grid gap-3">
            {alts.length === 0 && <p className="m-0 text-muted">No other stock file passed the relevance check for this sentence.</p>}
            {alts.map((c) => <button key={c.id} type="button" className="shot-opt" onClick={() => pick({ type: 'candidate', id: c.id })}>
              <div className="shot-thumb" data-kind="stock">{thumbUrl(c) ? <img src={thumbUrl(c)!} alt="" /> : <ImageOff size={20} aria-hidden />}</div>
              <span className="grid gap-0.5 min-w-0"><b className="text-[0.9375rem]">{c.kind === 'video' ? 'Stock video' : 'Stock photo'} · {src(c.id)}</b><span className="shot-src">{[...new Set([...(c.title ?? '').split(','), ...(c.tags ?? [])].map((t) => t.trim()).filter(Boolean))].slice(0, 5).join(', ')}</span><span className="shot-src">{c.license}{c.creator ? ` · ${c.creator}` : ''}</span><span className="shot-src">Matches {c.matched.join(', ')}</span></span></button>)}
            <button type="button" className="shot-opt" onClick={() => pick({ type: 'card' })}><div className="shot-thumb" data-kind="card"><Palette size={20} aria-hidden /></div><span className="grid gap-0.5"><b className="text-[0.9375rem]">Use a drawn card</b><span className="shot-src">A labelled card, no stock file.</span></span></button>
            <button type="button" className="shot-opt" onClick={() => pick({ type: 'upload' })}><div className="shot-thumb" data-kind="card"><Upload size={20} aria-hidden /></div><span className="grid gap-0.5"><b className="text-[0.9375rem]">Use my upload</b><span className="shot-src">Plays your clip or image here. Until one is uploaded, a placeholder shows.</span></span></button>
          </div>) })()}
      </Sheet>
    </Page></>
  )
}
