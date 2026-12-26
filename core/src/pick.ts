/**
 * "Recommended": every choice he leaves alone is decided for this video (kind, look, narrator, captions, music). He can change any of them before and after.
 * A model reads the idea and picks from the fixed lists; plain rules decide when no model answers. What was picked is kept in the record, so the app can mark it.
 */
import type { Ask } from './research'
import { DRAWN, FILM_STYLES, NARRATORS, type Drawn, type FilmInput, type FilmStyle } from './film'
import { FILM_CAPTIONS, type Captions, type MusicPick } from './look'
import { MUSIC, MUSIC_MOODS } from './music'
import { isBodyIdea } from './body'
export const AUTO_FIELDS = ['truth', 'style', 'drawn', 'voice', 'captions', 'music'] as const
export type AutoField = (typeof AUTO_FIELDS)[number]
export interface Picks { truth: FilmInput['truth']; style: FilmStyle; drawn: Drawn; voice: string; captions: Captions; music: MusicPick; why: string }
type Mood = (typeof MUSIC_MOODS)[number]
export const VOICE_NOTES: Record<string, string> = { am_michael: 'US man, steady storyteller', am_fenrir: 'US man, intense', am_puck: 'US man, lively and light', am_echo: 'US man, plain and calm', am_onyx: 'US man, deep and dark', bm_george: 'British man, documentary', bm_fable: 'British man, storybook', bm_lewis: 'British man, grave', af_heart: 'US woman, warm', af_bella: 'US woman, bold', af_nicole: 'US woman, soft whisper', af_sarah: 'US woman, clear explainer', af_aoede: 'US woman, bright', bf_emma: 'British woman, elegant', bf_isabella: 'British woman, serious' }
const CAP_NOTES = 'pop = bold white with one bright word (all-round Shorts), box = bright box behind the spoken word (facts, news), clean = calm small text (serious long videos), fill = words fill with colour (songs, lists), one = one huge word at a time (very fast hooks), comic = funny, type = typewriter paper (crime files, letters), glow = neon (night, tech, horror), marker = marker stroke (tips, school), plate = dark plate (busy photos)'
const cut = (n: number, k: string) => { let h = 0; for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % n }
/** Long real-picture videos have their own score, written for the story's moods (no song from the shelf fits a whole documentary), and one caption look, so a channel is recognised. */
const ownScore = <T extends { style: FilmStyle; music?: MusicPick; captions?: Captions }>(p: T, format: string): T => (p.style === 'real' && format === 'long' ? { ...p, music: { track: 'auto', level: 'normal' }, captions: { style: 'box', color: 'red', place: 'low', size: 'normal' } } : p)
/** Same mood, different video, different track: the idea itself decides which one, so a channel does not repeat one song. */
export const trackFor = (mood: Mood, seed: string): string => { const L = MUSIC.filter((m) => m.mood === mood); return L[cut(L.length, seed)]?.id ?? 'auto' }
/** Captions carry several colours by default. Only the neon design keeps one, and it follows the mood, so videos never all come out in the same colour. */
export const hueFor = (style: Captions['style'], mood: Mood): Captions['color'] => (style !== 'glow' ? 'mix' : ({ dark: 'red', mystery: 'orange', tense: 'yellow', sad: 'pink', epic: 'orange', funny: 'yellow', upbeat: 'green' } as Partial<Record<Mood, Captions['color']>>)[mood] ?? 'yellow')
/** The rules. First match wins. */
export function rulePicks(idea: string, tone = ''): Picks {
  const t = `${idea} ${tone}`.toLowerCase(), h = (re: RegExp) => re.test(t), cap = (style: Captions['style'], color: Captions['color']): Captions => ({ style, color, place: 'low', size: 'normal' })
  const truth: FilmInput['truth'] = h(/\b(true story|real story|in (1[0-9]|20)\d\d|history of|who (was|were|invented)|disappearance of|case of|the fall of|collapse of|bankrupt|empire|world war|founder|unsolved|facts?)\b/) ? 'true' : h(/\b(why (you|people|we)|how to|signs|habits?|psychology|tips|ways to|stop doing|save money|explained|works?)\b/) ? 'advice' : 'story'
  const drawn: Drawn = h(/\b(funny|comedy|prank|silly|joke|awkward|random facts?|did you know)\b/) ? 'doodle' : h(/\b(horror|scary|ghost|haunt\w*|creepy|murder|crime|killer|drama|betray\w*|cheat\w*|revenge|school|family|love|dating|relationship|heartbreak|marriage)\b/) ? 'cartoon' : truth === 'advice' ? 'modern' : 'classic'
  const P = (style: FilmStyle, voice: string, captions: Captions, mood: Mood): Picks => ({ truth, style, drawn, voice, captions, music: { track: trackFor(mood, idea), level: 'normal' }, why: '' })
  if (h(/\b(funny|comedy|prank|silly|joke|awkward)\b/)) return P('stick', 'am_puck', cap('comic', 'mix'), 'funny')
  if (isBodyIdea(t)) return { ...P('body', 'am_michael', cap('box', 'mix'), 'tense'), truth: 'true' }
  if (h(/\b(horror|scary|ghost|haunt|creepy|demon|nightmare|monster)/)) return P('blocky', 'am_onyx', cap('glow', 'red'), 'dark')
  if (h(/\b(murder|crime|killer|detective|missing|heist|robbery|fraud|scam|disappear)/)) return P(truth === 'true' ? 'real' : 'blocky', 'am_michael', cap(truth === 'true' ? 'box' : 'type', 'mix'), 'mystery')
  if (h(/\b(love|dating|relationship|heartbreak|marriage|ex)\b/)) return P('stick', 'af_heart', cap('pop', 'mix'), 'sad')
  if (truth === 'true') return P('real', 'bm_george', cap('box', 'mix'), h(/\b(war|empire|battle|king|warrior)/) ? 'epic' : 'mystery')
  if (truth === 'advice') return P('stick', 'af_sarah', cap('pop', 'mix'), 'upbeat')
  return P('blocky', 'am_michael', cap('pop', 'mix'), 'tense')
}
/** Decides whatever is still open. `lean` is what a found topic already settled. */
export async function pickFor(ask: Ask, input: FilmInput, key = 'pick'): Promise<{ input: FilmInput; picks: Picks }> {
  const rule = rulePicks(`${input.idea} ${input.lines?.slice(0, 400) ?? ''}`, input.tone), open = input.auto ?? []; let p: Picks = rule
  if (open.length) try {
    const r = await ask<Record<string, string>>(key, 'filmPick', { system: 'You are the creative director of a faceless YouTube studio. Choose what will hold viewers of THIS video. Reply with ONE JSON object only.', prompt: `VIDEO: ${input.idea}\nLENGTH: ${input.format === 'short' ? 'a Short under a minute' : `${input.minutes ?? 6} minutes`}\n${input.channel ? `CHANNEL: ${input.channel}\n` : ''}${input.tone ? `TONE: ${input.tone}\n` : ''}${input.lines ? `SCRIPT: ${input.lines.slice(0, 1500)}\n` : ''}${AUTO_FIELDS.filter((f) => !open.includes(f) && f !== 'captions' && f !== 'music').map((f) => `ALREADY CHOSEN ${f}: ${input[f]}\n`).join('')}
Choose one value for each:
truth: true (it says real people, places or events; every fact will be searched and checked) | story (invented) | advice (psychology, money, habits, how things work)
style: stick (drawn stickman scenes: comedy, psychology, relationships, advice, simple stories) | blocky (blocky 3D characters and sets: drama, horror, action, invented stories with places to walk through) | real (real photos and clips: true events, history, places, companies, nature, science) | body (3D journey inside the human body: organs, blood, nerves, germs, what happens inside you. Only when nearly every line happens INSIDE the body, not for habits, feelings or people)
drawn (how the stickman people look, used when style is stick): classic (dressed cartoon people with big round eyes: general stories) | modern (clean white faces, small eyes, caps, hoodies and sneakers: psychology, habits, money, self improvement) | cartoon (messy hair, strong eyebrows, open jackets, cargo trousers: drama, relationships, family, crime, emotion) | doodle (loud cartoon stickmen with big overlapping eyes, wide mouths, black arms and legs: comedy, pranks, chaos, quick facts, silly what-ifs)
voice: ${NARRATORS.map((v) => `${v} (${VOICE_NOTES[v]})`).join(', ')}
captions: ${CAP_NOTES}
music: ${MUSIC_MOODS.join(', ')}
why: one short plain sentence, under 20 words, saying why this look, voice and music fit this video. No code names.`, maxTokens: 400 }, { prefer: ['groq_120b', 'gemini', 'groq', 'gemini_35', 'gemini_3f'] })
    const one = <T extends string>(v: unknown, of: readonly T[], d: T): T => { const n = String(v ?? '').toLowerCase().trim(); return of.includes(n as T) ? (n as T) : d }
    const mood = one<Mood>(r.music, MUSIC_MOODS, MUSIC.find((m) => m.id === rule.music.track)?.mood ?? 'mystery'), capStyle = one(r.captions, FILM_CAPTIONS.filter((c) => c !== 'none' && c !== 'auto'), rule.captions.style)
    p = { truth: one(r.truth, ['true', 'story', 'advice'] as const, rule.truth), style: one<FilmStyle>(r.style, FILM_STYLES, rule.style), drawn: one<Drawn>(r.drawn, DRAWN, rule.drawn), voice: one<string>(r.voice, NARRATORS, rule.voice), captions: { ...rule.captions, style: capStyle, color: hueFor(capStyle, mood) }, music: { track: trackFor(mood, input.idea), level: 'normal' }, why: String(r.why ?? '').replace(/[a-z]{2}_[a-z]+/g, 'this voice').replace(/\s+/g, ' ').trim().slice(0, 160) }
  } catch { /* the rules stand */ }
  p = ownScore({ ...p, style: open.includes('style') ? p.style : input.style }, input.format)
  const got = Object.fromEntries(open.map((f) => [f, p[f]])) as Partial<Pick<FilmInput, AutoField>>; const { auto: _, ...rest } = input
  return { input: { ...rest, ...got }, picks: p }
}
