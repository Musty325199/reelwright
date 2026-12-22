import { useState, type ReactNode } from 'react'
import { AlertTriangle, Check, ChevronDown, FileCheck2, CircleDot, Copy, FileWarning, Link2Off, ShieldQuestion, UserRound, Ban } from 'lucide-react'
import { isNeutralRole, disputeSides, type Fact, type FactsTable, type Person, type Risk, type Source } from '@core'
import { LEGEND, PLAIN_TIER } from '../lib/plain'

export function Chip({ tone, icon, children }: { tone: 'ok' | 'warn' | 'bad' | 'plain' | 'doc'; icon?: ReactNode; children: ReactNode }) {
  return <span className={`chip chip-${tone}`}>{icon}{children}</span>
}
/** Plain labels: Confirmed, One source, Sources disagree, Not usable. */
export const StatusChip = ({ s, groups }: { s: Fact['status']; groups?: number }) =>
  s === 'confirmed' ? <Chip tone="ok" icon={<Check size={14} strokeWidth={3} aria-hidden />}>Confirmed{groups ? ` · ${groups} sources` : ''}</Chip>
  : s === 'primary_document' ? <Chip tone="doc" icon={<FileCheck2 size={14} aria-hidden />}>Official document</Chip>
  : s === 'single_source' ? <Chip tone="warn" icon={<CircleDot size={14} aria-hidden />}>One source</Chip>
  : s === 'disputed' ? <Chip tone="bad" icon={<AlertTriangle size={14} aria-hidden />}>Sources disagree</Chip>
  : <Chip tone="bad" icon={s === 'low_quality' ? <Ban size={14} aria-hidden /> : <ShieldQuestion size={14} aria-hidden />}>Not usable</Chip>
export const TierChip = ({ tier }: { tier: Source['tier'] }) => <Chip tone={tier === 'low' ? 'bad' : tier === 'primary' || tier === 'major' ? 'ok' : 'plain'}>{PLAIN_TIER[tier]}</Chip>
/** Internal words never reach the main view. */
export const plainMsg = (m: string) => m.replace(/\bunverified\b/gi, 'not usable').replace(/\bone origin\b/gi, 'one source').replace(/\borigins?\b/gi, 'source').replace(/\bsingle[- ]source\b/gi, 'one-source').replace(/\bfixture\b/gi, 'practice')

export function Disclosure({ label, count, defaultOpen, children, tone, hint }: { label: string; count?: number; defaultOpen?: boolean; children: ReactNode; tone?: 'warn'; hint?: string }) {
  const [open, setOpen] = useState(!!defaultOpen)
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`disclosure ${tone === 'warn' ? 'disclosure-warn' : ''}`}>
        <span className="flex-1 text-left min-w-0"><span className="font-display font-bold text-lg block">{label}</span>{hint && <span className="text-sm text-muted block font-normal">{hint}</span>}</span>
        {count != null && <span className="mono text-sm">{count}</span>}
        <ChevronDown size={20} aria-hidden className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="grid grid-cols-[minmax(0,1fr)] gap-3">{children}</div>}
    </section>
  )
}

/** The one short legend: what each label means. */
export function Legend() {
  return (
    <div className="card p-4 grid gap-3" role="note" aria-label="What the labels mean">
      {LEGEND.map((l) => <div key={l.label} className="legend-row"><span className="font-semibold">{l.label}</span><span className="text-muted">{l.text}</span></div>)}
    </div>
  )
}

