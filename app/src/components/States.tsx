import type { ReactNode } from 'react'
import { AlertTriangle } from 'lucide-react'

export function FilmArt({ kind }: { kind: 'strip' | 'slate' | 'reel' }) {
  const c = { stroke: 'var(--c-line-strong)', fill: 'none', strokeWidth: 2.5 }
  return (
    <svg width="132" height="96" viewBox="0 0 132 96" aria-hidden="true">
      {kind === 'strip' && (<g {...c}><rect x="8" y="14" width="116" height="68" rx="6" />{[0,1,2,3,4].map(i => <rect key={i} x={18+i*22} y="20" width="10" height="8" rx="2" fill="var(--c-surface-2)" />)}{[0,1,2,3,4].map(i => <rect key={i} x={18+i*22} y="68" width="10" height="8" rx="2" fill="var(--c-surface-2)" />)}<rect x="22" y="36" width="88" height="24" rx="3" strokeDasharray="5 5" /></g>)}
      {kind === 'slate' && (<g {...c}><rect x="14" y="34" width="104" height="52" rx="6" /><path d="M14 34l12-20h92l-12 20" /><path d="M38 14l-12 20M62 14L50 34M86 14L74 34M110 14L98 34" stroke="var(--c-tape)" strokeWidth="6" /></g>)}
      {kind === 'reel' && (<g {...c}><circle cx="66" cy="48" r="38" /><circle cx="66" cy="48" r="8" fill="var(--c-surface-2)" />{[0,72,144,216,288].map(a => <circle key={a} cx={66+22*Math.cos(a*Math.PI/180)} cy={48+22*Math.sin(a*Math.PI/180)} r="6" fill="var(--c-surface-2)" />)}</g>)}
    </svg>
  )
}

export function EmptyState({ art, title, body, action }: { art: 'strip' | 'slate' | 'reel'; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center gap-3 px-6 py-10">
      <FilmArt kind={art} />
      <h2 className="text-xl">{title}</h2>
      <p className="text-muted max-w-[32ch]">{body}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function ErrorState({ what, why, fix, onRetry }: { what: string; why: string; fix: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="card p-4 flex gap-3" style={{ borderColor: 'var(--c-error)' }}>
      <AlertTriangle className="shrink-0 text-error" aria-hidden="true" />
      <div className="min-w-0">
        <p className="font-semibold text-error">{what}</p>
        <p className="text-muted">{why}</p>
        <p className="mt-1">{fix}</p>
        {onRetry && <button className="btn quiet mt-3" onClick={onRetry}>Try again</button>}
      </div>
    </div>
  )
}

export function SkeletonRows({ n = 3 }: { n?: number }) {
  return (
    <div className="grid gap-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="card p-4 grid gap-2"><div className="skeleton h-5 w-2/3" /><div className="skeleton h-4 w-1/3" /></div>
      ))}
    </div>
  )
}
