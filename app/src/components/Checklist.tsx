import { Check, Hand, X, Circle } from 'lucide-react'
import type { Step } from '../lib/types'

const fmt = (s?: number) => (s == null ? '' : s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`)

function Glyph({ s }: { s: Step }) {
  const base = 'grid place-items-center size-8 rounded-full border-2 bg-surface z-[1]'
  if (s.state === 'done') return <span className={base} style={{ borderColor: 'var(--c-success)' }}><Check size={16} className="text-success" aria-hidden /></span>
  if (s.state === 'failed') return <span className={base} style={{ borderColor: 'var(--c-error)' }}><X size={16} className="text-error" aria-hidden /></span>
  if (s.state === 'waiting') return <span className={base} style={{ borderColor: 'var(--c-warning)', background: 'var(--c-tape)' }}><Hand size={16} style={{ color: 'var(--c-ink)' }} aria-hidden /></span>
  if (s.state === 'running') return <span className={`${base} running-dot`} style={{ borderColor: 'var(--c-accent)' }}><span className="size-2.5 rounded-full bg-accent" /></span>
  return <span className={base} style={{ borderColor: 'var(--c-line-strong)' }}><Circle size={8} className="text-muted" aria-hidden /></span>
}
const WORD: Record<Step['state'], string> = { pending: 'Pending', running: 'Running', done: 'Done', failed: 'Failed', waiting: 'Needs you' }

export function Checklist({ steps }: { steps: Step[] }) {
  const done = steps.filter((s) => s.state === 'done').length
  return (
    <section aria-label="Job progress">
      <p className="label-caps mb-3" role="status" aria-live="polite">{done} of {steps.length} steps done</p>
      <ol className="relative m-0 p-0 list-none grid gap-0">
        <span aria-hidden className="absolute left-4 top-4 bottom-4 w-0.5 -translate-x-1/2" style={{ background: 'repeating-linear-gradient(to bottom, var(--c-line-strong) 0 6px, transparent 6px 10px)' }} />
        {steps.map((s) => (
          <li key={s.id} className="relative grid grid-cols-[32px_1fr] gap-3 py-2.5">
            <Glyph s={s} />
            <div className="min-w-0">
              <div className="flex items-baseline justify-between gap-2">
                <span className={`font-semibold ${s.state === 'pending' ? 'text-muted' : ''}`}>{s.title}</span>
                <span className="mono text-sm text-muted shrink-0">{s.state === 'running' && s.percent != null ? `${s.percent}%` : fmt(s.seconds)}</span>
              </div>
              <p className="label-caps mt-1" style={{ color: s.state === 'failed' ? 'var(--c-error)' : s.state === 'waiting' ? 'var(--c-warning)' : undefined }}>{WORD[s.state]}</p>
              {s.provider && (
                <p className="mono text-sm mt-1 break-words">
                  {s.fellBackFrom && <><s className="text-muted">{s.fellBackFrom}</s> → </>}{s.provider}
                  {s.fallbackReason && <span className="text-muted"> · {s.fallbackReason}</span>}
                </p>
              )}
              {s.state === 'running' && s.percent != null && (
                <div role="progressbar" aria-valuenow={s.percent} aria-valuemin={0} aria-valuemax={100} aria-label={`${s.title} progress`} className="mt-2 h-2 rounded-full bg-surface2 overflow-hidden"><div className="h-full bg-accent" style={{ width: `${s.percent}%`, transition: 'width var(--d-base) linear' }} /></div>
              )}
              {s.error && <p className="mt-1 text-error">{s.error}</p>}
              {s.note && <p className="mt-1 text-muted">{s.note}</p>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
