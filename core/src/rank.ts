/**
 * Ranking Shorts: his own clips, counted down from 5 (or 3) to 1, with a joke, a sound and a slow replay for each.
 * He chooses the clips and the funny moment. A strong writer (free Claude or ChatGPT) writes the jokes from a picture of the clips; what it answers is read here,
 * so nothing is rewritten by a weaker one. film/py/rank.py cuts, voices and mixes it.
 */
import { storyHash, type FilmInput, type FilmPack, type FilmStory } from './film'
import { MUSIC } from './music'

export const RANK_TEMPLATES = ['talk', 'list', 'number'] as const
export type RankTemplate = (typeof RANK_TEMPLATES)[number]
export const TEMPLATE_NOTE: Record<RankTemplate, { label: string; sub: string }> = { talk: { label: 'Commentary first', sub: 'Small number row on top, nothing covers the clip' }, list: { label: 'Clean list', sub: 'The 1 to 5 list on the left' }, number: { label: 'Big number', sub: 'The number fills the screen before each clip' } }
export type SoundFeel = 'fail' | 'shock' | 'awkward' | 'laugh' | 'win' | 'lead'
export const FEEL_NOTE: Record<SoundFeel, string> = { fail: 'something falls, breaks or goes wrong', shock: 'somebody does something stupid', awkward: 'an awkward silence', laugh: 'something plainly funny', win: 'a win or a clever move', lead: 'only before number 1' }
export interface Sound { id: string; name: string; feel: SoundFeel; seconds: number; /** his own upload */ url?: string }
/** the shelf that comes with the studio; the files are in film/sounds */
export const SOUNDS: Sound[] = ([['vine-boom', 'Vine boom', 'fail', 1.2], ['boo-womp', 'Boo womp', 'fail', 1], ['metal-pipe', 'Metal pipe', 'fail', 2.4], ['bone-crack', 'Bone crack', 'fail', 0.7], ['spongebob-disappointed', 'SpongeBob disappointed', 'fail', 3], ['bruh', 'Bruh', 'shock', 0.6], ['gah-dayum', 'Gah dayum', 'shock', 1.8], ['what-the-hell-boy', 'What the hell boy', 'shock', 2.6], ['get-out', 'Get out', 'shock', 1], ['fahhh', 'Fahhh', 'shock', 1.9], ['fart-with-echo', 'Fart with echo', 'awkward', 2.4], ['nerd-emoji', 'Nerd emoji', 'awkward', 2], ['ah-fade', 'Ah fade', 'awkward', 2], ['dolphin-laugh', 'Dolphin laugh', 'laugh', 3], ['heheheha', 'Heheheha', 'laugh', 1], ['yeet', 'Yeet', 'win', 0.6], ['yeah-baby', 'Yeah baby', 'win', 2.5], ['win-brass', 'Win brass', 'win', 2.1], ['prowler', 'Prowler', 'lead', 3], ['bad-to-the-bone', 'Bad to the bone', 'lead', 4]] as const).map(([id, name, feel, seconds]) => ({ id, name, feel, seconds }))

export interface RankClip { rank: number; url: string; name: string; from: number; to: number; moment: number; /** where to look, 0 to 1, when he tapped it */ x?: number; y?: number; /** roughly where the action is, named by the writer or the finder */ wx?: number; wy?: number; /** the page a found clip came from, thanked in the description */ page?: string; label: string; joke: string; sound?: { id?: string; url?: string; name: string }; show?: 'replay' | 'on'; /** take out white writing another app put on it */ wipe?: boolean }
export interface RankInput { title: string; template: RankTemplate; voice: string; music: { track: string; level?: 'soft' | 'normal' | 'loud' }; hook: { say: string; rank?: number }; end: { say: string }; lead?: { id?: string; url?: string; name: string }; clips: RankClip[]; reaction?: { url: string; name: string }; recording?: { url: string; name: string }; pack?: { description?: string; tags?: string[]; pinned?: string }; channel?: string }

