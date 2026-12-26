import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import type { Sound, SoundFeel } from '@core'
import { Disclosure } from './Facts'
import { FileButton, Picker, TextField } from './controls'
import { PlayButton } from './Look'
import { api, isConfigured, upload, useConfig } from '../lib/phone'
import { soundFile, useSounds } from '../lib/rank'

const NAMES: [SoundFeel, string][] = [['fail', 'When it goes wrong'], ['shock', 'When somebody is silly'], ['awkward', 'Awkward'], ['laugh', 'Laughing'], ['win', 'A win'], ['lead', 'Before number 1']]
/** The funny sounds of his ranking Shorts: the ones that come with the studio and his own. */
export function SoundShelf() {
  const cfg = useConfig(), { all, reload } = useSounds(); const [name, setName] = useState(''); const [feel, setFeel] = useState<SoundFeel>('fail'); const [file, setFile] = useState<File | null>(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  const add = async () => { if (!file) return; setBusy(true); setMsg(''); const r = await upload(file, 'sound', name.trim() || file.name, `&feel=${feel}`); setBusy(false); if (!r.ok) { setMsg(r.message ?? 'It could not be added.'); return } setFile(null); setName(''); setMsg('Added. It is in the list and in the joke prompt now.'); void reload() }
  const drop = async (s: Sound) => { const r = await api('/sounds/remove', { method: 'POST', body: { key: s.id.replace(/^mine-/, '') } }); if (!r.ok) setMsg(r.message ?? 'It could not be removed.'); void reload() }
  return (<section className="grid grid-cols-[minmax(0,1fr)] gap-3" aria-label="Funny sounds"><h2 className="text-xl m-0">Funny sounds</h2><p className="m-0 text-muted">For your ranking Shorts. {all.length} sounds.</p>
    {NAMES.map(([f, l]) => { const L = all.filter((s) => s.feel === f); return (<Disclosure key={f} label={l} count={L.length}><ul className="m-0 p-0 pt-2 list-none grid gap-1">{L.map((s) => <li key={s.id} className="flex items-center gap-3 min-h-12"><PlayButton src={soundFile(s)} label={s.name} /><span className="min-w-0 flex-1 break-words">{s.name}</span>{s.url && <button type="button" className="btn quiet !min-h-11 !w-11 !p-0" aria-label={`Remove ${s.name}`} onClick={() => void drop(s)}><Trash2 size={16} /></button>}</li>)}</ul></Disclosure>) })}
    {isConfigured(cfg) && <Disclosure label="Add your own sound"><div className="grid gap-3 pt-3"><FileButton label={file ? file.name.slice(0, 30) : 'Choose a sound'} accept="audio/*,.mp3,.m4a,.wav" onFile={(f) => { setFile(f); if (!name) setName(f.name.replace(/\.[a-z0-9]{2,4}$/i, '')) }} />{file && <><TextField label="Name" value={name} onChange={setName} maxLength={40} /><Picker label="Use it when" value={feel} onChange={setFeel} options={NAMES.map(([value, label]) => ({ value, label }))} /><button type="button" className="btn accent" disabled={busy} onClick={() => void add()}>{busy ? 'Adding...' : 'Add it'}</button></>}</div></Disclosure>}
    {msg && <p role="status" className="m-0">{msg}</p>}</section>)
}
