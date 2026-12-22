import { useState, type ReactNode } from 'react'
import { AlertTriangle, Check, ChevronDown, CircleDot, Copy, FileWarning, Link2Off, ShieldQuestion, UserRound, Ban } from 'lucide-react'
import { isNeutralRole, TIER_LABEL, type Tier, type Fact, type FactsTable, type Person, type Risk, type Source } from '@core'

export function Chip({ tone, icon, children }: { tone: 'ok' | 'warn' | 'bad' | 'plain'; icon?: ReactNode; children: ReactNode }) {
  return <span className={`chip chip-${tone}`}>{icon}{children}</span>
}
export const StatusChip = ({ s, groups }: { s: Fact['status']; groups?: number }) =>
  s === 'confirmed' ? <Chip tone="ok" icon={<Check size={14} strokeWidth={3} aria-hidden />}>Confirmed{groups ? ` · ${groups} sources` : ''}</Chip>
  : s === 'single_source' ? <Chip tone="warn" icon={<CircleDot size={14} aria-hidden />}>One source</Chip>
  : s === 'disputed' ? <Chip tone="bad" icon={<AlertTriangle size={14} aria-hidden />}>Disputed</Chip>
  : s === 'low_quality' ? <Chip tone="bad" icon={<Ban size={14} aria-hidden />}>Low quality only</Chip>
  : <Chip tone="bad" icon={<ShieldQuestion size={14} aria-hidden />}>Unverified</Chip>
export const TierChip = ({ tier }: { tier: Tier }) => <Chip tone={tier === 'low' ? 'bad' : tier === 'primary' || tier === 'major' ? 'ok' : 'plain'}>{TIER_LABEL[tier]}</Chip>

export function Disclosure({ label, count, defaultOpen, children, tone }: { label: string; count?: number; defaultOpen?: boolean; children: ReactNode; tone?: 'warn' }) {
  const [open, setOpen] = useState(!!defaultOpen)
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`disclosure ${tone === 'warn' ? 'disclosure-warn' : ''}`}>
        <span className="font-display font-bold text-lg flex-1 text-left">{label}</span>
        {count != null && <span className="mono text-sm">{count}</span>}
        <ChevronDown size={20} aria-hidden className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="grid grid-cols-[minmax(0,1fr)] gap-3">{children}</div>}
    </section>
  )
}

/** Wraps each anchor (number/date/name) that sits in the quote, so you can see what the check matched. */
function Highlight({ text, anchors }: { text: string; anchors: string[] }) {
  const hits = anchors.map((a) => ({ a, i: text.toLowerCase().indexOf(a.toLowerCase()) })).filter((x) => x.i >= 0).sort((p, q) => p.i - q.i)
  const out: ReactNode[] = []; let pos = 0
  hits.forEach(({ a, i }, k) => { if (i < pos) return; out.push(text.slice(pos, i), <mark key={k} className="anchor">{text.slice(i, i + a.length)}</mark>); pos = i + a.length })
  out.push(text.slice(pos)); return <>{out}</>
}
const host = (u: string) => { try { const x = new URL(u); return x.host + x.pathname } catch { return u } }

export function FactCard({ fact, onOpen }: { fact: Fact; onOpen?: () => void }) {
  const [open, setOpen] = useState(false); const groups = new Set(fact.support.filter((s) => s.counts).map((s) => s.group)).size
  return (
    <article className="card p-4 grid gap-3" aria-label={`${fact.id}: ${fact.claim}`}>
      <div className="flex items-start justify-between gap-3"><span className="mono text-sm font-bold bg-surface2 px-2 py-0.5 rounded-md border border-line">{fact.id}</span><span className="flex gap-1.5 flex-wrap justify-end"><StatusChip s={fact.status} groups={fact.status === 'confirmed' ? groups : undefined} /><TierChip tier={fact.tier} /></span></div>
      <p className="font-semibold text-[1.0625rem] leading-snug">{fact.claim}</p>
      <blockquote className="quote"><Highlight text={fact.quote} anchors={fact.anchors} /></blockquote>
      <p className="mono text-sm text-muted break-words">Quote from {fact.reportedBy}<br />{host(fact.url)}</p>
      {fact.issues.map((m) => <p key={m} className="flex gap-2 text-sm" style={{ color: 'var(--c-warning)' }}><FileWarning size={16} className="mt-0.5 shrink-0" aria-hidden />{m}</p>)}
      <div className="flex gap-2 flex-wrap">
        <button type="button" className="btn quiet !min-h-11 !text-sm" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'} {fact.support.length} page{fact.support.length === 1 ? '' : 's'} that state it</button>
        {onOpen && <button type="button" className="btn quiet !min-h-11 !text-sm" onClick={onOpen}>Details</button>}
      </div>
      {open && <ul className="m-0 p-0 list-none grid gap-1.5">{fact.support.map((s) => <li key={s.sourceId} className="mono text-sm break-words flex gap-2"><span className="chip chip-plain shrink-0">{s.counts ? `origin ${s.group}` : 'not counted'}</span><span>{host(s.url)} · {TIER_LABEL[s.tier]}</span></li>)}</ul>}
    </article>
  )
}

const RISK_ICON: Record<Risk['kind'], ReactNode> = {
  disputed: <AlertTriangle size={18} aria-hidden />, missing_source: <Link2Off size={18} aria-hidden />, unverified: <ShieldQuestion size={18} aria-hidden />, single_source: <CircleDot size={18} aria-hidden />,
  low_quality: <Ban size={18} aria-hidden />, syndicated: <Copy size={18} aria-hidden />, thin_page: <FileWarning size={18} aria-hidden />, rejected_claims: <Ban size={18} aria-hidden />, fixture: <AlertTriangle size={18} aria-hidden />,
}
const RISK_LABEL: Record<Risk['kind'], string> = { disputed: 'Sources disagree', missing_source: 'Missing source', unverified: 'Unverified', low_quality: 'Low quality', single_source: 'One source only', syndicated: 'Same origin', thin_page: 'Thin page', rejected_claims: 'Rejected by the check', fixture: 'Fixture' }

