/**
 * Film studio brain: idea -> story with speakers -> scene plan -> publish pack. Works for any niche, in three looks (stickman, blocky 3D, real images).
 * Free models are unreliable, so nothing they return is trusted: every reply is normalised against fixed lists, holes are filled by plain rules, and a scene
 * plan always exists even when every model fails. The players in film/web read the result; film/web/src/places.js holds the same place and role names (a test compares them).
 */
import type { Ask } from './research'
import { SCHEMAS } from './schemas'

export const FILM_PLACES = ['living_room', 'bedroom', 'kitchen', 'office', 'classroom', 'shop', 'hospital', 'courtroom', 'lab', 'control_room', 'prison', 'street', 'city', 'park', 'forest', 'farm', 'beach', 'desert', 'ancient_town', 'war_camp', 'space', 'stage'] as const
export const FILM_ROLES = ['man', 'woman', 'boy', 'girl', 'old_man', 'old_woman', 'boss', 'businesswoman', 'worker', 'scientist', 'doctor', 'police', 'officer', 'soldier', 'judge', 'king', 'queen', 'villager', 'monk', 'thief', 'astronaut', 'athlete'] as const
export const FILM_POSES = ['stand', 'think', 'point', 'shrug', 'cheer', 'shock', 'step_back', 'reach', 'stop', 'hands_on_hips', 'arms_crossed', 'wave', 'phone_call', 'hold', 'drink', 'show_book', 'sit', 'sit_worried', 'collapse', 'sad', 'angry_point', 'hope', 'facepalm', 'stare', 'walk', 'run', 'lie'] as const
export const FILM_FEELS = ['calm', 'tired', 'happy', 'worried', 'scared', 'shock', 'determined', 'skeptic', 'relief', 'sad', 'hopeful', 'angry'] as const
export const FILM_HOLDS = ['paper', 'phone', 'money', 'key', 'box', 'letter', 'torch', 'mug'] as const
export const FILM_SOUNDS = ['boom', 'hit', 'slam', 'whoosh', 'pop', 'ping', 'click', 'ring', 'siren', 'heartbeat', 'ticks', 'shine', 'sparkle', 'sigh', 'paper', 'shutter', 'powerdown', 'glitch', 'riser', 'buzz', 'clatter'] as const
export const FILM_MOODS = ['think', 'calm', 'tension', 'dread', 'warm', 'comic', 'epic', 'upbeat', 'silence'] as const
export const FILM_ICONS = ['idea', 'money', 'heart', 'star', 'question', 'danger', 'check', 'cross', 'time', 'home'] as const
const MOVES = ['push_in', 'pull_out', 'pan_left', 'pan_right', 'still', 'shake', 'rise'] as const, CAMS = ['wide', 'medium', 'close'] as const, TIMES = ['day', 'night', 'sunset'] as const, CUTS = ['cut', 'whip', 'flash', 'zoom', 'iris', 'glitch'] as const, CARDS = ['clock', 'number', 'versus', 'map', 'list'] as const, LOOKS = ['film', 'cold', 'warm', 'mono', 'dark'] as const

export type FilmStyle = 'stick' | 'blocky' | 'real'
export type FilmFormat = 'short' | 'long'
export interface FilmInput { idea: string; format: FilmFormat; style: FilmStyle; minutes?: number; truth: 'true' | 'story' | 'advice'; channel?: string; tone?: string; voice?: string; hero?: { role?: string; skin?: string; hair?: string }; lines?: string }
export interface CastMember { id: string; role: string; skin: string; hair: string; voice: string; speed?: number }
export interface StoryLine { who: string; text: string }
export interface FilmStory { titles: string[]; hooks: string[]; cast: CastMember[]; lines: StoryLine[] }
export interface FilmPerson { who: string; at: 'left' | 'center' | 'right'; pose: string; feel: string; hold?: string; faces?: string; enter?: string; then?: { word?: string; pose?: string; feel?: string } }
export interface FilmShow { type: 'label' | 'big' | 'stamp' | 'thought' | 'speech'; text?: string; icon?: string; who?: string; word?: string }
export type FilmCard = { type: string; [k: string]: unknown }
export interface FilmScene { line: number; word?: string; place: string; time: string; light?: string; screen?: string; camera: string; move: string; focus?: string; people: FilmPerson[]; show: FilmShow[]; cut: string; sound: { word?: string; sound: string }[]; card?: FilmCard; image?: { search: string; alt?: string[]; kind: 'photo' | 'clip'; effect?: string; look?: string; pick?: number } }
export interface Storyboard { style: FilmStyle; format: '9:16' | '16:9'; cast: CastMember[]; title_card?: { top: string; main: string }; scenes: FilmScene[]; music: { line: number; mood: string }[] }
export interface FilmPack { titles: string[]; description: string; tags: string[]; hashtags: string[]; pinned: string; thumbs: { text: string; scene: number }[]; title_card?: { top: string; main: string } }