const clean = (s: unknown, n: number) => String(s ?? '').replace(/[*_`#<>{}[\]]/g, '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s*[—–]\s*/g, ', ').replace(/\s+/g, ' ').trim().slice(0, n).trim()
const PAGE = /^https:\/\/(coub\.com\/view|odysee\.com|archive\.org\/details|www\.dailymotion\.com\/video|lemmy\.world\/post|mastodon\.social)\/[\w@:%./-]{2,160}$/
const LINK = /^https:\/\/[a-z0-9.-]+\/f\/[0-9a-f]{32}$/
const num = (v: unknown, d: number) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : d)
const words = (s: string) => s.split(/\s+/).filter(Boolean).length
/** the words of a sound's name, whatever way they were typed */
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
export const soundByName = (s: unknown, all: Sound[] = SOUNDS): Sound | undefined => { const q = plain(String(s ?? '')); return q.length < 2 ? undefined : all.find((x) => plain(x.name) === q || x.id === String(s)) ?? all.find((x) => q.includes(plain(x.name)) || (q.length > 3 && plain(x.name).includes(q))) }
export const pickSound = (x: Sound | undefined) => (x ? { ...(x.url ? { url: x.url } : { id: x.id }), name: x.name } : undefined)

/** Everything he can send, checked again before it is made. The message says what to do, in plain words. */
export function checkRank(o: unknown): { ok: true; input: RankInput } | { ok: false; message: string } {
  const r = (o ?? {}) as Record<string, any>, no = (message: string) => ({ ok: false as const, message }); const title = clean(r.title, 60); if (words(title) < 2) return no('Type the title, like "Ranking FUNNIEST Cat Moments".')
  const L = Array.isArray(r.clips) ? r.clips : [], n = L.length; if (n !== 3 && n !== 5) return no('Add 3 or 5 clips.')
  const clips: RankClip[] = []
  for (let rank = n; rank >= 1; rank--) {
    const c = L.find((x: any) => Number(x?.rank) === rank); if (!c) return no(`Clip ${rank} is missing.`); if (!LINK.test(String(c.url))) return no(`Clip ${rank} is not uploaded yet.`)
    const from = Math.max(0, num(c.from, 0)), to = num(c.to, 0), moment = num(c.moment, -1); if (to - from < 0.8) return no(`Clip ${rank} is too short. Leave at least one second.`); if (moment < from || moment > to) return no(`Tap the funny moment of clip ${rank}.`)
    const joke = clean(c.joke, 160), label = clean(c.label, 22); if (words(joke) < 2) return no(`Clip ${rank} has no joke yet.`); if (words(joke) > 18) return no(`The joke of clip ${rank} is too long. Keep it under 18 words.`)
    const sound = checkSound(c.sound), at = (v: unknown) => (v == null ? undefined : Math.min(1, Math.max(0, num(v, 0.5))))
    clips.push({ rank, url: String(c.url), name: clean(c.name, 60) || `Clip ${rank}`, from, to, moment, ...(at(c.x) != null && at(c.y) != null ? { x: at(c.x), y: at(c.y) } : {}), label: label || clean(c.name, 22) || `Number ${rank}`, joke, ...(sound ? { sound } : {}), ...(c.show === 'replay' || c.show === 'on' ? { show: c.show } : {}), ...(c.wipe === true ? { wipe: true } : {}), ...(at(c.wx) != null && at(c.wy) != null ? { wx: at(c.wx), wy: at(c.wy) } : {}), ...(typeof c.page === 'string' && PAGE.test(c.page) ? { page: c.page } : {}) })
  }
  const say = clean(r.hook?.say, 90), end = clean(r.end?.say, 110); if (words(say) < 2) return no('Write the first line, the one that stops people.'); if (words(say) > 9) return no('The first line is too long. Keep it under 10 words.')
  const track = r.music?.track === 'none' || MUSIC.some((m) => m.id === r.music?.track) ? r.music.track : 'monkeys-spinning-monkeys', lead = checkSound(r.lead), rec = r.recording && LINK.test(String(r.recording.url)) ? { url: String(r.recording.url), name: clean(r.recording.name, 60) || 'My voice' } : undefined
  return { ok: true, input: { title, template: RANK_TEMPLATES.find((t) => t === r.template) ?? 'talk', voice: /^[a-z]{2}_[a-z]{2,12}$/.test(String(r.voice)) ? String(r.voice) : 'am_puck', music: { track, ...(r.music?.level === 'soft' || r.music?.level === 'loud' ? { level: r.music.level } : {}) }, hook: { say, ...(clips.some((c) => c.rank === Number(r.hook?.rank)) ? { rank: Number(r.hook.rank) } : {}) }, end: { say: words(end) > 1 ? end : 'Subscribe, or you are next.' }, ...(lead ? { lead } : {}), clips, ...(r.reaction && LINK.test(String(r.reaction.url)) ? { reaction: { url: String(r.reaction.url), name: clean(r.reaction.name, 60) } } : {}), ...(rec ? { recording: rec } : {}), ...(r.pack && typeof r.pack === 'object' ? { pack: { description: String(r.pack.description ?? '').slice(0, 1500), tags: (Array.isArray(r.pack.tags) ? r.pack.tags : []).map((t: unknown) => clean(t, 40)).filter(Boolean).slice(0, 20), pinned: clean(r.pack.pinned, 200) } } : {}), ...(clean(r.channel, 60) ? { channel: clean(r.channel, 60) } : {}) } }
}
function checkSound(s: any): RankClip['sound'] | undefined { if (!s || typeof s !== 'object') return; if (typeof s.url === 'string' && LINK.test(s.url)) return { url: s.url, name: clean(s.name, 40) || 'My sound' }; const x = SOUNDS.find((q) => q.id === s.id); return x && { id: x.id, name: x.name } }

/** What he gives Claude or ChatGPT together with the picture of his clips. */
export function jokePrompt(o: { title: string; count: number; clips?: { rank: number; name?: string }[]; sounds?: Sound[]; channel?: string }): string {
  const S = (o.sounds ?? SOUNDS), group = (f: SoundFeel) => S.filter((s) => s.feel === f).map((s) => s.name).join(', '), n = o.count
  return `You write the commentary for a funny ranking Short on YouTube${o.channel ? ` (channel: ${o.channel})` : ''}.
TITLE ON THE VIDEO: ${o.title}

The picture I sent shows my ${n} clips, one row each. Row ${n} is number ${n} (shown first), row 1 is number 1 (the best, shown last). Every small picture has its time in seconds.

First look at each row from left to right and work out what really happens: who, what, and what goes wrong. If a row is not clear, ask me about it before you write.
Then pick the funniest moment of each clip yourself: the exact second where it goes wrong or surprises, not the calm before it and not the result after it. If a row has a RED frame, that moment was picked already: give the same time again, unless another moment in that row is clearly funnier.

HOW THE VIDEO WORKS
- It opens on one clip and stops just before the funny moment, while the first line is said.
- Then every number: the clip plays, the funny moment hits, a sound plays, and your joke is said over a slow replay.
- The label of a number appears after its funny moment, so it must not be needed to understand the clip.

HOW TO WRITE
- One dry, confident voice, like a friend who sees everything. Never explain what we can see. Say what the animal or person was THINKING, or treat something silly as completely normal.
- Each joke is one sentence of 4 to 12 words. The funny word comes LAST.
- Every joke must only work for that clip. If it could be said over another video, throw it away.
- All ${n} jokes are built differently. Number 1 is the strongest.
- Name only things and places that are really in the picture: a church is not a dance floor. If you are not sure what something is, leave it out.
- No strong word twice in the whole answer: check the first line, all the jokes, the labels and the last line against each other.
- If nothing goes wrong in a row, or it has a logo, a user name or a caption on it, do not write a joke for it. Tell me to change that clip first.
- Never: "wait for it", "you won't believe", "watch till the end", "this is so funny", "caught on camera", "pure chaos", emojis, hashtags.
- Simple words a 12 year old knows. No insults about looks, race, religion or bodies.
- First line: 2 to 6 words, said just before something goes wrong, like a warning that comes too late.
- Last line: tell people to subscribe with a small joke about number 1, under 10 words.
- Label: 1 to 3 words, like the name of the crime.

SOUNDS, use only these names, a different one for every number:
- ${FEEL_NOTE.fail}: ${group('fail')}
- ${FEEL_NOTE.shock}: ${group('shock')}
- ${FEEL_NOTE.awkward}: ${group('awkward')}
- ${FEEL_NOTE.laugh}: ${group('laugh')}
- ${FEEL_NOTE.win}: ${group('win')}

Write 3 jokes for every clip in your head, keep only the best one, and answer with this and nothing else:

HOOK: first line
HOOK CLIP: the number of the clip it opens on (the one with the clearest "oh no" moment, sharp and bright in the picture, not 1)
${Array.from({ length: n }, (_, i) => n - i).map((k) => `${k} MOMENT: the time of the picture where it happens, like 6.1\n${k} WHERE: where the action is in that picture, one of: top left, top, top right, left, middle, right, bottom left, bottom, bottom right\n${k} STOP: the time of the last picture worth showing after that\n${k} LABEL: ...\n${k} JOKE: ...\n${k} SOUND: ...`).join('\n')}
END: last line
DESCRIPTION: two short sentences about these clips, then a question
TAGS: 12 search words people type, with commas
COMMENT: one question about these clips that is easy to answer`
}
export interface Jokes { hook?: string; hookRank?: number; end?: string; ranks: Record<number, { label?: string; joke?: string; sound?: Sound; /** seconds into the clip */ moment?: number; stop?: number; where?: { x: number; y: number } }>; description?: string; tags?: string[]; pinned?: string; missing: string[] }
/** "top right" as a place in the picture, 0 to 1 */
export const spot = (v: string): { x: number; y: number } | undefined => { const t = v.toLowerCase(), y = /top|upper/.test(t) ? 0.2 : /bottom|lower/.test(t) ? 0.8 : 0.5, x = /left/.test(t) ? 0.22 : /right/.test(t) ? 0.78 : 0.5; return /top|upper|bottom|lower|left|right|middle|cent/.test(t) ? { x, y } : undefined }
/** "6.1", "6.1s" or "0:06.1" */
const secs = (v: string) => { const m = /(?:(\d{1,2}):)?(\d{1,3}(?:[.,]\d{1,2})?)/.exec(v); return m ? Number(m[1] ?? 0) * 60 + Number(m[2].replace(',', '.')) : undefined }
/** Reads the answer however it was copied: with bold, bullets, a code block, or "5. LABEL -" instead of "5 LABEL:". */
export function readJokes(text: string, count: number, sounds: Sound[] = SOUNDS): Jokes {
  const out: Jokes = { ranks: {}, missing: [] }; let at = 0, open: ((t: string) => void) | undefined; const q = (s: string, n: number) => clean(s, n).replace(/^"(.*)"$/, '$1').trim()
  for (const raw of text.split(/\n+/)) {
    const l = raw.replace(/[*_`#>]/g, '').replace(/^[\s•\-–]+/, '').trim(); if (!l) continue; open = undefined
    const solo = /^(?:number|rank|no\.?|clip)?\s*#?([1-5])\s*[.):]?$/i.exec(l); if (solo) { at = Number(solo[1]); continue }
    const m = /^(?:(?:number|rank|no\.?|clip)?\s*#?([1-5])\s*[.):|-]?\s*)?(hook clip|hook|first line|moment|funny moment|where|stop|label|joke|commentary|sound|end|last line|description|tags|comment|pinned comment)\s*[:=\-–]\s*(.*)$/i.exec(l); if (!m) continue
    if (m[1]) at = Number(m[1]); const k = m[2].toLowerCase(), v = m[3], R = (out.ranks[at] ??= {})
    if (k === 'hook clip') { const n = /[1-5]/.exec(v); if (n) out.hookRank = Number(n[0]) } else if (k === 'hook' || k === 'first line') out.hook = q(v, 90); else if (k === 'end' || k === 'last line') out.end = q(v, 110); else if (k === 'description') out.description = clean(v, 900); else if (k === 'tags') out.tags = v.split(',').map((t) => clean(t, 40).toLowerCase()).filter((t) => t.length > 1).slice(0, 18); else if (k === 'comment' || k === 'pinned comment') out.pinned = q(v, 200)
    else if (at) { if (k === 'where') { const w = spot(v); if (w) R.where = w } else if (k === 'moment' || k === 'funny moment' || k === 'stop') { const t = secs(v); if (t != null) R[k === 'stop' ? 'stop' : 'moment'] = t } else if (k === 'label') R.label = q(v, 22).replace(/[.!]+$/, ''); else if (k === 'sound') { const s = soundByName(v, sounds); if (s) R.sound = s } else R.joke = q(v, 160) }
  }
  void open; for (const k of Object.keys(out.ranks)) if (Number(k) > count || Number(k) < 1) delete out.ranks[Number(k)]; if (!out.hook) out.missing.push('the first line'); for (let k = count; k >= 1; k--) if (!out.ranks[k]?.joke) out.missing.push(`the joke of number ${k}`); return out
}
/** A sound for every number: the writer's choice, never the same one twice, and something fitting where none was named. */
export function giveSounds(want: (Sound | undefined)[], sounds: Sound[] = SOUNDS): Sound[] {
  const used = new Set<string>(), shelf = sounds.filter((s) => s.feel !== 'lead'), feels: SoundFeel[] = ['fail', 'shock', 'laugh', 'awkward', 'win'], first = want.map((w) => { if (!w || used.has(w.id)) return undefined; used.add(w.id); return w })
  return first.map((w, i) => { if (w) return w; const feel = want[i]?.feel ?? feels[i % feels.length], s = shelf.find((x) => x.feel === feel && !used.has(x.id)) ?? shelf.find((x) => !used.has(x.id)) ?? shelf[0]; used.add(s.id); return s })
}

/** the parts that are spoken, in order: the voice reads them as one script */
export const rankParts = (r: RankInput): { key: string; text: string }[] => [{ key: 'hook', text: r.hook.say }, ...r.clips.map((c) => ({ key: String(c.rank), text: c.joke })), { key: 'end', text: r.end.say }]
const dot = (t: string) => (/[.!?]$/.test(t) ? t : `${t}.`)
export function rankFiles(r: RankInput) {
  const P = rankParts(r), track = r.music.track === 'none' ? undefined : `https://github.com/Musty325199/reelwright/releases/download/music-1/${r.music.track}.mp3`
  return { rank: { ...r, ...(track ? { musicUrl: track } : {}) }, parts: P.map((p) => p.key), script: { ...(r.recording ? { own: r.recording.url } : {}), voices: { N: { voice: r.voice, speed: 1.1 } }, lines: P.map((p) => ({ who: 'N', text: dot(p.text), say: dot(p.text), gap: 0.3 })) } }
}
export async function rankStory(r: RankInput) { const lines = rankParts(r).map((p) => ({ who: 'N', text: dot(p.text) })), story: FilmStory = { titles: [r.title], hooks: [r.hook.say], cast: [], lines }; return { ...story, text: lines.map((l) => l.text).join('\n'), seconds: 0, hash: await storyHash(story), problems: [], unsourced: [] } }
export function rankPack(r: RankInput): FilmPack {
  const title = r.title.replace(/\b([A-Z])([A-Z]{2,})\b/g, (_m, a: string, b: string) => a + b.toLowerCase()), sub = title.replace(/^\s*ranking\s+/i, ''), bare = sub.toLowerCase().replace(/[^a-z0-9 ]/g, ''), n = r.clips.length, from = [...new Set(r.clips.map((c) => c.page).filter(Boolean))]
  const m = MUSIC.find((x) => x.id === r.music.track), credit = m ? `\n\nMusic: "${m.title}" Kevin MacLeod (incompetech.com), licensed under CC BY 4.0: https://creativecommons.org/licenses/by/4.0/` : ''
  return { titles: [title], description: `${r.pack?.description?.trim() || `Ranking the ${sub.toLowerCase()}. Which one was the best? Comment ${Array.from({ length: n }, (_, i) => i + 1).join(', ').replace(/, (\d)$/, ' or $1')}.`}${from.length ? `\n\nClips from: ${from.join(' , ')}` : ''}\n\n#shorts #ranking #funny${credit}`, tags: r.pack?.tags?.length ? r.pack.tags : [bare, `ranking ${bare}`, 'funny moments', 'ranking shorts', `top ${n}`, 'funny videos', 'try not to laugh'], hashtags: ['#shorts', '#ranking', '#funny'], pinned: r.pack?.pinned || 'Which number should have been number 1?', thumbs: [{ text: r.hook.say, scene: 0 }] }
}
/** the film record's view of it, so Projects, Live and Packages list it like any other video */
export const rankFilmInput = (r: RankInput): FilmInput => ({ idea: r.title, format: 'short', style: 'real', truth: 'true', voice: r.voice, ...(r.channel ? { channel: r.channel } : {}) }) as FilmInput