/** Wraps each anchor (number/date/name) that sits in the quote, so you can see what the check matched. */
function Highlight({ text, anchors }: { text: string; anchors: string[] }) {
  const hits = anchors.map((a) => ({ a, i: text.toLowerCase().indexOf(a.toLowerCase()) })).filter((x) => x.i >= 0).sort((p, q) => p.i - q.i)
  const out: ReactNode[] = []; let pos = 0
  hits.forEach(({ a, i }, k) => { if (i < pos) return; out.push(text.slice(pos, i), <mark key={k} className="anchor">{text.slice(i, i + a.length)}</mark>); pos = i + a.length })
  out.push(text.slice(pos)); return <>{out}</>
}
const host = (u: string) => { try { const x = new URL(u); return x.host.replace(/^www\./, '') + (x.pathname === '/' ? '' : x.pathname) } catch { return u } }
const siteOf = (u: string) => { try { return new URL(u).host.replace(/^www\./, '') } catch { return u } }

/** One fact: the claim in large text, a plain status, and the evidence behind one tap. */
const DOC_LABEL = { company_filing: "Company's own filing", agency: 'Agency document', court_outcome: 'Court outcome' } as const
export function FactCard({ fact, onOpen }: { fact: Fact; onOpen?: () => void }) {
  const [open, setOpen] = useState(false); const groups = new Set(fact.support.filter((s) => s.counts).map((s) => s.group)).size
  const by = fact.reportedBy === 'reports' ? siteOf(fact.url) : fact.reportedBy
  return (
    <article className="card fact-row min-w-0" aria-label={`${fact.id}: ${fact.claim}`}>
      <div className="flex items-center justify-between gap-3"><span className="mono text-sm font-bold bg-surface2 px-2 py-0.5 rounded-md border border-line">{fact.id}</span><span className="flex gap-1.5 flex-wrap justify-end">{fact.metadata ? <Chip tone="plain">Metadata</Chip> : <StatusChip s={fact.status} groups={fact.status === 'confirmed' ? groups : undefined} />}</span></div>
      <p className="claim">{fact.claim}</p>
      {fact.issues.slice(0, 1).map((m) => <p key={m} className="flex gap-2 text-[0.9375rem] m-0" style={{ color: 'var(--c-warning)' }}><FileWarning size={18} className="mt-0.5 shrink-0" aria-hidden /><span>{plainMsg(m)}</span></p>)}
      <button type="button" className="btn quiet !min-h-11 !text-[0.9375rem] justify-self-start" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide the evidence' : 'Show the evidence'}</button>
      {open && <div className="grid gap-3">
        <blockquote className="quote"><Highlight text={fact.quote} anchors={fact.anchors} /></blockquote>
        <p className="rw-mono text-muted break-all m-0">From {by}<br />{host(fact.url)}</p>
        <div className="flex gap-2 flex-wrap"><TierChip tier={fact.tier} />{fact.docKind && <Chip tone="plain">{DOC_LABEL[fact.docKind]}</Chip>}{(fact.docAllegation || fact.allegation) && <Chip tone="warn">Allegation</Chip>}</div>
        {fact.speakAs && <p className="m-0"><span className="font-semibold">How the script says it:</span> {fact.speakAs}{fact.docDate && fact.docKind === 'court_outcome' ? ` (${fact.docDate})` : ''}{fact.pendingSentence ? ', not yet sentenced' : ''}</p>}
        {fact.issues.slice(1).map((m) => <p key={m} className="flex gap-2 text-sm m-0" style={{ color: 'var(--c-warning)' }}><FileWarning size={16} className="mt-0.5 shrink-0" aria-hidden />{plainMsg(m)}</p>)}
        <p className="font-semibold m-0">{fact.support.length} page{fact.support.length === 1 ? '' : 's'} state it</p>
        <ul className="m-0 p-0 list-none grid gap-1.5">{fact.support.map((s) => <li key={s.sourceId} className="rw-mono break-all min-w-0 flex gap-2 flex-wrap items-baseline"><span className={`chip ${s.counts ? 'chip-plain' : 'chip-bad'} shrink-0`}>{s.counts ? 'counted' : 'not counted'}</span><span>{host(s.url)} · {PLAIN_TIER[s.tier]}</span></li>)}</ul>
        {onOpen && <button type="button" className="btn quiet !min-h-11 !text-sm justify-self-start" onClick={onOpen}>Open full detail</button>}
      </div>}
    </article>
  )
}

