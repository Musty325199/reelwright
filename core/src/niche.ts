import { parseModelJson } from './schemas'
import type { StateStore } from './types'

export type Pacing = 'calm' | 'steady' | 'fast' | 'kinetic'
export interface StyleProfile {
  background: 'dark' | 'light' | 'textured'; transitionIntensity: 0 | 1 | 2 | 3
  cameraMoves: ('push' | 'pull' | 'drift' | 'tilt' | 'static')[]; sfxLevel: 0 | 1 | 2; grain: boolean
  /** token names, never hex: resolved from the app's/engine's token file */
  palette: string; fontDisplay: string; fontBody: string
}
export interface NicheProfile {
  id: string; name: string; audience: string; tone: string; visualLanguage: string; pacing: Pacing
  formats: ('short' | 'long')[]; thumbnailStyle: string; safetyProfile: 'standard' | 'true_crime'; style: StyleProfile
  origin: 'starter' | 'generated' | 'user'
}

/** Starter presets are DATA. They are suggestions the user can edit and save over; no code path depends on a specific niche. */
export const STARTER_PRESETS: NicheProfile[] = [
  { id: 'starter-business-collapse', origin: 'starter', name: 'Business / tech collapse', audience: 'Curious general viewers who like how companies rise and fail', tone: 'Dry, precise, calm authority', visualLanguage: 'Charts, counters, timelines, document and quote cards', pacing: 'steady', formats: ['short', 'long'], thumbnailStyle: 'Bold number or two-word claim on a dark ground, one focal element', safetyProfile: 'standard',
    style: { background: 'dark', transitionIntensity: 2, cameraMoves: ['push', 'pull', 'drift'], sfxLevel: 1, grain: false, palette: 'cutting-room-dark', fontDisplay: 'display', fontBody: 'body' } },
  { id: 'starter-true-crime', origin: 'starter', name: 'True crime (documented cases)', audience: 'Viewers who want a careful, source-based account of a documented case', tone: 'Sober, respectful, restrained; never sensational', visualLanguage: 'Timeline, case-file and document cards, redactions, pin map, evidence board, moody licensed stock, film grain', pacing: 'calm', formats: ['long', 'short'], thumbnailStyle: 'Muted, one object or document, two words, no faces of real people', safetyProfile: 'true_crime',
    style: { background: 'dark', transitionIntensity: 1, cameraMoves: ['drift', 'push', 'static'], sfxLevel: 1, grain: true, palette: 'cutting-room-dark', fontDisplay: 'display', fontBody: 'body' } },
  { id: 'starter-education-habit', origin: 'starter', name: 'Education / habit science explainer', audience: 'Learners who want practical, evidence-based explanations', tone: 'Warm, clear, encouraging, never preachy', visualLanguage: 'Diagrams, step lists, comparisons, simple charts, bright clean cards', pacing: 'steady', formats: ['short', 'long'], thumbnailStyle: 'Bright, minimal, one diagram or number, two to three words', safetyProfile: 'standard',
    style: { background: 'light', transitionIntensity: 2, cameraMoves: ['push', 'drift', 'tilt'], sfxLevel: 1, grain: false, palette: 'cutting-room-light', fontDisplay: 'display', fontBody: 'body' } },
]

export const nicheGeneratorInput = (topic: string, snippets: string[]) => ({
  system: 'You design a video niche profile from a topic and short research snippets. Use only what the snippets and topic support. Do not invent facts.',
  prompt: `Topic: ${topic}\n\nResearch snippets:\n${snippets.slice(0, 8).map((s, i) => `${i + 1}. ${s.slice(0, 300)}`).join('\n')}\n\nReturn the niche profile: name, audience, tone, visualLanguage, pacing (calm|steady|fast|kinetic), formats (short|long), thumbnailStyle, and safetyProfile ("true_crime" if the topic concerns real crimes, suspects or victims; otherwise "standard").`,
})

export function profileFromModel(text: string, base: NicheProfile): { ok: true; profile: NicheProfile } | { ok: false; errors: string[] } {
  const r = parseModelJson<Omit<NicheProfile, 'id' | 'origin' | 'style'>>(text, 'nicheProfile')
  if (!r.ok) return { ok: false, errors: r.errors }
  return { ok: true, profile: { ...base, ...r.value!, id: `gen-${r.value!.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`, origin: 'generated', style: pickStyle(r.value!.pacing, base.style) } }
}
const pickStyle = (p: Pacing, s: StyleProfile): StyleProfile => ({ ...s, transitionIntensity: ({ calm: 1, steady: 2, fast: 3, kinetic: 3 } as const)[p] })

export class PresetStore {
  constructor(private store: StateStore) {}
  async list(): Promise<NicheProfile[]> {
    const ids = (await this.store.get<string[]>('presets:index')) ?? []; const user = await Promise.all(ids.map((id) => this.store.get<NicheProfile>(`preset:${id}`)))
    const saved = user.filter(Boolean) as NicheProfile[]; const overridden = new Set(saved.map((p) => p.id))
    return [...STARTER_PRESETS.filter((p) => !overridden.has(p.id)), ...saved]
  }
  async save(p: NicheProfile): Promise<NicheProfile> {
    const saved = { ...p, origin: p.origin === 'starter' ? ('user' as const) : p.origin }; const ids = new Set((await this.store.get<string[]>('presets:index')) ?? []); ids.add(p.id)
    await this.store.set(`preset:${p.id}`, saved); await this.store.set('presets:index', [...ids]); return saved
  }
  async remove(id: string) { const ids = ((await this.store.get<string[]>('presets:index')) ?? []).filter((x) => x !== id); await this.store.set('presets:index', ids); await this.store.set(`preset:${id}`, undefined) }
}
