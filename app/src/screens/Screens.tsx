import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { TextArea, RadioCards, Segmented } from '../components/controls'
import { Header, Page } from '../components/Shell'
import { EmptyState, ErrorState } from '../components/States'
import { Checklist } from '../components/Checklist'
import { STEP_TITLES, type Step } from '../lib/types'
import { readJob } from '../lib/phase3'
import { useSettings, setSettings, type Theme, type Motion, type Font } from '../lib/settings'

const pending: Step[] = STEP_TITLES.map(([id, title]) => ({ id, title, state: 'pending' }))
const start = <Link to="/new" className="btn accent no-underline">Start a video</Link>

export const Projects = () => (<><Header kicker="Reelwright" title="Projects" /><Page>
  <section className="grid gap-3 max-w-xl" aria-label="Example projects">
    <p className="label-caps">Examples: two invented, one saved real run</p>
    {[['moviepass', 'The collapse of MoviePass', 'Business collapse · real run, facts to review'], ['business', 'Why StreamNest collapsed after its sale', 'Business collapse'], ['crime', 'The Harlow Creek astrolabe theft', 'True crime'], ['antwerp', 'The 2003 Antwerp diamond heist', 'True crime · real run']].map(([n, t, k]) => (
      <Link key={n} to={`/project/research?n=${n}`} className="card p-4 no-underline text-inherit grid gap-1 active:translate-y-0.5"><span className="label-caps">{/real run/.test(k) ? k : `${k} · practice`}</span><span className="font-display font-bold text-xl leading-tight">{t}</span><span className="text-muted">Research, facts table, script check</span></Link>))}
  </section>
  <EmptyState art="strip" title="No real videos yet" body="Your videos will queue up here, with where each one stands." action={start} /></Page></>)

export const NewVideo = () => {
  const [params] = useSearchParams(); const [topic, setTopic] = useState(params.get('topic') ?? ''); const [fmt, setFmt] = useState<'short' | 'long'>('short'); const [sent, setSent] = useState(false)
  return (
    <><Header kicker="Step 1 of 3" title="New video" /><Page>
      <form className="grid gap-5 max-w-xl" onSubmit={(e) => { e.preventDefault(); setSent(true) }}>
        <Link to="/project/topics" className="btn quiet justify-self-start">Not sure? Find topics for your channel</Link>
        <Link to="/phone" className="btn quiet justify-self-start">Run it from your phone</Link>
        <TextArea label="Topic" value={topic} onChange={setTopic} rows={3} placeholder="What is the video about, in a sentence?" error={sent && !topic.trim() ? 'Write a topic first.' : undefined} />
        <RadioCards label="Format" value={fmt} onChange={setFmt} options={[{ value: 'short', label: 'Short', sub: '9:16 · 25-58s' }, { value: 'long', label: 'Long form', sub: '16:9' }]} />
        <p className="text-muted">Niche profile: research suggests one, you can edit it before anything is written.</p>
        <button className="btn accent w-full md:w-auto" type="submit">Start research</button>
        {sent && topic.trim() && <p className="text-muted m-0" role="status">Real research needs your API keys. Until then, try the example projects under Projects.</p>}
      </form></Page></>)
}

export const Live = () => {
  const job = readJob()
  const steps: Step[] = job ? STEP_TITLES.map(([id, title]) => {
    const done = id === 'research' || id === 'facts' ? job.research : id === 'script' ? job.script : id === 'approval' ? job.approved : false
    const waiting = id === 'approval' && job.script && !job.approved
    return { id, title, state: done ? 'done' : waiting ? 'waiting' : 'pending', note: waiting ? 'Nothing is voiced or rendered until you approve the script.' : done && id === 'research' ? 'Example data' : undefined }
  }) : pending
  return (<><Header kicker={job ? 'Example job' : 'Active job'} title="Live" /><Page>
    <p className="text-muted mb-4">{job ? `${job.topic}. Example data: later steps need your API keys and the render runner, so they stay pending.` : 'No job is running. When one starts, each step shows here with its provider and time.'}</p>
    <Checklist steps={steps} /></Page></>)
}

export const Packages = () => (<><Header kicker="Finished" title="Packages" /><Page><EmptyState art="reel" title="No packages yet" body="Finished videos, thumbnails and metadata land here, with credits and sources." /></Page></>)

export const Settings = () => { const s = useSettings(); return (<><Header kicker="More" title="Settings" /><Page>
  <div className="grid gap-6 max-w-xl">
    <section className="grid gap-2"><h2 className="text-lg">Theme</h2><Segmented label="Theme" value={s.theme} onChange={(theme: Theme) => setSettings({ theme })} options={[{ value: 'auto', label: 'Auto' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} /></section>
    <section className="grid gap-2"><h2 className="text-lg">Motion</h2><Segmented label="Motion" value={s.motion} onChange={(motion: Motion) => setSettings({ motion })} options={[{ value: 'balanced', label: 'Balanced' }, { value: 'reduced', label: 'Reduced' }, { value: 'off', label: 'Off' }]} />
      <p className="text-muted">Your system's reduce-motion setting is always respected.</p></section>
    <section className="grid gap-2"><h2 className="text-lg">Fonts</h2><Segmented label="Fonts" value={s.font} onChange={(font: Font) => setSettings({ font })} options={[{ value: 'studio', label: 'Studio' }, { value: 'readable', label: 'Easy to read' }]} />
      <p className="text-muted">Easy to read uses Atkinson Hyperlegible for body text. Headings keep their shape.</p></section>
  </div></Page></>) }

export const Offline = () => (<><Header kicker="More" title="Offline" /><Page><p className="max-w-[44ch]">This device keeps the app, job states, facts, scripts and thumbnails so you can read them without a connection. Videos are never stored here. Starting or resuming a job needs a connection.</p></Page></>)
export const About = () => (<><Header kicker="More" title="About" /><Page><p className="text-muted max-w-[44ch]">Fonts: Bricolage Grotesque, Instrument Sans, JetBrains Mono, Atkinson Hyperlegible (SIL Open Font License 1.1). Icons: Lucide (ISC).</p></Page></>)
export const NotFound = () => (<><Header title="Not found" /><Page><ErrorState what="That page does not exist" why="The link may be old." fix="Go back to Projects." /></Page></>)