const RISK_ICON: Record<Risk['kind'], ReactNode> = {
  disputed: <AlertTriangle size={18} aria-hidden />, missing_source: <Link2Off size={18} aria-hidden />, unverified: <ShieldQuestion size={18} aria-hidden />, single_source: <CircleDot size={18} aria-hidden />,
  low_quality: <Ban size={18} aria-hidden />, syndicated: <Copy size={18} aria-hidden />, thin_page: <FileWarning size={18} aria-hidden />, rejected_claims: <Ban size={18} aria-hidden />, fixture: <AlertTriangle size={18} aria-hidden />,
}
const RISK_LABEL: Record<Risk['kind'], string> = { disputed: 'Sources disagree', missing_source: 'Missing source', unverified: 'Not usable', low_quality: 'Weak sources only', single_source: 'One source only', syndicated: 'Copies count once', thin_page: 'Very short page', rejected_claims: 'Thrown out by the check', fixture: 'Practice data' }

export function WhatCouldBeWrong({ table }: { table: FactsTable }) {
  const risks = table.risks.filter((r) => r.kind !== 'fixture' && r.kind !== 'disputed' && r.kind !== 'single_source')
  const disputes = table.disputes.filter((d) => d.blocking !== false)
  return (
    <Disclosure label="Where sources disagree and what could be wrong" count={disputes.length + risks.length} hint="Tap to see each conflict side by side" tone="warn">
      {disputes.map((d) => (
        <div key={d.topic} className="card p-4 grid gap-3" style={{ borderColor: 'var(--c-warning)' }}>
          <p className="flex items-center gap-2 font-semibold m-0"><AlertTriangle size={18} aria-hidden style={{ color: 'var(--c-warning)' }} />{d.topic.replace(/^./, (c) => c.toUpperCase())}</p>
          <div className="grid gap-3">{disputeSides(d).map(({ side, name }) => <div key={side.display + side.url} className="grid gap-1"><p className="font-semibold m-0 text-lg">{side.display} <span className="text-muted font-normal text-base">· {name === 'one report' || name === 'another report' ? 'other sites' : name}</span></p><blockquote className="quote"><Highlight text={side.quote} anchors={side.anchors} /></blockquote><p className="rw-mono text-muted break-words m-0">{[...new Set(side.sources.map((x) => x.domain))].join(', ')}</p></div>)}</div>
          {d.values.length > 2 && <p className="text-sm text-muted m-0">{d.values.length - 2} more figure{d.values.length - 2 === 1 ? '' : 's'} from other pages are in the facts table. The script names two.</p>}
          <p className="text-sm text-muted m-0">Nothing here picks a winner. The script may only say the sources differ and give those two figures, or leave the number out.</p>
        </div>
      ))}
      <ul className="m-0 p-0 list-none grid grid-cols-[minmax(0,1fr)] gap-2">
        {risks.map((r, i) => (
          <li key={i} className="risk-row"><span className="shrink-0 mt-0.5" style={{ color: r.kind === 'unverified' || r.kind === 'missing_source' ? 'var(--c-error)' : 'var(--c-warning)' }}>{RISK_ICON[r.kind]}</span>
            <span className="min-w-0"><span className="label-caps block mb-1">{RISK_LABEL[r.kind]}</span><span className="break-words">{plainMsg(r.message)}</span></span></li>))}
      </ul>
      {!disputes.length && !risks.length && <p className="text-muted">The check found nothing to warn about. That is not proof the facts are right.</p>}
    </Disclosure>
  )
}

export const LegalChip = ({ p }: { p: Person }) => isNeutralRole(p.role) ? <Chip tone="plain">{p.role}: not accused</Chip> : p.legalStatus === 'convicted' ? <Chip tone="ok" icon={<Check size={14} strokeWidth={3} aria-hidden />}>{p.statusText ? p.statusText.replace(/^./, (c) => c.toUpperCase()) : 'Convicted (stated in the record)'}</Chip>
  : p.legalStatus === 'acquitted' ? <Chip tone="plain">Acquitted</Chip> : <Chip tone="warn" icon={<UserRound size={14} aria-hidden />}>{p.legalStatus === 'charged' ? 'Charged' : 'Not convicted'} · say "alleged"</Chip>

