import { Link } from 'react-router-dom'
import { Header, Page } from '../components/Shell'
import { EmptyState, SkeletonRows, ErrorState } from '../components/States'
import { Checklist } from '../components/Checklist'
import { STEP_TITLES, type Step } from '../lib/types'
import { useSettings, setSettings, type Theme, type Motion } from '../lib/settings'

const pending: Step[] = STEP_TITLES.map(([id, title]) => ({ id, title, state: 'pending' }))
const start = <Link to="/new" className="btn accent no-underline">Start a video</Link>

export const Projects = () => (<><Header kicker="Reelwright" title="Projects" /><Page><EmptyState art="strip" title="Nothing cut yet" body="Your videos will queue up here, with where each one stands." action={start} /></Page></>)

export const NewVideo = () => (
  <><Header kicker="Step 1 of 3" title="New video" /><Page>
    <form className="grid gap-5 max-w-xl" onSubmit={(e) => e.preventDefault()}>
      <label className="grid gap-1.5"><span className="font-semibold">Topic</span>
        <textarea rows={3} className="rounded-[12px] border-2 border-linestrong bg-surface2 p-3 min-h-24" placeholder="What is the video about, in a sentence?" /></label>
      <fieldset className="border-0 p-0 m-0 grid gap-2"><legend className="font-semibold mb-1.5">Format</legend>
        <div className="grid grid-cols-2 gap-3">
          {[['Short', '9:16 · 25-58s'], ['Long form', '16:9']].map(([a, b], i) => (
            <label key={a} className="card choice p-3 min-h-16 cursor-pointer"><input type="radio" name="fmt" defaultChecked={i === 0} className="sr-only" /><span className="block font-semibold">{a}</span><span className="mono text-sm text-muted whitespace-nowrap">{b}</span></label>))}
        </div></fieldset>
      <p className="text-muted">Niche profile: research suggests one, you can edit it before anything is written.</p>
      <button className="btn accent w-full md:w-auto" type="submit">Start research</button>
    </form></Page></>)

export const Live = () => (<><Header kicker="Active job" title="Live" /><Page>
  <p className="text-muted mb-4">No job is running. When one starts, each step shows here with its provider and time.</p>
  <Checklist steps={pending} /></Page></>)

export const Packages = () => (<><Header kicker="Finished" title="Packages" /><Page><EmptyState art="reel" title="No packages yet" body="Finished videos, thumbnails and metadata land here, with credits and sources." /></Page></>)
export const Studio = () => (<><Header kicker="Reusable setup" title="Studio" /><Page><EmptyState art="slate" title="No niche profiles saved" body="Research suggests a profile for each topic. Edit one and save it as a preset." /></Page></>)

export const Providers = () => (<><Header kicker="More" title="Providers" /><Page>
  <p className="text-muted mb-4">Quota is shown only when a provider reports it. Limits are verified on their official pages and dated in the limits file.</p>
  <SkeletonRows n={4} /></Page></>)

const seg = <T extends string>(val: T, opts: T[], on: (v: T) => void, name: string) => (
  <div role="radiogroup" aria-label={name} className="grid grid-flow-col auto-cols-fr gap-2">{opts.map((o) => (
    <button key={o} role="radio" aria-checked={val === o} onClick={() => on(o)} className={`btn ${val === o ? '' : 'quiet'} capitalize`}>{o}</button>))}</div>)
export const Settings = () => { const s = useSettings(); return (<><Header kicker="More" title="Settings" /><Page>
  <div className="grid gap-6 max-w-xl">
    <section className="grid gap-2"><h2 className="text-lg">Theme</h2>{seg<Theme>(s.theme, ['auto', 'light', 'dark'], (theme) => setSettings({ theme }), 'Theme')}</section>
    <section className="grid gap-2"><h2 className="text-lg">Motion</h2>{seg<Motion>(s.motion, ['balanced', 'reduced', 'off'], (motion) => setSettings({ motion }), 'Motion')}
      <p className="text-muted">Your system's reduce-motion setting is always respected.</p></section>
  </div></Page></>) }

export const Offline = () => (<><Header kicker="More" title="Offline" /><Page><p className="max-w-[44ch]">This device keeps the app, job states, facts, scripts and thumbnails so you can read them without a connection. Videos are never stored here. Starting or resuming a job needs a connection.</p></Page></>)
export const About = () => (<><Header kicker="More" title="About" /><Page><p className="text-muted max-w-[44ch]">Fonts: Bricolage Grotesque, Instrument Sans, JetBrains Mono, Atkinson Hyperlegible (SIL Open Font License 1.1). Icons: Lucide (ISC).</p></Page></>)
export const NotFound = () => (<><Header title="Not found" /><Page><ErrorState what="That page does not exist" why="The link may be old." fix="Go back to Projects." /></Page></>)
