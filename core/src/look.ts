/**
 * What he chooses about a video that is not the story: the caption design, the background music and his own recording.
 * It can be changed after the scenes are ready, and after the video is finished, without writing or drawing anything again.
 */
import { MUSIC } from './music'
export const FILM_CAPTIONS = ['auto', 'pop', 'box', 'clean', 'fill', 'one', 'comic', 'type', 'glow', 'marker', 'plate', 'none'] as const
/** mix: the colour changes from phrase to phrase, and danger is red, money is green, love is pink */
export const CAPTION_COLORS = ['mix', 'yellow', 'green', 'red', 'blue', 'pink', 'orange', 'white'] as const
export const CAPTION_HEX: Record<(typeof CAPTION_COLORS)[number], string> = { mix: 'conic-gradient(#FFD93B 0 25%, #3DF07A 0 50%, #FF5FB0 0 75%, #FF9A2E 0)', yellow: '#FFD93B', green: '#3DF07A', red: '#FF4438', blue: '#38A8FF', pink: '#FF5FB0', orange: '#FF9A2E', white: '#FFFFFF' }
export interface Captions { style: (typeof FILM_CAPTIONS)[number]; color: (typeof CAPTION_COLORS)[number]; place: 'low' | 'middle'; size: 'small' | 'normal' | 'big' }
/** A file he sent from his phone. The address holds an unguessable key; the studio's machine fetches it from there. */
export interface Upload { url: string; name: string }
/** track: 'auto' = the studio's own music that follows the story, 'none', the id of a track on the shelf, or 'mine' with a file */
export interface MusicPick { track: string; level: 'soft' | 'normal' | 'loud'; mine?: Upload }
export interface FilmLook { captions?: Captions; music?: MusicPick }
const one = <T extends string>(v: unknown, of: readonly T[], d: T): T => (of.includes(v as T) ? (v as T) : d)
export function checkUpload(v: unknown): Upload | undefined {
  const o = v as Partial<Upload> | undefined; if (!o || typeof o.url !== 'string' || !/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}\/f\/[0-9a-f]{32}$/.test(o.url)) return undefined
  return { url: o.url, name: (typeof o.name === 'string' ? o.name : 'recording').replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(0, 80) || 'recording' }
}
export function checkLook(raw: unknown): FilmLook {
  const o = (raw && typeof raw === 'object' ? raw : {}) as { captions?: Partial<Captions>; music?: Partial<MusicPick> }, out: FilmLook = {}
  if (o.captions && typeof o.captions === 'object') out.captions = { style: one(o.captions.style, FILM_CAPTIONS, 'auto'), color: one(o.captions.color, CAPTION_COLORS, 'yellow'), place: one(o.captions.place, ['low', 'middle'] as const, 'low'), size: one(o.captions.size, ['small', 'normal', 'big'] as const, 'normal') }
  if (o.music && typeof o.music === 'object') { const mine = checkUpload(o.music.mine), t = o.music.track, track = t === 'mine' ? (mine ? 'mine' : 'auto') : t === 'none' || MUSIC.some((m) => m.id === t) ? (t as string) : 'auto'; out.music = { track, level: one(o.music.level, ['soft', 'normal', 'loud'] as const, 'normal'), ...(track === 'mine' ? { mine } : {}) } }
  return out
}
/** The composer asks for this credit in the description; it is what makes the track free to use on a monetised video. */
export function musicCredit(m?: MusicPick): string { const t = MUSIC.find((x) => x.id === m?.track); return t ? `"${t.title}" Kevin MacLeod (incompetech.com)\nLicensed under Creative Commons: By Attribution 4.0\nhttps://creativecommons.org/licenses/by/4.0/` : '' }
const CREDIT = /\n*Music:\n"[^\n]*Kevin MacLeod[^\n]*\n[^\n]*\n[^\n]*/g
export const withCredit = (description: string, m?: MusicPick) => { const d = description.replace(CREDIT, ''), c = musicCredit(m); return c ? `${d.slice(0, 4700)}\n\nMusic:\n${c}` : d }
