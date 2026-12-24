import { Segmented } from '../components/controls'
import { Header, Page } from '../components/Shell'
import { ErrorState } from '../components/States'
import { useSettings, setSettings, type Theme, type Motion, type Font } from '../lib/settings'

export const Settings = () => { const s = useSettings(); return (<><Header kicker="More" title="Settings" /><Page>
  <div className="grid gap-6 max-w-xl">
    <section className="grid gap-2"><h2 className="text-lg">Theme</h2><Segmented label="Theme" value={s.theme} onChange={(theme: Theme) => setSettings({ theme })} options={[{ value: 'auto', label: 'Auto' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} /></section>
    <section className="grid gap-2"><h2 className="text-lg">Motion</h2><Segmented label="Motion" value={s.motion} onChange={(motion: Motion) => setSettings({ motion })} options={[{ value: 'balanced', label: 'Balanced' }, { value: 'reduced', label: 'Reduced' }, { value: 'off', label: 'Off' }]} />
      <p className="text-muted">Your system's reduce-motion setting is always respected.</p></section>
    <section className="grid gap-2"><h2 className="text-lg">Fonts</h2><Segmented label="Fonts" value={s.font} onChange={(font: Font) => setSettings({ font })} options={[{ value: 'studio', label: 'Studio' }, { value: 'readable', label: 'Easy to read' }]} />
      <p className="text-muted">Easy to read uses Atkinson Hyperlegible for body text. Headings keep their shape.</p></section>
  </div></Page></>) }

export const Offline = () => (<><Header kicker="More" title="Offline" /><Page><p className="max-w-[44ch]">This device keeps the app, job states, facts, scripts and thumbnails so you can read them without a connection. Videos are never stored here. Starting or resuming a job needs a connection.</p></Page></>)
export const About = () => (<><Header kicker="More" title="About" /><Page><p className="text-muted max-w-[44ch]">Fonts: Bricolage Grotesque, Instrument Sans, JetBrains Mono, Atkinson Hyperlegible (SIL Open Font License 1.1). Icons: Lucide (ISC). Drawn objects: Fluent Emoji by Microsoft (MIT). Voices: Kokoro (Apache 2.0). Photos and clips: Pixabay and Wikimedia Commons, credited in each video's description.</p></Page></>)
export const NotFound = () => (<><Header title="Not found" /><Page><ErrorState what="That page does not exist" why="The link may be old." fix="Go back to Projects." /></Page></>)
