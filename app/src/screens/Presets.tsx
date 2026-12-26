import { useCallback, useEffect, useState } from 'react'
import { Copy, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { STARTER_PRESETS, type NicheProfile, type Pacing } from '@core'
import { Header, Page } from '../components/Shell'
import { EmptyState, SkeletonRows } from '../components/States'
import { Checkbox, Picker, Segmented, Sheet, TextArea, TextField } from '../components/controls'
import { Chip } from '../components/Facts'
import { presets } from '../lib/phase3'
import { SoundShelf } from '../components/SoundShelf'

const blank = (): NicheProfile => ({ ...STARTER_PRESETS[0], id: `user-${Date.now()}`, name: '', origin: 'user', audience: '', tone: '', visualLanguage: '', thumbnailStyle: '', safetyProfile: 'standard' })
const PACING: { value: Pacing; label: string; sub: string }[] = [{ value: 'calm', label: 'Calm', sub: 'Long holds, few cuts' }, { value: 'steady', label: 'Steady', sub: 'Documentary rhythm' }, { value: 'fast', label: 'Fast', sub: 'Quick cuts' }, { value: 'kinetic', label: 'Kinetic', sub: 'Constant motion' }]
const ORIGIN = { starter: 'Starter', generated: 'Generated', user: 'Yours' } as const

export default function Presets() {
  const [list, setList] = useState<NicheProfile[] | null>(null); const [draft, setDraft] = useState<NicheProfile | null>(null); const [confirm, setConfirm] = useState<NicheProfile | null>(null); const [touched, setTouched] = useState(false)
  const load = useCallback(async () => setList(await presets.list()), [])
  useEffect(() => { void load() }, [load])
  const errors = draft ? { name: !draft.name.trim() ? 'Give the preset a name.' : '', formats: draft.formats.length === 0 ? 'Pick at least one format.' : '' } : null
  const save = async () => { setTouched(true); if (!draft || errors?.name || errors?.formats) return; await presets.save(draft); setDraft(null); setTouched(false); await load() }
  const set = <K extends keyof NicheProfile>(k: K, v: NicheProfile[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d))
  const isEditedStarter = (p: NicheProfile) => STARTER_PRESETS.some((s) => s.id === p.id) && p.origin === 'user'
  return (
    <><Header kicker="Reusable setup" title="Studio" /><Page>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 max-w-3xl">
        <SoundShelf />
        <h2 className="text-xl m-0 mt-2">Niche profiles</h2>
        <p className="text-muted">A niche profile sets tone, pacing and look for a project. Edit one and save it as a preset; nothing here is tied to a single niche.</p>
        <button type="button" className="btn accent w-full md:w-auto md:justify-self-start" onClick={() => { setTouched(false); setDraft(blank()) }}><Plus size={20} aria-hidden />New preset</button>
        {!list && <SkeletonRows n={3} />}
        {list && list.length === 0 && <EmptyState art="slate" title="No niche profiles saved" body="Start from a blank preset." />}
        <ul className="m-0 p-0 list-none grid gap-3">{list?.map((p) => (
          <li key={p.id} className="card p-4 grid gap-3">
            <div className="flex items-start justify-between gap-3"><h2 className="text-xl min-w-0 break-words">{p.name}</h2><Chip tone={p.origin === 'starter' ? 'plain' : 'ok'}>{ORIGIN[p.origin]}</Chip></div>
            <p className="text-muted m-0">{p.audience}</p>
            <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[0.9375rem]">
              <dt className="label-caps self-center">Tone</dt><dd className="m-0">{p.tone}</dd>
              <dt className="label-caps self-center">Pacing</dt><dd className="m-0 capitalize">{p.pacing}</dd>
              <dt className="label-caps self-center">Formats</dt><dd className="m-0">{p.formats.map((f) => (f === 'short' ? 'Short' : 'Long form')).join(' · ')}</dd>
              <dt className="label-caps self-center">Look</dt><dd className="m-0">{p.visualLanguage}</dd>
            </dl>
            {p.safetyProfile === 'true_crime' && <Chip tone="warn">True-crime safety rules on</Chip>}
            <div className="flex gap-2 flex-wrap">
              <button type="button" className="btn quiet !min-h-11" onClick={() => { setTouched(false); setDraft({ ...p }) }}><Pencil size={16} aria-hidden />Edit</button>
              <button type="button" className="btn quiet !min-h-11" onClick={() => { setTouched(false); setDraft({ ...p, id: `user-${Date.now()}`, name: `${p.name} copy`, origin: 'user' }) }}><Copy size={16} aria-hidden />Duplicate</button>
              {isEditedStarter(p) && <button type="button" className="btn quiet !min-h-11" onClick={() => setConfirm(p)}><RotateCcw size={16} aria-hidden />Reset to starter</button>}
              {p.origin !== 'starter' && !isEditedStarter(p) && <button type="button" className="btn quiet !min-h-11" onClick={() => setConfirm(p)}><Trash2 size={16} aria-hidden />Delete</button>}
            </div>
          </li>))}</ul>
      </div>
      <Sheet open={!!draft} onOpenChange={(o) => !o && setDraft(null)} title={draft?.name ? 'Edit preset' : 'New preset'} description="Saved on this device. Presets are reusable across projects.">
        {draft && errors && <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
          <TextField label="Name" value={draft.name} onChange={(v) => set('name', v)} error={touched ? errors.name : ''} placeholder="e.g. Cold-case explainers" />
          <TextArea label="Audience" value={draft.audience} onChange={(v) => set('audience', v)} rows={2} />
          <TextField label="Tone" value={draft.tone} onChange={(v) => set('tone', v)} />
          <TextArea label="Visual language" value={draft.visualLanguage} onChange={(v) => set('visualLanguage', v)} rows={2} hint="What the scenes are made of: photos, documents, charts, maps." />
          <Picker label="Pacing" value={draft.pacing} onChange={(v) => set('pacing', v)} options={PACING} />
          <fieldset className="border-0 p-0 m-0 grid gap-0"><legend className="font-semibold mb-1">Formats</legend>
            <Checkbox label="Short (9:16)" checked={draft.formats.includes('short')} onChange={(v) => set('formats', v ? [...new Set([...draft.formats, 'short' as const])] : draft.formats.filter((f) => f !== 'short'))} />
            <Checkbox label="Long form (16:9)" checked={draft.formats.includes('long')} onChange={(v) => set('formats', v ? [...new Set([...draft.formats, 'long' as const])] : draft.formats.filter((f) => f !== 'long'))} />
            {touched && errors.formats && <p className="text-error text-sm m-0" role="alert">{errors.formats}</p>}</fieldset>
          <div className="grid gap-1.5"><span className="font-semibold">Background</span><Segmented label="Background" value={draft.style.background} onChange={(v) => set('style', { ...draft.style, background: v })} options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }, { value: 'textured', label: 'Textured' }]} /></div>
          <div className="grid gap-1.5"><span className="font-semibold">Safety rules</span><Segmented label="Safety rules" value={draft.safetyProfile} onChange={(v) => set('safetyProfile', v)} options={[{ value: 'standard', label: 'Standard' }, { value: 'true_crime', label: 'True crime' }]} />
            <p className="text-sm text-muted">True crime blocks unhedged wording about people who are not convicted and flags them for your review.</p></div>
          <TextField label="Thumbnail style" value={draft.thumbnailStyle} onChange={(v) => set('thumbnailStyle', v)} optional />
          <button type="submit" className="btn accent w-full">Save preset</button>
        </form>}
      </Sheet>
      <Sheet open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)} title={confirm && isEditedStarter(confirm) ? 'Reset to starter?' : 'Delete preset?'}>
        {confirm && <div className="grid gap-3"><p className="m-0">{isEditedStarter(confirm) ? `Your edits to "${confirm.name}" are discarded and the starter returns.` : `"${confirm.name}" is removed from this device.`}</p>
          <button type="button" className="btn w-full" onClick={async () => { await presets.remove(confirm.id); setConfirm(null); await load() }}>{isEditedStarter(confirm) ? 'Reset' : 'Delete'}</button>
          <button type="button" className="btn quiet w-full" onClick={() => setConfirm(null)}>Keep it</button></div>}
      </Sheet>
    </Page></>
  )
}
