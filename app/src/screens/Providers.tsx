import { useCallback, useEffect, useState } from 'react'
import { createRouter, MemoryStore, type ProviderStatus, type Capability } from '@core'
import { Header, Page } from '../components/Shell'
import { Chip } from '../components/Facts'
import { ErrorState, SkeletonRows } from '../components/States'

const CAP_TITLE: Record<string, string> = { search: 'Search', fetch: 'Read pages', llm: 'Language model', stock_video: 'Stock video', stock_image: 'Stock images', tts: 'Voice', render: 'Render' }
const withTimeout = <T,>(p: Promise<T>, ms: number) => new Promise<T>((res, rej) => { const t = setTimeout(() => rej(new Error('Reading the provider list took too long.')), ms); p.then((v) => { clearTimeout(t); res(v) }, (e) => { clearTimeout(t); rej(e) }) })

/** Honest status straight from the core router. This device holds no keys (they live on the server, which is not set up yet), so nothing here is a live reading. */
async function load(): Promise<ProviderStatus[]> {
  const router = createRouter({ store: new MemoryStore(), ctx: { fetch: fetch.bind(globalThis), env: {}, now: () => Date.now() } })
  return withTimeout(router.status(), 2500)
}

const quotaLabel = (q: ProviderStatus['quota']) => q.source === 'reported' ? 'Reported' : q.source === 'estimated' ? 'Estimated' : q.source === 'none' ? 'No quota' : 'Unknown'
const quotaDetail = (p: ProviderStatus) => {
  const q = p.quota
  if (q.source === 'estimated' && q.limit != null) return `Documented limit ${q.limit}${p.note ? ` · ${p.note}` : ''}. Our own count, not the provider's.`
  if (q.source === 'reported') return `${q.remaining ?? '?'} of ${q.limit ?? '?'} left, as the provider told us.`
  if (q.source === 'none') return 'Runs locally or on our own runner, so there is no quota to track.'
  return p.note ?? 'The provider publishes no usable number, so none is shown.'
}

export default function Providers() {
  const [rows, setRows] = useState<ProviderStatus[] | null>(null); const [err, setErr] = useState<string | null>(null)
  const go = useCallback(() => { setRows(null); setErr(null); load().then(setRows, (e: Error) => setErr(e.message)) }, [])
  useEffect(go, [go])
  const caps = rows ? ([...new Set(rows.map((r) => r.capability))] as Capability[]) : []
  return (<><Header kicker="More" title="Providers" /><Page>
    <p className="text-muted mb-4 max-w-[52ch]">Every free provider the studio can use, in the order it tries them. This device holds no keys, so "No key here" is expected until the server is set up. Quota is labelled Reported (the provider told us), Estimated (our own count against a documented limit), Unknown or No quota.</p>
    {err && <ErrorState what="Could not read the provider list" why={err} fix="This is a local read, so reloading usually fixes it." onRetry={go} />}
    {!rows && !err && <SkeletonRows n={4} />}
    {rows && <div className="grid gap-6 [grid-template-columns:minmax(0,1fr)]" data-testid="providers-ready">
      {caps.map((cap) => (
        <section key={cap} className="grid gap-2" aria-label={CAP_TITLE[cap] ?? cap}>
          <h2 className="text-lg">{CAP_TITLE[cap] ?? cap}</h2>
          <ol className="grid gap-2 list-none p-0 m-0 [grid-template-columns:minmax(0,1fr)]">
            {rows.filter((r) => r.capability === cap).map((p, i) => (
              <li key={p.id} className="card p-3 grid gap-1.5">
                <div className="flex flex-wrap items-center gap-2"><span className="label-caps">{i + 1}</span><b className="min-w-0 break-words">{p.label}</b>
                  <Chip tone={p.state === 'ok' ? 'ok' : p.state === 'cooling' ? 'warn' : 'plain'}>{p.state === 'no_key' ? 'No key here' : p.state === 'disabled' ? 'Off' : p.state === 'cooling' ? 'Cooling down' : 'Ready'}</Chip>
                  <Chip tone="plain">{quotaLabel(p.quota)}</Chip></div>
                <p className="text-muted text-[0.9375rem] m-0 break-words">{p.state === 'disabled' && p.note ? p.note : quotaDetail(p)}</p>
              </li>))}
          </ol>
        </section>))}
    </div>}
  </Page></>)
}