export const wordsOf = (s: string) => s.trim().split(/\s+/).filter(Boolean)
const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
const has = (l: readonly string[], v: unknown): string | undefined => { const n = norm(v); return l.includes(n) ? n : undefined }
/** a listed value, a known synonym, a listed value that appears inside the reply, or the default */
const pick = (l: readonly string[], v: unknown, syn: Record<string, string>, d: string): string => { const n = norm(v); if (!n) return d; return has(l, n) ?? (syn[n] && l.includes(syn[n]) ? syn[n] : undefined) ?? l.find((x) => n.split('_').includes(x)) ?? Object.entries(syn).find(([k]) => n.includes(k))?.[1] ?? d }
const PLACE_SYN: Record<string, string> = { home: 'living_room', house: 'living_room', apartment: 'living_room', room: 'living_room', boardroom: 'office', meeting: 'office', bank: 'office', studio: 'office', school: 'classroom', university: 'classroom', store: 'shop', market: 'shop', supermarket: 'shop', restaurant: 'shop', clinic: 'hospital', court: 'courtroom', laboratory: 'lab', factory: 'lab', server: 'control_room', bunker: 'control_room', command: 'control_room', jail: 'prison', cell: 'prison', road: 'street', neighborhood: 'street', town: 'street', downtown: 'city', skyline: 'city', garden: 'park', jungle: 'forest', woods: 'forest', mountain: 'forest', village: 'ancient_town', castle: 'ancient_town', palace: 'ancient_town', kingdom: 'ancient_town', rome: 'ancient_town', egypt: 'desert', pyramid: 'desert', island: 'beach', sea: 'beach', ocean: 'beach', ship: 'beach', battlefield: 'war_camp', battle: 'war_camp', army: 'war_camp', moon: 'space', planet: 'space', abstract: 'stage', studio_background: 'stage', plain: 'stage', countryside: 'farm', field: 'farm' }
const ROLE_SYN: Record<string, string> = { male: 'man', guy: 'man', narrator: 'man', husband: 'man', father: 'man', female: 'woman', wife: 'woman', mother: 'woman', kid: 'boy', child: 'boy', son: 'boy', daughter: 'girl', grandfather: 'old_man', grandpa: 'old_man', elder: 'old_man', grandmother: 'old_woman', grandma: 'old_woman', ceo: 'boss', manager: 'boss', businessman: 'boss', founder: 'boss', banker: 'boss', lawyer: 'boss', politician: 'boss', president: 'boss', engineer: 'worker', builder: 'worker', farmer: 'villager', peasant: 'villager', professor: 'scientist', teacher: 'scientist', nurse: 'doctor', cop: 'police', detective: 'police', guard: 'police', general: 'officer', commander: 'officer', captain: 'officer', colonel: 'officer', warrior: 'soldier', emperor: 'king', pharaoh: 'king', prince: 'king', princess: 'queen', empress: 'queen', priest: 'monk', robber: 'thief', criminal: 'thief', hacker: 'thief', scammer: 'thief', runner: 'athlete', player: 'athlete', merchant: 'villager', servant: 'villager', sailor: 'worker', pilot: 'officer' }
const POSE_SYN: Record<string, string> = { talk: 'stand', speak: 'stand', idle: 'stand', look: 'stare', listen: 'stand', surprised: 'shock', jump: 'cheer', celebrate: 'cheer', scared: 'step_back', recoil: 'step_back', confused: 'shrug', angry: 'angry_point', shout: 'angry_point', yell: 'angry_point', cry: 'sad', crying: 'sad', phone: 'phone_call', call: 'phone_call', read: 'show_book', write: 'sit', type: 'sit', typing: 'sit', sleep: 'lie', dead: 'lie', fall: 'collapse', kneel: 'collapse', give: 'reach', hand: 'reach', grab: 'reach', pray: 'hope', panic: 'sit_worried', drinking: 'drink', walking: 'walk', running: 'run', escape: 'run' }
const FEEL_SYN: Record<string, string> = { neutral: 'calm', serious: 'determined', confident: 'determined', surprised: 'shock', shocked: 'shock', amazed: 'shock', anxious: 'worried', nervous: 'worried', afraid: 'scared', terrified: 'scared', excited: 'happy', proud: 'happy', smile: 'happy', doubt: 'skeptic', suspicious: 'skeptic', confused: 'skeptic', curious: 'skeptic', upset: 'sad', furious: 'angry', mad: 'angry', exhausted: 'tired', relieved: 'relief', hope: 'hopeful' }
const SOUND_SYN: Record<string, string> = { explosion: 'boom', bang: 'boom', crash: 'clatter', impact: 'hit', thud: 'slam', door: 'slam', swoosh: 'whoosh', swish: 'whoosh', bell: 'ping', ding: 'ping', notification: 'ping', keyboard: 'click', typing: 'click', phone: 'ring', alarm: 'siren', police: 'siren', clock: 'ticks', tick: 'ticks', magic: 'sparkle', money: 'shine', coin: 'shine', cash: 'shine', camera: 'shutter', page: 'paper', error: 'buzz', suspense: 'riser', breath: 'sigh', static: 'glitch', shutdown: 'powerdown' }

/** Voices, spread so two speakers never share one. All are Kokoro ids. */
const VOICES = { m: ['am_fenrir', 'am_puck', 'bm_george', 'am_eric', 'bm_fable'], f: ['af_bella', 'af_kore', 'bf_emma', 'af_sarah', 'af_nicole'], old_m: ['bm_george', 'am_onyx'], old_f: ['bf_emma', 'bf_isabella'] }
const FEMALE = new Set(['woman', 'girl', 'old_woman', 'businesswoman', 'queen'])
export const NARRATORS = ['am_michael', 'af_heart', 'am_fenrir', 'af_bella', 'bm_george', 'bf_emma'] as const

