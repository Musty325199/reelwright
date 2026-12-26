import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Loader2, Search } from 'lucide-react'
import { NICHES, nicheById, type FilmFormat, type FilmStyle, type TopicIdea } from '@core'
import { Picker, Segmented, TextField, type Opt } from '../components/controls'
import { Chip, Disclosure } from '../components/Facts'
import { ErrorState } from '../components/States'
import { isConfigured, useConfig } from '../lib/phone'
import { lastSearch, STYLE_NAME, useTopicSearch } from '../lib/films'

const G = 'grid grid-cols-[minmax(0,1fr)]'
const n = (x: number) => (x >= 1e6 ? `${(x / 1e6).toFixed(1).replace('.0', '')}M` : x >= 1000 ? `${Math.round(x / 1000)}K` : String(x))
const times = (x: number) => (x >= 10 ? String(Math.round(x)) : x.toFixed(1).replace('.0', ''))
const KIND = { true: 'True story', story: 'Made-up story', advice: 'Explainer' }
/** every niche in one list, the four kinds together */
const GROUPS = [['story', 'Stories'], ['advice', 'People and advice'], ['case', 'Real cases'], ['facts', 'Facts and how things work']] as const
const OPTIONS: Opt<string>[] = GROUPS.flatMap(([k, group]) => NICHES.filter((x) => x.kind === k).map((x) => ({ value: x.id, label: x.label, sub: `${x.sub}. Best look: ${STYLE_NAME[x.style]}`, group })))
/** Choose a niche and it looks for topics that already worked for others in it, each with the real videos behind it. One more tap starts the script. */
export function FindTopic({ format, onFormat, onPick, onStart, starting }: { format: FilmFormat; onFormat: (f: FilmFormat) => void; onPick: (t: TopicIdea, f: FilmFormat, style?: FilmStyle) => void; onStart: (t: TopicIdea, f: FilmFormat, style?: FilmStyle) => void; starting: boolean }) {
  const cfg = useConfig(); const { res, asked, error, find, busy } = useTopicSearch(); const last = lastSearch(); const [niche, setNiche] = useState(() => (last?.nicheId ? '' : last?.niche ?? '')); const [sending, setSending] = useState(false)
  const go = async (name: string, id?: string, skip: string[] = []) => { tapped.current = true; setSending(true); await find(name, format, skip, id); setSending(false) }
  // bring what is happening into view: once when the search starts, once when the topics are there
  const tapped = useRef(false); useEffect(() => { if (tapped.current && res?.state) document.getElementById('topic-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, [res?.state])
  const key = res?.state === 'failed' && /\bkey\b/i.test(res.message ?? ''), off = busy || sending || !isConfigured(cfg), mine = nicheById(asked?.nicheId), style = mine?.style, again = () => asked && void go(asked.niche, asked.nicheId, (res?.ideas ?? []).map((i) => i.title))
  return (<div className={`${G} gap-5 lg:grid-cols-[minmax(300px,360px)_minmax(0,1fr)] lg:gap-x-8 lg:items-start`}><div className={`${G} gap-5 lg:sticky lg:top-24`}>
    <div className="grid gap-2"><span className="font-semibold">Length</span><Segmented label="Length" value={format} onChange={onFormat} options={[{ value: 'short', label: 'Short' }, { value: 'long', label: 'Long video' }]} /></div>
    <div className="grid gap-2"><Picker label="Niche" empty="Choose a niche" value={asked?.nicheId ?? ''} disabled={off} options={OPTIONS} onChange={(id) => { const x = nicheById(id); if (x) void go(x.label, x.id) }} />
      <p className="m-0 text-sm text-muted">{mine ? <>Best look for this niche: <span className="font-semibold">{STYLE_NAME[mine.style]}</span>. You can change it on any topic.</> : 'Choose one and it finds topics that already worked there. You do not have to type anything.'}</p>
      {mine && !off && res?.state === 'done' && (res.format ?? asked?.format) !== format && <button type="button" className="btn w-full" onClick={() => void go(mine.label, mine.id)}><Search size={18} aria-hidden />{`Find ${format === 'short' ? 'Short' : 'long video'} topics`}</button>}</div>
    <Disclosure label="Type another niche"><div className={`${G} gap-3 pt-3`}><TextField label="Your niche" value={niche} onChange={setNiche} placeholder="football legends" maxLength={80} /><button type="button" className="btn w-full" disabled={niche.trim().length < 3 || off} onClick={() => void go(niche.trim())}><Search size={18} aria-hidden />Find proven topics</button></div></Disclosure></div>
    <div className={`${G} gap-5`}>
    <span id="topic-results" className="scroll-mt-24" />
    {error && <p role="alert" className="card m-0 p-3 text-error">{error}</p>}
    {busy && <section className={`card p-4 ${G} gap-2`} role="status"><p className="m-0 font-semibold flex items-center gap-2"><Loader2 size={18} className="animate-spin" aria-hidden />{res?.step ?? 'Starting'}</p><p className="m-0 text-muted">About 2 minutes. You can close the app.</p></section>}
    {key ? <KeySteps why={res?.message ?? ''} /> : res?.state === 'failed' && <ErrorState what="No topics this time" why={res.message ?? 'Something went wrong.'} fix="Try again, or choose another niche." onRetry={off || !asked ? undefined : () => void go(asked.niche, asked.nicheId)} />}
    {res?.state === 'done' && !!res.ideas?.length && <section className={`${G} gap-3`} aria-label="Topics">
      <div><h2 className="text-xl m-0">Topics for {asked?.niche}</h2><p className="m-0 text-sm text-muted">Strongest proof first{res.looked ? `, from ${res.looked.videos} videos on ${res.looked.channels} channels` : ''}. It shows what worked for others. It does not promise views.</p></div>
      {res.ideas.map((t, i) => <article key={t.title} className={`card p-4 ${G} gap-3`} aria-label={t.title}>
        <div className="flex flex-wrap gap-2">{i === 0 && <Chip tone="ok">Recommended</Chip>}<Chip tone="plain">{KIND[t.truth]}</Chip></div>
        <h3 className="m-0 text-lg break-words">{t.title}</h3><p className="m-0">{t.idea}</p>
        {t.real && <p className="m-0 text-sm"><span className="font-semibold">Real event:</span> <a className="underline" href={t.real.url} target="_blank" rel="noreferrer">{t.real.name}</a></p>}
        <p className="m-0 text-sm"><span className="font-semibold">Best proof:</span> {n(t.proof[0].views)} views on a channel that normally gets {n(t.proof[0].usual)}. That is {times(t.proof[0].times)} times its normal.</p>
        <Disclosure label="Videos behind it" count={t.proof.length}><p className="m-0 text-sm">{t.why}</p><ul className="m-0 p-0 list-none grid gap-3 pt-2">{t.proof.map((p) => <li key={p.id} className="text-sm grid gap-0.5 min-w-0"><a className="font-semibold break-words underline" href={`https://www.youtube.com/${p.seconds <= 180 ? 'shorts/' : 'watch?v='}${p.id}`} target="_blank" rel="noreferrer">{p.title}</a><span className="text-muted break-words">{p.channel} · {p.subs == null ? 'subscribers hidden' : `${n(p.subs)} subscribers`} · {n(p.views)} views in {p.days} days · {times(p.times)}x normal</span></li>)}</ul></Disclosure>
        <button type="button" className={`btn w-full ${i === 0 ? 'accent' : ''}`} disabled={starting} onClick={() => onStart(t, res.format ?? format, style)}>{starting ? 'Starting...' : 'Write this script'}<ArrowRight size={18} aria-hidden /></button>
        <button type="button" className="btn quiet w-full" disabled={starting} onClick={() => onPick(t, res.format ?? format, style)}>Change the look or voice first</button>
      </article>)}
      <button type="button" className="btn quiet w-full" disabled={off} onClick={again}>Give me different topics</button>
    </section>}</div>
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