export function People({ people }: { people: Person[] }) {
  return (
    <Disclosure label="People named" count={people.length} hint="Their legal status, from the quote only">
      {people.map((p) => (
        <article key={p.name} className="card p-4 grid grid-cols-[minmax(0,1fr)] gap-2"><p className="font-semibold m-0">{p.name} <span className="text-muted font-normal">· {p.role}</span></p>
          <LegalChip p={p} />{p.statusText && p.legalStatus !== 'convicted' && <p className="text-sm m-0">{p.statusText.replace(/^./, (c) => c.toUpperCase())}</p>}{p.aliases && p.aliases.length > 0 && <p className="text-sm text-muted m-0">Also written: {p.aliases.join(', ')}</p>}
          <blockquote className="quote">{p.quote}</blockquote>
          {p.sourceUrl && <p className="text-sm text-muted m-0 break-all">Source: {host(p.sourceUrl)}{p.statusDate ? ` · ${p.statusDate}` : ''}</p>}
          {p.history && p.history.length > 1 && <ul className="m-0 p-0 list-none grid gap-1.5" aria-label="All status lines found">{p.history.slice(0, 5).map((h, i) => <li key={i} className="text-sm text-muted break-words"><b>{h.kind}</b> · {h.tier} · {host(h.url)} · {h.date ?? 'no date'}: “{h.sentence.slice(0, 90)}…”</li>)}</ul>}</article>))}
      <p className="text-sm text-muted m-0">"Convicted" is shown only when the quote says so, never on a model's say-so.</p>
    </Disclosure>
  )
}

export function Sources({ sources, failures }: { sources: Source[]; failures: FactsTable['fetchFailures'] }) {
  return (
    <Disclosure label="Pages read" count={sources.length} hint="Every page the facts came from">
      <ul className="m-0 p-0 list-none grid grid-cols-[minmax(0,1fr)] gap-2">
        {sources.map((s) => (
          <li key={s.id} className="risk-row"><span className="min-w-0 grid gap-1.5"><span className="rw-mono break-words">{host(s.url)}</span>
            <span className="flex gap-1.5 flex-wrap"><TierChip tier={s.tier} />{s.wiki && <Chip tone="plain">copy of Wikipedia</Chip>}{s.kind === 'snippet' && <Chip tone="bad">search snippet only</Chip>}{s.thin && <Chip tone="warn">very short</Chip>}{s.loose && <Chip tone="warn">loosely related</Chip>}{!s.counts && <Chip tone="bad">not counted</Chip>}</span></span></li>))}
        {failures.map((f) => <li key={f.url} className="risk-row"><Link2Off size={18} className="shrink-0 mt-0.5" style={{ color: 'var(--c-error)' }} aria-hidden /><span className="min-w-0"><span className="rw-mono break-words block">{host(f.url)}</span><span className="text-sm text-muted">Could not be opened, so nothing from it is used.</span></span></li>)}
      </ul>
    </Disclosure>
  )
}

export function RejectedClaims({ table }: { table: FactsTable }) {
  if (!table.rejected.length) return null
  return (
    <Disclosure label="Claims the check threw out" count={table.rejected.length} hint="The model proposed them; the page did not back them">
      {table.rejected.map((r, i) => <div key={i} className="risk-row"><Ban size={18} className="shrink-0 mt-0.5" style={{ color: 'var(--c-error)' }} aria-hidden /><span className="min-w-0"><span className="block font-semibold">{r.claim}</span><span className="text-sm text-muted">{plainMsg(r.reason)}</span></span></div>)}
    </Disclosure>
  )
}
