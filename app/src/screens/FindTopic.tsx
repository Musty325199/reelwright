import { useState } from 'react'
import { ArrowRight, Loader2, Search } from 'lucide-react'
import type { FilmFormat, TopicIdea } from '@core'
import { Segmented, TextField } from '../components/controls'
import { Chip, Disclosure } from '../components/Facts'
import { ErrorState } from '../components/States'
import { isConfigured, useConfig } from '../lib/phone'
import { lastSearch, useTopicSearch } from '../lib/films'

const G = 'grid grid-cols-[minmax(0,1fr)]'
const n = (x: number) => (x >= 1e6 ? `${(x / 1e6).toFixed(1).replace('.0', '')}M` : x >= 1000 ? `${Math.round(x / 1000)}K` : String(x))
const times = (x: number) => (x >= 10 ? String(Math.round(x)) : x.toFixed(1).replace('.0', ''))
const KIND = { true: 'True story', story: 'Made-up story', advice: 'Explainer' }
/** Topics that already worked for others in a niche, each with the real videos behind it. */
export function FindTopic({ format, onFormat, onPick }: { format: FilmFormat; onFormat: (f: FilmFormat) => void; onPick: (t: TopicIdea, f: FilmFormat) => void }) {
  const cfg = useConfig(); const { res, asked, error, find, busy } = useTopicSearch(); const [niche, setNiche] = useState(() => lastSearch()?.niche ?? ''); const [sending, setSending] = useState(false)
  const go = async (more: boolean) => { setSending(true); await find(niche.trim(), format, more ? (res?.ideas ?? []).map((i) => i.title) : []); setSending(false) }
  const key = res?.state === 'failed' && /\bkey\b/i.test(res.message ?? '')
  return (<div className={`${G} gap-5`}>
    <TextField label="Your niche" value={niche} onChange={setNiche} placeholder="true crime" maxLength={80} hint="It looks for recent videos that did far better than normal for their channel, then writes new topics from what they share." />
    <div className="grid gap-2"><span className="font-semibold">Length</span><Segmented label="Length" value={format} onChange={onFormat} options={[{ value: 'short', label: 'Short' }, { value: 'long', label: 'Long video' }]} /></div>
    <button type="button" className={`btn w-full ${res?.ideas?.length ? '' : 'accent'}`} disabled={niche.trim().length < 3 || busy || sending || !isConfigured(cfg)} onClick={() => void go(false)}><Search size={18} aria-hidden />{busy || sending ? 'Looking...' : 'Find proven topics'}</button>
    {error && <p role="alert" className="card m-0 p-3 text-error">{error}</p>}
    {busy && <section className={`card p-4 ${G} gap-2`} role="status"><p className="m-0 font-semibold flex items-center gap-2"><Loader2 size={18} className="animate-spin" aria-hidden />{res?.step ?? 'Starting'}</p><p className="m-0 text-muted">About 2 minutes. You can close the app.</p></section>}
    {key ? <KeySteps why={res?.message ?? ''} /> : res?.state === 'failed' && <ErrorState what="No topics this time" why={res.message ?? 'Something went wrong.'} fix="Change the niche or the length, then press the button again." />}
    {res?.state === 'done' && !!res.ideas?.length && <section className={`${G} gap-3`} aria-label="Topics">
      <div><h2 className="text-xl m-0">Topics for {asked?.niche}</h2><p className="m-0 text-sm text-muted">Strongest proof first{res.looked ? `, from ${res.looked.videos} videos on ${res.looked.channels} channels` : ''}. It shows what worked for others. It does not promise views.</p></div>
      {res.ideas.map((t, i) => <article key={t.title} className={`card p-4 ${G} gap-3`} aria-label={t.title}>
        <div className="flex flex-wrap gap-2">{i === 0 && <Chip tone="ok">Recommended</Chip>}<Chip tone="plain">{KIND[t.truth]}</Chip></div>
        <h3 className="m-0 text-lg break-words">{t.title}</h3><p className="m-0">{t.idea}</p>
        {t.real && <p className="m-0 text-sm"><span className="font-semibold">Real event:</span> <a className="underline" href={t.real.url} target="_blank" rel="noreferrer">{t.real.name}</a></p>}
        <p className="m-0 text-sm"><span className="font-semibold">Best proof:</span> {n(t.proof[0].views)} views on a channel that normally gets {n(t.proof[0].usual)}. That is {times(t.proof[0].times)} times its normal.</p>
        <Disclosure label="Videos behind it" count={t.proof.length}><p className="m-0 text-sm">{t.why}</p><ul className="m-0 p-0 list-none grid gap-3 pt-2">{t.proof.map((p) => <li key={p.id} className="text-sm grid gap-0.5 min-w-0"><a className="font-semibold break-words underline" href={`https://www.youtube.com/${p.seconds <= 180 ? 'shorts/' : 'watch?v='}${p.id}`} target="_blank" rel="noreferrer">{p.title}</a><span className="text-muted break-words">{p.channel} · {p.subs == null ? 'subscribers hidden' : `${n(p.subs)} subscribers`} · {n(p.views)} views in {p.days} days · {times(p.times)}x normal</span></li>)}</ul></Disclosure>
        <button type="button" className={`btn w-full ${i === 0 ? 'accent' : ''}`} onClick={() => onPick(t, res.format ?? format)}>Use this topic<ArrowRight size={18} aria-hidden /></button>
      </article>)}
      <button type="button" className="btn quiet w-full" disabled={sending} onClick={() => void go(true)}>Give me different topics</button>
    </section>}
  </div>)
}
function KeySteps({ why }: { why: string }) {
  const L = ({ to, children }: { to: string; children: string }) => <a className="font-semibold underline" href={to} target="_blank" rel="noreferrer">{children}</a>
  return (<section className={`card p-4 ${G} gap-3`} aria-label="Add the free YouTube key"><div><h2 className="text-xl m-0">One-time setup</h2><p className="m-0">{why}</p></div>
    <ol className="m-0 pl-5 grid gap-2 list-decimal">
      <li><L to="https://console.cloud.google.com/apis/library/youtube.googleapis.com">Open YouTube Data API v3</L> with any Google account. If it asks for a project, create one with any name. Tap Enable.</li>
      <li><L to="https://console.cloud.google.com/apis/credentials">Open Credentials</L>. Tap Create credentials, then API key. Under API restrictions choose YouTube Data API v3. Create it and copy the key.</li>
      <li><L to="https://github.com/Musty325199/reelwright-jobs/settings/secrets/actions/new">Open the GitHub secret page</L>. Name: <span className="mono break-all">YOUTUBE_API_KEY</span>. Paste the key as the secret and tap Add secret.</li>
      <li>Come back here and press Find proven topics.</li></ol><p className="m-0 text-sm text-muted">Never paste the key anywhere else.</p></section>)
}