export function normaliseCast(raw: unknown, input: FilmInput): CastMember[] {
  const skins = ['light', 'tan', 'brown', 'dark'], hairs = ['black', 'brown', 'blonde', 'red', 'grey', 'white'], used = new Set<string>([input.voice ?? 'am_michael']), out: CastMember[] = []
  for (const [i, c] of (Array.isArray(raw) ? raw : []).slice(0, 6).entries()) {
    if (!c || typeof c !== 'object') continue; const o = c as Record<string, unknown>; const id = norm(o.id || o.name).toUpperCase().replace(/_/g, '').slice(0, 14); if (!id || id === 'N' || id === 'NARRATOR' || out.some((x) => x.id === id)) continue
    const role = i === 0 && input.hero?.role ? input.hero.role : pick(FILM_ROLES, o.role, ROLE_SYN, 'man'); const pool = role.startsWith('old_') ? (FEMALE.has(role) ? VOICES.old_f : VOICES.old_m) : FEMALE.has(role) ? VOICES.f : VOICES.m; const voice = pool.find((v) => !used.has(v)) ?? [...VOICES.m, ...VOICES.f].find((v) => !used.has(v))!; used.add(voice)
    out.push({ id, role, skin: (i === 0 && input.hero?.skin) || has(skins, o.skin) || skins[(i * 2 + id.length) % 4], hair: (i === 0 && input.hero?.hair) || has(hairs, o.hair) || (role.startsWith('old_') ? 'grey' : hairs[(i + id.length) % 3]), voice })
  }
  if (!out.length) out.push({ id: 'HERO', role: input.hero?.role ?? 'man', skin: input.hero?.skin ?? 'tan', hair: input.hero?.hair ?? 'black', voice: VOICES.m[0] })
  return out
}
const clean = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s*[\u2014\u2013]\s*/g, ', ').replace(/\*+|_{2,}|#+\s*/g, '').replace(/\([^)]*\)|\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim()
export function normaliseLines(raw: unknown, cast: CastMember[]): StoryLine[] {
  const ids = new Map(cast.map((c) => [c.id, c.id])); const out: StoryLine[] = []
  for (const l of Array.isArray(raw) ? raw : []) { const o = l as Record<string, unknown>; const text = clean(String(o?.text ?? '')).replace(/^"(.*)"$/, '$1'); if (!text) continue; const w = norm(o.who).toUpperCase().replace(/_/g, ''); const who = ids.get(w) ?? 'N'
    // long lines are cut at sentence ends so a scene can start on each of them
    const parts = wordsOf(text).length > 30 ? text.match(/[^.!?]+[.!?]+["']?|\S[^.!?]*$/g) ?? [text] : [text]; let buf = ''
    for (const p of parts) { if (buf && wordsOf(buf + p).length > 24) { out.push({ who, text: buf.trim() }); buf = '' } buf += p } if (buf.trim()) out.push({ who, text: buf.trim() }) }
  return out
}
/** "NAME: words" lines as the owner types them back from the phone. A line without a known name is the narrator's. */
export function parseEdited(text: string, cast: CastMember[]): StoryLine[] {
  return normaliseLines(text.split(/\n+/).map((l) => { const m = /^\s*([A-Za-z][A-Za-z0-9 _]{0,18})\s*:\s*(.+)$/.exec(l); const id = m && norm(m[1]).toUpperCase().replace(/_/g, ''); return m && (id === 'NARRATOR' || id === 'N' || cast.some((c) => c.id === id)) ? { who: id === 'NARRATOR' ? 'N' : id, text: m[2] } : { who: 'N', text: l } }), cast)
}
export const linesText = (l: StoryLine[]) => l.map((x) => `${x.who === 'N' ? 'NARRATOR' : x.who}: ${x.text}`).join('\n')
export const storySeconds = (l: StoryLine[]) => Math.round(l.reduce((a, x) => a + wordsOf(x.text).length, 0) / 2.75 + l.length * 0.12)
export async function storyHash(s: { lines: StoryLine[] }): Promise<string> { const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(linesText(s.lines)))); return [...b].map((x) => x.toString(16).padStart(2, '0')).join('') }

/** Numbers and years in the lines that no source sentence contains. Shown to the owner; the writer gets one chance to remove them. */
const WORDNUM: Record<string, string> = { two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12', twenty: '20', thirty: '30', forty: '40', fifty: '50' }
const nums = (s: string) => [...s.toLowerCase().replace(/(\d),(?=\d)/g, '$1').matchAll(/\d+(?:\.\d+)?/g)].map((m) => m[0])
export function unsourced(lines: StoryLine[], facts: string[]): { line: number; number: string }[] {
  const src = new Set(facts.flatMap((f) => [...nums(f), ...f.toLowerCase().split(/[^a-z]+/).map((w) => WORDNUM[w]).filter(Boolean)])); const out: { line: number; number: string }[] = []
  lines.forEach((l, i) => { for (const n of nums(l.text)) if (!src.has(n) && !src.has(String(+n)) && +n > 1) out.push({ line: i, number: n }) }); return out
}
const FILLER = /\b(in this video|welcome back|don'?t forget to (like|subscribe)|smash that|without further ado|buckle up|let'?s dive in|dive into|little did (he|she|they|we) know|in conclusion|a testament to|game[- ]changer|mind[- ]blowing)\b/i
export function storyProblems(l: StoryLine[], input: FilmInput): string[] {
  const p: string[] = [], w = l.reduce((a, x) => a + wordsOf(x.text).length, 0), target = targetWords(input); if (w < target * 0.7) p.push(`It is too short: ${w} words, it needs about ${target}.`); if (w > target * 1.35) p.push(`It is too long: ${w} words, it needs about ${target}.`)
  const hook = l[0]?.text ?? ''; if (wordsOf(hook).length > 18) p.push('The first line is longer than 18 words. Make it one short, concrete shock.'); if (/^(have you ever|did you know|imagine|picture this|what if i told)/i.test(hook)) p.push('The first line starts like every other video. Start inside the event with a specific detail.')
  const me = l.filter((x) => x.who === 'N' && /\b(I|I'm|my|me)\b/.test(x.text)); if (me.length && me.length < l.length * 0.6) p.push(`The narrator says "I" or "my" in "${me[0].text.slice(0, 60)}". The narrator tells it in the third person.`); const seen = new Set<string>(); for (const x of l) { const n = norm(x.text); if (seen.has(n)) { p.push(`This line is said twice: "${x.text.slice(0, 60)}"`); break } seen.add(n) }
  const f = l.find((x) => FILLER.test(x.text)); if (f) p.push(`Remove the filler phrase in: "${f.text.slice(0, 80)}"`); return p
}
export const targetWords = (i: FilmInput) => (i.format === 'short' ? 125 : Math.round(Math.min(15, Math.max(3, i.minutes ?? 8)) * 150))

const STORY_SYSTEM = `You write scripts for narrated YouTube videos that people watch to the end. Reply with ONE JSON object only.
HOW A GOOD SCRIPT WORKS
- One person wants or faces one thing. Something goes wrong. It gets worse. A surprise changes what we thought. It ends.
- Line 1 is a strange, concrete fact or action from the story, under 15 words, told by the narrator. It makes the viewer ask "why?" or "what happened?". It never gives away the ending.
- Line 2 adds pressure. It does not explain or repeat line 1.
- Each line is a consequence of the line before it ("but", "so", "because", "then"). If two lines can swap places, rewrite them.
- The narrator is ONE voice in the third person (he, she, they) from start to end. The narrator never says "I".
- Characters speak only when a real person would say it out loud, 2 to 8 words, to someone in the scene. 1 to 4 such lines in a short video. They never describe their own feelings or explain the story.
- Plain spoken English a 12-year-old follows. Short sentences with real verbs. Name things exactly: not "the art", but "a small painting of a girl in red".
- Explain anything a stranger would not know, in a few words.
- The last line is the payoff: short, surprising, and it makes the first line mean something new. Never repeat the first line. Never sum up.
- No questions to the viewer at the start, no "imagine", no "little did he know", no "subscribe", no stage directions, no emojis.

EXAMPLE OF THE RIGHT QUALITY (fiction). Learn the rhythm; never reuse its names, objects or plot:
N: Dayo paid ten dollars for a locked trunk, and it cost him his house.
SELLER: Never open it at night.
N: He laughed, dragged it home, and opened it at midnight.
N: Inside was one old photo of a house. His house.
DAYO: But I moved here last week!
N: On the back, somebody had written: he is still behind the wall.
N: So Dayo took a hammer to the bedroom wall.
N: Behind it was a tiny room, a chair, and a plate of food.
N: The food was still warm.

EXAMPLE OF THE RIGHT QUALITY (true story):
N: One night in 1983, a siren told this man the world was about to end.
N: His screen said America had fired a nuclear missile. Then four more.
N: His job was to report it. And Moscow could fire back.
OFFICER: Only five? Nobody starts a war with five.
N: So he picked up the phone and said it was a false alarm. He was guessing.
N: If he was wrong, the first bomb was minutes away.
N: He waited. Nothing came.
N: The satellites had seen sunlight on clouds.
N: He saved the world by not doing his job.`
const TRUTH: Record<FilmInput['truth'], string> = { true: 'This is a TRUE story. Use ONLY the facts listed below. Do not add numbers, dates, names, quotes or events that are not in them. Tell it as ONE story in time order about a person and a decision, not as a list of facts. Use at most 5 numbers, only ones that make the story stronger, and copy what each number measures exactly. If a character speaks, it only restates a listed fact in plain words.', story: 'This is an ORIGINAL fictional story. Invent it. Do not present it as real news and do not use real people.', advice: 'This is an explainer or advice video. Tell it as one everyday situation between two named people that proves the point: show the problem happen, show why it happens, then show the exact words or action that fixes it. The viewer must be able to use it today. Do not invent statistics, studies, quotes or named experts. For health, money or law, stay general and say when to see a professional.' }
const castNote = `cast: every character who appears, with first names that fit the setting (invent fresh ones for fiction). id = one short name in capitals. role must be one of: ${FILM_ROLES.join(', ')}. skin: light, tan, brown or dark (fit the setting). hair: black, brown, blonde, red, grey or white. Use "N" as who for the narrator.`
export interface StoryCtx { facts?: string[]; note?: string; previous?: StoryLine[]; key?: string }

export async function writeStory(ask: Ask, input: FilmInput, c: StoryCtx = {}): Promise<{ story: FilmStory; problems: string[]; unsourced: { line: number; number: string }[] }> {
  const k = c.key ?? 'story', facts = c.facts ?? [], head = `VIDEO IDEA: ${input.idea}\n${input.channel ? `CHANNEL: ${input.channel}\n` : ''}${input.tone ? `TONE: ${input.tone}\n` : ''}${input.hero?.role ? `MAIN CHARACTER ROLE: ${input.hero.role}\n` : ''}${TRUTH[input.truth]}\n${facts.length ? `FACTS:\n${facts.slice(0, 40).map((f, i) => `${i + 1}. ${f}`).join('\n')}\n` : ''}`, change = c.note ? `\nThe owner read the last version and wants this changed: "${c.note.slice(0, 500)}"\nLAST VERSION:\n${linesText(c.previous ?? []).slice(0, 7000)}\n` : ''
  const target = targetWords(input); const PREFER = { prefer: ['gemini_38', 'gemini_37', 'groq_120b', 'gemini'] }; let titles: string[] = [], hooks: string[] = [], cast: CastMember[] = [], lines: StoryLine[] = []
  if (input.lines?.trim() && !c.note) { cast = normaliseCast([], input); const names = [...new Set([...input.lines.matchAll(/^\s*([A-Z][A-Za-z0-9 ]{1,14}):/gm)].map((m) => m[1]))].filter((n) => !/^narrator$/i.test(n)); if (names.length) cast = normaliseCast(names.map((n) => ({ id: n, role: 'man' })), input); lines = parseEdited(input.lines, cast); return { story: { titles, hooks, cast, lines }, problems: [], unsourced: unsourced(lines, facts) } }
  if (input.format === 'short') {
    const shape = `\n${castNote}\nAlso give 3 titles (under 50 characters, specific to this story, each a different angle) and 3 different possible first lines in "hooks"; the script starts with the strongest.\nJSON: {"titles":["","",""],"hooks":["","",""],"cast":[{"id":"FIRSTNAME","role":"","skin":"","hair":""}],"lines":[{"who":"N","text":""},{"who":"FIRSTNAME","text":""}]}`, size = `${Math.round(target * 0.85)} to ${Math.round(target * 1.1)} words in total, 10 to 15 lines`
    // 1. a plan, so the story has a shape before it has words
    let plan = ''; try { const o = await ask<{ cast: { id: string; role: string }[]; hooks?: string[]; parts: { title: string; covers: string; ends_on?: string }[] }>(`${k}:plan`, 'filmOutline', { system: STORY_SYSTEM, prompt: `${head}${change}\nPlan a 40-second video in 5 beats: 1 the strange opening moment, 2 the pressure, 3 it gets worse, 4 the turn nobody expects, 5 the payoff that changes what beat 1 meant. Think of three different turns and keep the one a viewer would tell a friend about. It must make sense.\n${castNote} Use 1 or 2 characters.\nJSON: {"hooks":["three possible first lines"],"cast":[{"id":"FIRSTNAME","role":"","skin":"","hair":""}],"parts":[{"title":"beat name","covers":"exactly what happens and why","ends_on":"what the viewer now wants to know"}]}`, maxTokens: 4000, effort: 'medium', jsonSchema: SCHEMAS.filmOutline }, PREFER); plan = `\nTHE PLAN (follow it):\n${o.parts.slice(0, 6).map((p, i) => `${i + 1}. ${p.covers}`).join('\n')}\nCAST: ${o.cast.map((x) => `${x.id} (${x.role})`).join(', ')}\nPOSSIBLE FIRST LINES: ${(o.hooks ?? []).join(' | ')}\n` } catch { /* it can be written without one */ }
    type R = { titles?: string[]; hooks?: string[]; cast: unknown; lines: unknown }; const take = (r: R) => { cast = normaliseCast(r.cast, input); lines = normaliseLines(r.lines, cast); if (lines.length > 4 && norm(lines[lines.length - 1].text) === norm(lines[0].text)) lines.pop(); titles = r.titles ?? titles; hooks = r.hooks ?? hooks }
    const prompt = `${head}${change}${plan}\nWrite the YouTube Short: ${size}.${shape}`
    take(await ask<R>(k, 'filmStory', { system: STORY_SYSTEM, prompt, maxTokens: 4500, effort: 'medium', jsonSchema: SCHEMAS.filmStory }, PREFER))
    // 2. a second model edits it hard, 3. rules check it and ask for repairs
    for (let round = 0; round < 3; round++) { const bad = storyProblems(lines, input), un = input.truth === 'true' ? unsourced(lines, facts) : []; if (round && !bad.length && !un.length) break; const before = { cast, lines, titles, hooks }, score = bad.length + un.length
      const list = [...bad, ...un.map((u) => `Line ${u.line + 1} uses the number ${u.number}, which is not in the facts. Remove it or use a listed one.`)]
      try { take(await ask<R>(`${k}:edit${round}`, 'filmStory', { system: STORY_SYSTEM, prompt: `${head}${plan}\nDRAFT:\n${linesText(lines)}\n\nYou are the editor who decides if this gets made. Read it as a stranger who knows nothing. Find every line that is confusing, vague, repeated, out of order, says something a person would never say, breaks a rule above${input.truth === 'true' ? ', or says more than the facts say' : ''}, or could be cut without loss. Fix the logic first, then the words. Make the turn clearer and the last line hit harder.${list.length ? `\nYou must also fix:\n- ${list.join('\n- ')}` : ''}\nThen send the whole finished script: ${size}.${shape}`, maxTokens: 4500, effort: 'medium', jsonSchema: SCHEMAS.filmStory }, { prefer: round % 2 ? PREFER.prefer : ['gemini_38', 'gemini_37', 'groq_120b', 'gemini'] })) } catch { break }
      if (lines.length < 5 || storyProblems(lines, input).length + (input.truth === 'true' ? unsourced(lines, facts).length : 0) > score + (round ? 0 : 1)) ({ cast, lines, titles, hooks } = before) }
  } else {
    const parts = Math.max(3, Math.round(target / 260)); const o = await ask<{ titles?: string[]; hooks?: string[]; cast: unknown; parts: { title: string; covers: string; ends_on?: string }[] }>(`${k}:plan`, 'filmOutline', { system: STORY_SYSTEM, prompt: `${head}${change}\nPlan a ${Math.round(target / 150)}-minute video, one connected story, in exactly ${parts} parts. Part 1 opens on the most surprising moment and makes a promise. Each part must hold something NEW and end on an open question the next part answers. The last part pays off the promise.\n${castNote}\nAlso give 3 titles (under 60 characters) and 3 possible first lines in "hooks".\nJSON: {"titles":["..."],"hooks":["..."],"cast":[...],"parts":[{"title":"2 to 5 words","covers":"what happens, with the specific facts used","ends_on":"the open question"}]}`, maxTokens: 4500, effort: 'medium', jsonSchema: SCHEMAS.filmOutline }, PREFER)
    cast = normaliseCast(o.cast, input); titles = o.titles ?? []; hooks = o.hooks ?? []; lines = []; const P = o.parts.slice(0, parts + 1), per = Math.round(target / P.length)
    for (const [i, p] of P.entries()) { const seen = linesText(lines).slice(-1500), prompt = `${head}\nFULL PLAN:\n${P.map((x, j) => `${j + 1}. ${x.title}: ${x.covers}`).join('\n')}\n\nCAST: ${cast.map((x) => `${x.id} (${x.role})`).join(', ')}, N (narrator)\n${seen ? `THE SCRIPT SO FAR ENDS WITH:\n${seen}\n` : `Start with this hook or a better one: ${hooks[0] ?? ''}\n`}\nWrite part ${i + 1} only ("${p.title}"), about ${per} words, 10 to 20 lines. Go slowly enough that a stranger follows: one event at a time, with what people did, said and lost. Do not repeat anything already said.${p.ends_on && i < P.length - 1 ? ` End on: ${p.ends_on}` : i === P.length - 1 ? ' This is the end: pay off the promise, then stop.' : ''}\nJSON: {"lines":[{"who":"N","text":"..."}]}`
      let part: StoryLine[] = []; for (let round = 0; round < 2; round++) { const r = await ask<{ lines: unknown }>(`${k}:p${i}r${round}`, 'filmLines', { system: STORY_SYSTEM, prompt: round ? `${prompt}\n\nYour last answer had only ${part.reduce((a, x) => a + wordsOf(x.text).length, 0)} words. Write about ${per}, with more specific detail.` : prompt, maxTokens: 4000, effort: 'medium', jsonSchema: SCHEMAS.filmLines }, PREFER); const l = normaliseLines(r.lines, cast); if (l.length >= part.length) part = l; if (part.reduce((a, x) => a + wordsOf(x.text).length, 0) >= per * 0.7) break }
      lines.push(...part) }
  }
  const spoke = new Set(lines.map((l) => l.who)); void spoke
  return { story: { titles: titles.map(clean).filter(Boolean).slice(0, 5), hooks: hooks.map(clean).filter(Boolean).slice(0, 4), cast, lines }, problems: storyProblems(lines, input), unsourced: input.truth === 'true' ? unsourced(lines, facts) : [] }
}

// ---------- scenes
const wantScenes = (l: StoryLine) => { const n = wordsOf(l.text).length; return n > 15 ? 3 : n > 7 ? 2 : 1 }
const wordIn = (w: unknown, text: string): string | undefined => { const n = String(w ?? '').toLowerCase().split(/\s+/)[0].replace(/[^a-z0-9']/g, ''); return n && wordsOf(text).some((x) => x.toLowerCase().replace(/[^a-z0-9']/g, '').startsWith(n)) ? n : undefined }
const short = (s: unknown, n: number) => clean(String(s ?? '')).slice(0, n).trim()
function normCard(raw: unknown): FilmCard | undefined {
  if (!raw || typeof raw !== 'object') return; const o = raw as Record<string, any>, t = has(CARDS, o.type); if (!t) return; const label = short(o.label, 30).toUpperCase() || undefined
  if (t === 'clock') { const m = parseFloat(String(o.minutes)); return m > 0 && m <= 720 ? { type: t, minutes: m, label } : undefined }
  if (t === 'number') { const v = short(o.value, 14); return /\d/.test(v) ? { type: t, value: v, label } : undefined }
  if (t === 'versus') { const q = (x: any) => (x && typeof x === 'object' ? { big: short(x.big, 12).toUpperCase(), label: short(x.label, 26) } : { big: short(x, 12).toUpperCase() }); const a = q(o.left), b = q(o.right); return a.big && b.big ? { type: t, left: a, right: b } : undefined }
  if (t === 'map') { const p = (Array.isArray(o.places) ? o.places : []).map((x: unknown) => short(x, 24)).filter(Boolean).slice(0, 4); return p.length ? { type: t, places: p } : undefined }
  const items = (Array.isArray(o.items) ? o.items : []).map((x: unknown) => short(x, 34)).filter(Boolean).slice(0, 5); return items.length > 1 ? { type: 'list', label, items } : undefined
}
/** One model scene, checked against the lists. `prev` keeps place and people steady when the model leaves them out. */
export function normaliseScene(raw: Record<string, any>, lines: StoryLine[], cast: CastMember[], style: FilmStyle, prev?: FilmScene): FilmScene | null {
  const line = Math.round(Number(raw.line)); const L = lines[line]; if (!L) return null
  const place = pick(FILM_PLACES, raw.place, PLACE_SYN, prev?.place ?? 'stage'); const at = new Set<string>(), who = new Set<string>(); const people: FilmPerson[] = []
  for (const p of (Array.isArray(raw.people) ? raw.people : []).slice(0, 3)) { if (!p || typeof p !== 'object') continue; const id = norm(p.who).toUpperCase().replace(/_/g, ''); const c = cast.find((x) => x.id === id); if (!c || who.has(id)) continue; who.add(id); let a = has(['left', 'center', 'right'], p.at) ?? 'center'; if (at.has(a)) a = ['left', 'right', 'center'].find((x) => !at.has(x))!; at.add(a)
    const q: FilmPerson = { who: id, at: a as FilmPerson['at'], pose: pick(FILM_POSES, p.pose, POSE_SYN, 'stand'), feel: pick(FILM_FEELS, p.feel, FEEL_SYN, 'calm') }; const h = has(FILM_HOLDS, p.hold); if (h) q.hold = h; const e = has(['from_left', 'from_right'], p.enter); if (e) q.enter = e; const f = has(['left', 'right', 'front'], p.faces); if (f) q.faces = f
    if (p.then && typeof p.then === 'object') { const w = wordIn(p.then.word, L.text); if (w) q.then = { word: w, pose: pick(FILM_POSES, p.then.pose, POSE_SYN, q.pose), feel: pick(FILM_FEELS, p.then.feel, FEEL_SYN, q.feel) } } people.push(q) }
  if (people.length === 2 && at.has('center')) { people[0].at = 'left'; people[1].at = 'right' } if (people.length === 1 && raw.camera !== 'wide') people[0].at = 'center'
  if (L.who !== 'N' && !who.has(L.who) && people.length < 3) { people.unshift({ who: L.who, at: people.length ? 'left' : 'center', pose: 'stand', feel: 'calm' }); if (people.length === 2) people[1].at = 'right' }
  const show: FilmShow[] = []; for (const f of (Array.isArray(raw.show) ? raw.show : []).slice(0, 2)) { const t = has(['label', 'big', 'stamp', 'thought', 'speech'], f?.type) as FilmShow['type'] | undefined; if (!t) continue; const text = short(f.text, t === 'big' ? 16 : t === 'stamp' ? 18 : 28), icon = has(FILM_ICONS, f.icon); if (!text && !icon) continue; if (t !== 'thought' && !text) continue; const s: FilmShow = { type: t }; if (text) s.text = t === 'speech' || t === 'thought' ? text : text.toUpperCase(); if (icon && t === 'thought') { s.icon = icon; delete s.text } const w = wordIn(f.word, L.text); if (w) s.word = w; const id = norm(f.who).toUpperCase().replace(/_/g, ''); if (who.has(id)) s.who = id; show.push(s) }
  const sound = (Array.isArray(raw.sound) ? raw.sound : []).slice(0, 2).map((s: any) => ({ sound: pick(FILM_SOUNDS, s?.sound ?? s, SOUND_SYN, ''), word: wordIn(s?.word, L.text) })).filter((s: { sound: string }) => s.sound)
  const out: FilmScene = { line, word: wordIn(raw.word, L.text), place, time: pick(TIMES, raw.time, { evening: 'sunset', dawn: 'sunset', dark: 'night' }, prev?.place === place ? prev.time : 'day'), camera: pick(CAMS, raw.camera, { closeup: 'close', mid: 'medium' }, 'wide'), move: pick(MOVES, raw.move, { zoom_in: 'push_in', zoom_out: 'pull_out' }, 'push_in'), people, show, cut: pick(CUTS, raw.cut, {}, 'cut'), sound }
  const light = has(['red_alert', 'dark'], raw.light); if (light) out.light = light; if (raw.screen && place === 'control_room') out.screen = short(raw.screen, 16).toUpperCase(); const f = norm(raw.focus).toUpperCase(); if (who.has(f)) out.focus = f
  const card = normCard(raw.card); if (card) { out.card = card; out.people = []; out.show = [] }
  if (style === 'real' && !card) { const im = raw.image && typeof raw.image === 'object' ? raw.image : {}; const q = short(im.search, 60); out.image = { search: q || searchFrom(L.text, place), alt: (Array.isArray(im.alt) ? im.alt : []).map((x: unknown) => short(x, 60)).filter(Boolean).slice(0, 2), kind: im.kind === 'clip' ? 'clip' : 'photo', ...(im.effect === 'cutout' ? { effect: 'cutout' } : {}), ...(has(LOOKS, im.look) ? { look: has(LOOKS, im.look) } : {}) }; out.people = []; out.show = out.show.filter((s) => s.type !== 'speech' && s.type !== 'thought') }
  return out
}
const SMALL = new Set('the a an and or but so of in on at to for from with was were is are had has have he she it they his her its their this that then than who what when where why how not no only just very more most one him them been would could will about into over after before said told'.split(' '))
const searchFrom = (t: string, place: string) => { const w = wordsOf(t.toLowerCase().replace(/[^a-z\s]/g, ' ')).filter((x) => x.length > 3 && !SMALL.has(x)); return (w.sort((a, b) => b.length - a.length).slice(0, 2).join(' ') || place.replace('_', ' ')) }

const ACTS: Record<string, RegExp> = { run: /\b(ran|run|runs|escaped?|chased?|raced)\b/i, walk: /\b(walk(s|ed)?|dragged|carried|arrived|left|came|went)\b/i, reach: /\b(grab(s|bed)?|took|take|gave|give|opened|open|touch(ed)?|stole)\b/i, phone_call: /\b(call(s|ed)?|phoned?|rang)\b/i, show_book: /\b(read|book|letter|diary|contract)\b/i, sit: /\b(sat|sit|sitting|worked|typed|wrote|desk)\b/i, angry_point: /\b(shout(ed)?|yelled|screamed|accused|blamed|fired)\b/i, lie: /\b(slept|asleep|unconscious|died)\b/i, shock: /\b(froze|gasped|shocked|suddenly|exploded)\b/i, cheer: /\b(won|celebrated|cheered|laughed)\b/i, facepalm: /\b(mistake|wrong|forgot|failed)\b/i, shrug: /\b(nobody knows?|no idea|why)\b/i, point: /\b(showed|pointed|there was|look)\b/i }
/** Scenes for one line with no model at all. */
export function fallbackScenes(line: number, lines: StoryLine[], cast: CastMember[], style: FilmStyle, prev?: FilmScene): FilmScene[] {
  const L = lines[line], t = L.text, she = /\b(she|her)\b/i.test(t), he = /\b(he|his|him)\b/i.test(t), named = cast.find((c) => t.toUpperCase().includes(c.id)), hero = L.who !== 'N' ? L.who : named?.id ?? (she || he ? cast.find((c) => FEMALE.has(c.role) === she)?.id : undefined) ?? cast[0].id, big = /(\$?(?:\d[\d,.]*\d|\d)\s?(?:%|percent|million|billion|thousand)?)/i.exec(t)?.[1]?.trim(); const guess = pick(FILM_PLACES, wordsOf(t).find((w) => PLACE_SYN[norm(w)] || has(FILM_PLACES, w)) ?? '', PLACE_SYN, prev?.place ?? 'stage')
  const feel = /\b(dead|died|lost|cry|alone|broke)\b/i.test(t) ? 'sad' : /\b(but|suddenly|warning|danger|war|fear|attack|crash)\b/i.test(t) ? 'worried' : /\b(won|rich|saved|finally|love|free)\b/i.test(t) ? 'happy' : /\?$/.test(t) ? 'skeptic' : 'calm', act = Object.entries(ACTS).find(([, r]) => r.test(t))?.[0], pose = act ?? { sad: 'sad', worried: 'step_back', happy: 'cheer', skeptic: 'think', calm: L.who !== 'N' ? 'stand' : ['think', 'point', 'stare', 'hands_on_hips', 'reach', 'arms_crossed'][line % 6] }[feel]!
  const base = normaliseScene({ line, place: guess, camera: ['wide', 'medium', 'wide', 'close'][line % 4], move: ['push_in', 'pan_right', 'pull_out', 'pan_left'][line % 4], people: [{ who: hero, at: 'center', pose, feel }], cut: line && guess !== prev?.place ? 'whip' : 'cut' }, lines, cast, style, prev)!
  if (big && L.who === 'N' && /[\d]{2,}|million|billion|\$|%/.test(big) && !/^(1[0-9]|20)\d\d$/.test(big)) { const words = wordsOf(t), k = words.findIndex((w) => /\d/.test(w)); const after = clean(words.slice(k + 1, k + 4).join(' ')).replace(/[.,!?].*$/, ''); return [base, { ...base, word: words[k].toLowerCase().replace(/[^a-z0-9']/g, ''), people: [], show: [], card: { type: 'number', value: big.replace(/percent/i, '%'), ...(after ? { label: after.toUpperCase().slice(0, 28) } : {}) }, cut: 'zoom', sound: [{ sound: 'hit' }], image: undefined }] }
  return [base]
}
const OTHER_CAM: Record<string, string> = { wide: 'close', medium: 'wide', close: 'wide' }
/** Every line gets a scene, long lines get a change of picture every 6 or so words, cuts vary, the first scene is strong, and at most one siren or red alert runs at a time. */
export function finishScenes(raw: FilmScene[], story: { lines: StoryLine[]; cast: CastMember[] }, style: FilmStyle): FilmScene[] {
  const { lines, cast } = story, out: FilmScene[] = []
  for (let i = 0; i < lines.length; i++) {
    const mine = raw.filter((s) => s.line === i); const words = wordsOf(lines[i].text), idx = (s: FilmScene) => (s.word ? words.findIndex((w) => w.toLowerCase().replace(/[^a-z0-9']/g, '').startsWith(s.word!)) : 0)
    let S = (mine.length ? mine : fallbackScenes(i, lines, cast, style, out[out.length - 1])).map((s) => ({ ...s })).sort((a, b) => idx(a) - idx(b)); S[0].word = undefined
    S = S.filter((s, k) => k === 0 || (idx(s) > 0 && idx(s) - idx(S[k - 1]) >= 2)).slice(0, 4); const want = wantScenes(lines[i])
    while (S.length < want) { // cut the longest stretch in half with a new angle
      const st = [...S.map(idx), words.length]; let k = 0; for (let q = 1; q < S.length; q++) if (st[q + 1] - st[q] > st[k + 1] - st[k]) k = q; const mid = Math.round((st[k] + st[k + 1]) / 2); const w = words[mid]?.toLowerCase().replace(/[^a-z0-9']/g, ''); if (!w || mid <= st[k] || words.findIndex((x) => x.toLowerCase().replace(/[^a-z0-9']/g, '').startsWith(w)) !== mid) break
      const s = S[k]; const base = s.card ? fallbackScenes(i, lines, cast, style, out[out.length - 1])[0] : s; S.splice(k + 1, 0, { ...base, word: w, card: undefined, camera: OTHER_CAM[base.camera] ?? 'wide', move: base.move === 'push_in' ? 'pull_out' : 'push_in', cut: 'cut', show: [], sound: [], people: base.people.map((p) => ({ ...p, enter: undefined, pose: p.then?.pose ?? p.pose, feel: p.then?.feel ?? p.feel, then: undefined })), ...(base.image ? { image: { ...base.image, search: base.image.alt?.[0] ?? base.image.search, alt: [base.image.search], pick: 1 } } : {}) }) }
    out.push(...S)
  }
  out.forEach((s, i) => { const p = out[i - 1]; if (p && !s.card && !p.card && s.place === p.place && s.camera === p.camera && s.people[0]?.who === p.people[0]?.who && style !== 'real') s.camera = OTHER_CAM[s.camera] ?? 'medium'; if (s.camera === 'close' && s.people.length > 1) { s.focus ??= lines[s.line].who !== 'N' ? lines[s.line].who : s.people[0].who } if (p && s.cut === 'cut' && (s.card || (s.place !== p.place && i % 2 === 0))) s.cut = s.card ? 'zoom' : 'whip'; if (p?.cut !== 'cut' && s.cut === p?.cut) s.cut = 'cut'; if (i && s.sound.some((q) => q.sound === 'siren') && p?.sound.some((q) => q.sound === 'siren')) s.sound = [] })
  if (out[0] && !out[0].sound.length) out[0].sound = [{ sound: 'boom' }]
  return out
}
export function normaliseMusic(raw: unknown, n: number): { line: number; mood: string }[] {
  const m = (Array.isArray(raw) ? raw : []).map((x: any) => ({ line: Math.round(Number(x?.line)), mood: pick(FILM_MOODS, x?.mood, { sad: 'warm', happy: 'upbeat', suspense: 'tension', scary: 'dread', horror: 'dread', funny: 'comic', dramatic: 'epic', mystery: 'think', none: 'silence' }, '') })).filter((x) => x.mood && x.line >= 0 && x.line < n).sort((a, b) => a.line - b.line).filter((x, i, a) => !i || x.line > a[i - 1].line)
  if (!m.length) return [{ line: 0, mood: 'tension' }, { line: Math.floor(n * 0.35), mood: 'think' }, { line: Math.floor(n * 0.8), mood: 'warm' }].filter((x, i, a) => !i || x.line > a[i - 1].line); m[0].line = 0; return m
}
const sceneHelp = (style: FilmStyle) => `Each scene: {"line":<line number>,"word":"<the exact word in that line where this picture starts; leave out for the line's first scene>",${style === 'real' ? `"image":{"search":"2 to 4 plain words for a stock photo or clip site, a thing or place you can photograph","alt":["a simpler search"],"kind":"photo or clip","effect":"cutout only for one single object","look":"film|cold|warm|mono|dark"},` : `"place":"${FILM_PLACES.join('|')}","people":[{"who":"cast id","at":"left|center|right","pose":"${FILM_POSES.join('|')}","feel":"${FILM_FEELS.join('|')}","hold":"${FILM_HOLDS.join('|')} (only if they hold it)","enter":"from_left|from_right (only when they walk in)","then":{"word":"word in the line","pose":"...","feel":"..."}}],`}"time":"day|night|sunset","light":"red_alert|dark (only when needed)","camera":"wide|medium|close","move":"${MOVES.join('|')}","show":[{"type":"label (place, date)|big (1 or 2 words or a number)|stamp (verdict)${style === 'real' ? '' : '|speech|thought'}","text":"...","word":"..."}],"cut":"cut|whip|flash|zoom","sound":[{"word":"...","sound":"${FILM_SOUNDS.join('|')}"}]}
Instead of ${style === 'real' ? 'an image' : 'people'} a scene may be a full-screen card, about 1 scene in 6: "card":{"type":"clock","minutes":23,"label":"23 MINUTES"} or {"type":"number","value":"$4,500","label":"PER DAY"} or {"type":"versus","left":{"big":"5","label":"his screen"},"right":{"big":"1,000+","label":"a real war"}} or {"type":"map","places":["Moscow","New York"]} or {"type":"list","label":"3 MISTAKES","items":["..."]}. Card numbers must come from the line.`
const SCENE_SYSTEM = 'You are the director of a fast, funny, clear animated video. You turn script lines into pictures. Reply with ONE JSON object only. Show what the line SAYS: the person doing it, the place it happens, the object it names. The picture must change every 5 to 8 words. Vary camera and place. Act: poses and feelings change on key words. Use on-screen words rarely (1 scene in 4) and never repeat the spoken sentence. Copy values exactly from the lists.'

export interface BoardReport { fromModel: number; filled: number; batches: number; failedBatches: number }
export async function planBoard(ask: Ask, story: FilmStory, input: FilmInput, o: { key?: string; log?: (s: string) => void } = {}): Promise<{ board: Storyboard; report: BoardReport }> {
  const { lines, cast } = story, k = o.key ?? 'scenes', size = 7, got: FilmScene[] = [], music: unknown[] = []; let failed = 0, batches = 0
  const outline = lines.map((l, i) => `${i}. ${l.who === 'N' ? '' : l.who + ': '}${l.text}`)
  for (let a = 0; a < lines.length; a += size) {
    batches++; const b = Math.min(lines.length, a + size), last = got[got.length - 1]
    const prompt = `VIDEO: ${input.idea}\nCAST: ${cast.map((c) => `${c.id} = ${c.role}`).join(', ')}\n${lines.length > 24 ? `SCRIPT AROUND IT:\n${outline.slice(Math.max(0, a - 3), b + 2).join('\n')}` : `WHOLE SCRIPT:\n${outline.join('\n')}`}\n\nPlan the scenes for lines ${a} to ${b - 1} only. ${lines.slice(a, b).map((l, i) => `Line ${a + i} needs ${wantScenes(l)}.`).join(' ')}${last && !last.card ? ` The scene before this was in ${last.place}.` : ' The very first scene must be the most striking picture of the whole video.'}\n${sceneHelp(input.style)}\nAlso "music": where the mood changes in these lines, [{"line":${a},"mood":"${FILM_MOODS.join('|')}"}] (0 to 2 entries).\nJSON: {"scenes":[...],"music":[...]}`
    try { const r = await ask<{ scenes: Record<string, unknown>[]; music?: unknown[] }>(`${k}:${a}`, 'filmScenes', { system: SCENE_SYSTEM, prompt, maxTokens: 6000, jsonSchema: SCHEMAS.filmScenes }, { prefer: ['gemini_37', 'gemini_38', 'groq_120b', 'gemini'] }); for (const s of r.scenes) { const n = Number(s.line); if (n < a || n >= b) continue; const q = normaliseScene(s, lines, cast, input.style, got[got.length - 1]); if (q) got.push(q) } music.push(...(r.music ?? [])) } catch (e) { failed++; o.log?.(`scenes ${a}-${b - 1}: planned by rules (${(e as Error).message.slice(0, 120)})`) }
  }
  const scenes = finishScenes(got, story, input.style); return { board: { style: input.style, format: input.format === 'short' ? '9:16' : '16:9', cast, scenes, music: normaliseMusic(music, lines.length) }, report: { fromModel: got.length, filled: Math.max(0, scenes.length - got.length), batches, failedBatches: failed } }
}
/** Re-plans single scenes the owner did not like. */
export async function changeScenes(ask: Ask, board: Storyboard, story: FilmStory, fixes: { scene: number; note: string }[], key: string): Promise<{ board: Storyboard; changed: number[] }> {
  const next: Storyboard = JSON.parse(JSON.stringify(board)); const changed: number[] = []
  for (const f of fixes.slice(0, 12)) { const s = next.scenes[f.scene]; if (!s) continue; const L = story.lines[s.line]
    if (!f.note.trim() && s.image) { s.image.pick = (s.image.pick ?? 0) + 1; changed.push(f.scene); continue }
    try { const r = await ask<{ scenes: Record<string, unknown>[] }>(`${key}:${f.scene}`, 'filmScenes', { system: SCENE_SYSTEM, prompt: `CAST: ${story.cast.map((c) => `${c.id} = ${c.role}`).join(', ')}\nLINE ${s.line}: ${L.text}\nTHE SCENE NOW: ${JSON.stringify(s)}\nThe owner wants this changed: "${f.note.slice(0, 300)}"\nSend ONE new scene for line ${s.line}.\n${sceneHelp(board.style)}\nJSON: {"scenes":[{...}]}`, maxTokens: 2500, jsonSchema: SCHEMAS.filmScenes }, { prefer: ['gemini_38', 'gemini_37', 'groq_120b', 'gemini'] }); const q = normaliseScene({ ...r.scenes[0], line: s.line }, story.lines, story.cast, board.style, s); if (q) { next.scenes[f.scene] = { ...q, word: s.word }; changed.push(f.scene) } } catch { /* the old scene stays */ } }
  return { board: next, changed }
}

// ---------- publish pack
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
export function normalisePack(raw: Partial<FilmPack> | null, story: FilmStory, input: FilmInput, scenes: FilmScene[], facts: { url?: string }[] = []): FilmPack {
  const kw = [...new Set(wordsOf(input.idea.toLowerCase().replace(/[^a-z0-9\s]/g, ' ')).filter((w) => w.length > 3 && !SMALL.has(w)))]; const titles = [...new Set([...(raw?.titles ?? []), ...story.titles].map((t) => clean(String(t)).replace(/#\S+/g, '').trim()).filter((t) => t.length > 5))].map((t) => (t.length > 95 ? t.slice(0, 92).replace(/\s\S*$/, '') : t)).slice(0, 5); if (!titles.length) titles.push(cap(input.idea).slice(0, 90))
  const tags: string[] = []; let len = 0; for (const t of [...(raw?.tags ?? []), ...kw, input.idea.toLowerCase().slice(0, 60)].map((x) => clean(String(x)).replace(/[#,<>]/g, '').toLowerCase().trim())) if (t && t.length < 40 && !tags.includes(t) && len + t.length + 1 < 450) { tags.push(t); len += t.length + 1 }
  const hashtags = [...new Set((raw?.hashtags ?? kw.slice(0, 2)).map((h) => '#' + String(h).replace(/[^A-Za-z0-9]/g, '').toLowerCase()).filter((h) => h.length > 3 && h.length < 26))].slice(0, 3); if (input.format === 'short' && !hashtags.includes('#shorts')) hashtags.push('#shorts')
  const urls = [...new Set(facts.map((f) => f.url).filter((u): u is string => !!u && /^https?:/.test(u)))].slice(0, 6); let description = clean(String(raw?.description ?? '')) || `${story.lines[0]?.text ?? ''} ${story.lines[1]?.text ?? ''}`; description = description.replace(/#\S+/g, '').slice(0, 900).trim(); if (input.truth === 'story') description += '\n\nThis is an original fictional story.'; if (urls.length) description += `\n\nSources:\n${urls.join('\n')}`; description += `\n\n${hashtags.join(' ')}`
  const good = scenes.map((s, i) => ({ s, i })).filter((x) => !x.s.card); const thumbs = (raw?.thumbs ?? []).map((t) => ({ text: short(t.text, 24).toUpperCase(), scene: Number.isInteger(t.scene) && scenes[t.scene] && !scenes[t.scene].card ? t.scene : -1 })).filter((t) => t.text).slice(0, 3)
  for (const w of [story.hooks[0] ?? story.lines[0].text, titles[0], input.idea]) if (thumbs.length < 3) thumbs.push({ text: wordsOf(clean(w)).filter((x) => !SMALL.has(x.toLowerCase())).slice(0, 3).join(' ').toUpperCase().replace(/[.,]/g, '').slice(0, 24), scene: -1 })
  const taken = new Set(thumbs.filter((t) => t.scene >= 0).map((t) => t.scene)); thumbs.forEach((t, k) => { if (t.scene < 0) { const c = good.filter((g) => !taken.has(g.i)); const g = c[Math.floor((c.length * k) / 3)] ?? good[0]; t.scene = g?.i ?? 0; taken.add(t.scene) } })
  const tc = raw?.title_card; const main = short(tc?.main, 20).toUpperCase(); return { titles, description, tags, hashtags, pinned: clean(String(raw?.pinned ?? '')) || 'What would you have done? Tell me below.', thumbs, ...(main ? { title_card: { top: short(tc?.top, 22).toUpperCase(), main } } : {}) }
}
export async function writePack(ask: Ask, story: FilmStory, input: FilmInput, scenes: FilmScene[], facts: { url?: string }[] = [], key = 'pack'): Promise<FilmPack> {
  let raw: Partial<FilmPack> | null = null
  try { raw = await ask<Partial<FilmPack>>(key, 'filmPack', { system: 'You package YouTube videos so the right people click. Honest: every promise is kept by the script. Plain English. Reply with ONE JSON object only.', prompt: `SCRIPT:\n${linesText(story.lines).slice(0, 9000)}\n\nSCENES you can use for a thumbnail (number: line):\n${scenes.map((s, i) => (s.card ? '' : `${i}: ${story.lines[s.line].text.slice(0, 60)}`)).filter(Boolean).slice(0, 40).join('\n')}\n\nGive:\n- titles: 5 options, under ${input.format === 'short' ? 50 : 60} characters, specific and curious, different angles, no hashtags\n- description: 2 or 3 sentences, the first one makes people curious\n- tags: 12 to 18 search phrases people really type, 1 to 4 words each\n- hashtags: 3\n- pinned: one specific question about this story that is easy to answer\n- thumbs: 3 options {"text": 1 to 3 words that add to the title and do not repeat it, "scene": the scene number with the strongest face or object}\n- title_card: {"top": up to 3 small words, "main": 1 to 3 big words} shown in the first 2 seconds\nJSON only.`, maxTokens: 2000, jsonSchema: SCHEMAS.filmPack }, { prefer: ['gemini_38', 'gemini_37', 'gemini', 'groq_120b'] }) } catch { /* rules fill it */ }
  return normalisePack(raw, story, input, scenes, facts)
}