export function WhatCouldBeWrong({ table }: { table: FactsTable }) {
  const risks = table.risks.filter((r) => r.kind !== 'fixture')
  return (
    <Disclosure label="What could be wrong" count={risks.length} defaultOpen tone="warn">
      {table.disputes.map((d) => (
        <div key={d.topic} className="card p-4 grid gap-3" style={{ borderColor: 'var(--c-warning)' }}>
          <p className="flex items-center gap-2 font-semibold"><AlertTriangle size={18} aria-hidden style={{ color: 'var(--c-warning)' }} />Sources disagree: {d.topic}</p>
          <div className="grid gap-2 sm:grid-cols-2">{d.values.map((v) => <div key={v.url + v.display} className="grid gap-1"><p className="font-semibold">{v.display}</p><blockquote className="quote"><Highlight text={v.quote} anchors={v.anchors} /></blockquote><p className="mono text-sm text-muted break-words">{v.sources.map((x) => `${x.domain} (${TIER_LABEL[x.tier]})`).join(', ')}</p></div>)}</div>
          <p className="text-sm text-muted">Nothing here picks a winner. The script may only say the sources differ and give both figures, or leave the number out.</p>
        </div>
      ))}
      <ul className="m-0 p-0 list-none grid grid-cols-[minmax(0,1fr)] gap-2">
        {risks.filter((r) => r.kind !== 'disputed').map((r, i) => (
          <li key={i} className="risk-row"><span className="shrink-0 mt-0.5" style={{ color: r.kind === 'unverified' || r.kind === 'missing_source' ? 'var(--c-error)' : 'var(--c-warning)' }}>{RISK_ICON[r.kind]}</span>
            <span className="min-w-0"><span className="label-caps block mb-1">{RISK_LABEL[r.kind]}</span><span className="break-words">{r.message}</span></span></li>))}
      </ul>
      {!risks.length && <p className="text-muted">The check found nothing to warn about. That is not proof the facts are right.</p>}
    </Disclosure>
  )
}

export const LegalChip = ({ p }: { p: Person }) => isNeutralRole(p.role) ? <Chip tone="plain">{p.role}: not accused</Chip> : p.legalStatus === 'convicted' ? <Chip tone="ok" icon={<Check size={14} strokeWidth={3} aria-hidden />}>Convicted (stated in record)</Chip>
  : p.legalStatus === 'acquitted' ? <Chip tone="plain">Acquitted</Chip> : <Chip tone="warn" icon={<UserRound size={14} aria-hidden />}>{p.legalStatus === 'charged' ? 'Charged' : 'Not convicted'} · say "alleged"</Chip>

export function People({ people }: { people: Person[] }) {
  return (
    <Disclosure label="People named" count={people.length} defaultOpen>
      {people.map((p) => (
        <article key={p.name} className="card p-4 grid gap-2"><div className="flex items-start justify-between gap-3"><p className="font-semibold">{p.name} <span className="text-muted font-normal">· {p.role}</span></p></div>
          <LegalChip p={p} /><blockquote className="quote">{p.quote}</blockquote></article>))}
      <p className="text-sm text-muted">Legal status comes only from the quote. "Convicted" is never taken from the model's say-so.</p>
    </Disclosure>
  )
}

export function Sources({ sources, failures }: { sources: Source[]; failures: FactsTable['fetchFailures'] }) {
  return (
    <Disclosure label="Pages read" count={sources.length}>
      <ul className="m-0 p-0 list-none grid grid-cols-[minmax(0,1fr)] gap-2">
        {sources.map((s) => (
          <li key={s.id} className="risk-row"><span className="mono text-sm font-bold shrink-0">{s.id}</span>
            <span className="min-w-0 grid gap-1"><span className="mono text-sm break-words">{host(s.url)}</span>
              <span className="flex gap-1.5 flex-wrap"><Chip tone="plain">origin {s.group}</Chip>{s.kind === 'snippet' && <Chip tone="bad">snippet only</Chip>}{s.thin && <Chip tone="warn">very short</Chip>}</span></span></li>))}
        {failures.map((f) => <li key={f.url} className="risk-row"><Link2Off size={18} className="shrink-0 mt-0.5" style={{ color: 'var(--c-error)' }} aria-hidden /><span className="min-w-0"><span className="mono text-sm break-words block">{host(f.url)}</span><span className="text-sm text-muted">Could not be fetched, so nothing from it is used.</span></span></li>)}
      </ul>
    </Disclosure>
  )
}

export function RejectedClaims({ table }: { table: FactsTable }) {
  if (!table.rejected.length) return null
  return (
    <Disclosure label="Claims the check rejected" count={table.rejected.length}>
      <p className="text-muted text-sm">The model proposed these, but the quote or numbers were not in the fetched page. They are kept here so you can see what was thrown out.</p>
      {table.rejected.map((r, i) => <div key={i} className="risk-row"><Ban size={18} className="shrink-0 mt-0.5" style={{ color: 'var(--c-error)' }} aria-hidden /><span className="min-w-0"><span className="block font-semibold">{r.claim}</span><span className="text-sm text-muted">{r.reason}</span></span></div>)}
    </Disclosure>
  )
}
