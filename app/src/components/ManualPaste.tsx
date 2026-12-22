import { useState } from 'react'
import { ClipboardCheck, Copy, Hand } from 'lucide-react'
import type { ManualRequest } from '@core'
import { TextArea } from './controls'

/** Manual model mode: shows the exact prompt, takes the pasted reply, validates it against the same schema a provider reply must pass. */
export function ManualPaste({ request, reason, done, onSubmit, fixtureReply }: {
  request: ManualRequest; reason: string; done: number
  onSubmit: (reply: string) => { ok: boolean; errors?: string[]; hint?: string }; fixtureReply?: () => string
}) {
  const [reply, setReply] = useState(''); const [copied, setCopied] = useState(false); const [errs, setErrs] = useState<string[] | null>(null)
  const copy = async () => { try { await navigator.clipboard.writeText(request.promptText); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { setCopied(false) } }
  const check = () => { const r = onSubmit(reply); if (!r.ok) setErrs([...(r.errors ?? []), r.hint ?? ''].filter(Boolean)); else { setErrs(null); setReply('') } }
  return (
    <section className="grid gap-4" aria-label="Manual model step">
      <div className="card p-4 grid gap-1" style={{ borderColor: 'var(--c-warning)' }}>
        <p className="flex items-center gap-2 font-semibold"><Hand size={18} aria-hidden style={{ color: 'var(--c-warning)' }} />Waiting for you</p>
        <p className="text-muted">Why: {reason}. {done} model step{done === 1 ? '' : 's'} done so far; the job continues from here and nothing is repeated.</p>
      </div>
      <div className="grid gap-2">
        <p className="font-semibold"><span className="mono">1</span> · Copy this exact prompt into any chat model</p>
        <pre className="prompt-box" tabIndex={0} aria-label="Prompt to copy">{request.promptText}</pre>
        <button type="button" className="btn quiet" onClick={copy}>{copied ? <><ClipboardCheck size={18} aria-hidden />Copied</> : <><Copy size={18} aria-hidden />Copy prompt</>}</button>
      </div>
      <div className="grid gap-2">
        <p className="font-semibold"><span className="mono">2</span> · Paste its reply</p>
        <TextArea label="Model reply" value={reply} onChange={(v) => { setReply(v); setErrs(null) }} rows={7} mono placeholder='{"claims": [ ... ]}' hint="JSON only. A reply wrapped in code fences or with a line of chat around it is fine." error={errs ? 'That reply was not accepted. Nothing was saved.' : undefined} />
        {errs && <ul className="m-0 pl-5 text-error text-sm grid gap-1" role="alert">{errs.slice(0, 6).map((e) => <li key={e}>{e}</li>)}</ul>}
        <button type="button" className="btn accent w-full" onClick={check} disabled={!reply.trim()}>Check reply and continue</button>
        {fixtureReply && <button type="button" className="btn quiet w-full" onClick={() => { setReply(fixtureReply()); setErrs(null) }}>Practice: fill in a canned reply</button>}
      </div>
    </section>
  )
}
