/**
 * The record of one film: films/<id>/film.json in the private jobs repo. One id from idea to finished video.
 *   story (write) -> waiting: script -> board (scenes, voice, previews) -> waiting: scenes -> render -> done
 * Pure logic with injected files and model, so it is tested without a network. Every gate is checked here again: no scenes without an approved script, no render without approved scenes.
 */
import type { Ask, Fact, FactsTable } from './research'
import type { JobFs } from './jobs'
import { ID_RE } from './jobs'
import { AUTO_FIELDS, pickFor, rulePicks, type AutoField, type Picks } from './pick'
import { checkLook, checkUpload, withCredit, type Upload } from './look'
import { checkFind, type FindInput, type FoundSet } from './clipfind'
import { checkRank, rankFiles, rankFilmInput, rankPack, rankStory, type RankInput } from './rank'
import { WaitForBest } from './strong'
import { picturesIn, scriptIn } from './doc'
import { bodyWords } from './body'
import { FILM_STYLES, isDrawn, polishStory, speakerOf, changeScenes, linesText, oneVoice, parseEdited, planBoard, storyHash, storyProblems, storySeconds, unsourced, writePack, writeStory, FILM_ROLES, NARRATORS, type CastMember, type FilmInput, type FilmPack, type FilmStory, type Storyboard, type StoryVerdict } from './film'

export type FilmState = 'running' | 'waiting' | 'paused' | 'done' | 'failed'
export type FilmStage = 'story' | 'board' | 'render'
export interface FilmFile { assetId: number; name: string; bytes?: number }
export interface FilmRecord {
  /** a ranking Short made from his own clips */ rank?: RankInput
  /** a search for clips, not a video: it never shows in the list */ find?: FindInput; found?: FoundSet
  id: string; rev: number; state: FilmState; stage: FilmStage; waitingFor?: 'script' | 'scenes' | 'writer'; step?: string; message?: string; createdAt: string; updatedAt: string; title: string; input: FilmInput
  /** parked until the best writers are free again: when to try, how often it was tried, and what to do then */
  retryAt?: string; tries?: number; todo?: { note?: string; key: string }
  /** the best writers are busy right now and are asked again at this time */ busyUntil?: string
  /** what Continue needs: are the scenes planned for the approved script, and which scene changes were being made */ planned?: boolean; fixing?: { scene: number; note: string }[]
  story?: FilmStory & { verdict?: StoryVerdict; text: string; seconds: number; hash: string; problems: string[]; unsourced: { line: number; number: string }[] }
  facts?: { claim: string; url?: string; status: string }[]
  approved?: { script?: string; scenes?: number }
  scenes?: { line: number; text: string; what: string }[]; boardRev?: number; boardNote?: string; seconds?: number
  pack?: FilmPack; /** made on his own phone or laptop, so the video itself is not stored here */ madeOn?: 'device'; files?: Record<string, FilmFile>; credits?: string; tookMinutes?: number; /** what the studio recommended for this video */ picks?: Picks
}
export const F = { dir: (id: string) => `films/${id}`, film: (id: string) => `films/${id}/film.json`, board: (id: string) => `films/${id}/storyboard.json`, voice: (id: string) => `films/${id}/script.json` }
const rd = async <T>(fs: JobFs, p: string): Promise<T | null> => { const t = await fs.read(p); if (t == null) return null; try { return JSON.parse(t) as T } catch { return null } }
export const loadFilm = (fs: JobFs, id: string) => rd<FilmRecord>(fs, F.film(id))
export async function saveFilm(fs: JobFs, now: () => string, r: FilmRecord, patch: Partial<FilmRecord> = {}): Promise<FilmRecord> { const n = { ...r, ...patch, rev: r.rev + 1, updatedAt: now() }; await fs.write(F.film(n.id), JSON.stringify(n, null, 1) + '\n'); return n }

/** A pasted script needs no topic: its first line says what it is about. */
export const topicOf = (script: string) => (script.split(/\n+/).map((l) => (speakerOf(l)?.text ?? l).trim()).find((l) => l.length > 3) ?? '').slice(0, 140)
/** Turns whatever the phone sent into a safe request, or says what is wrong. */
export function checkFilmInput(raw: unknown): { ok: true; input: FilmInput } | { ok: false; message: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, message: 'Say what the video is about.' }; const o = { ...(raw as Record<string, any>) }; if (typeof o.lines === 'string') o.lines = scriptIn(o.lines); const s = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '')
  const rec = checkUpload(o.recording); const idea = s(o.idea, 600) || topicOf(s(o.lines, 40_000)) || (rec ? `My recording: ${rec.name.replace(/\.[a-z0-9]{2,4}$/i, '')}` : ''); if (idea.length < 4) return { ok: false, message: 'Say what the video is about.' }
  if (o.format === 'long' && (o.style === 'auto' || (Array.isArray(o.auto) && o.auto.includes('style'))) && picturesIn(s(o.lines, 40_000)) > 5) { o.style = 'real'; if (Array.isArray(o.auto)) o.auto = o.auto.filter((f: unknown) => f !== 'style') } // the script brings its own pictures
  const auto = AUTO_FIELDS.filter((f) => (Array.isArray(o.auto) && o.auto.includes(f)) || o[f] === 'auto'); if (auto.length) { const p = rulePicks(idea, s(o.tone, 120)); for (const f of auto as AutoField[]) o[f] = p[f]; if (o.style === 'real' && o.format === 'long') { if (auto.includes('music')) o.music = { track: 'auto', level: 'normal' }; if (auto.includes('captions')) o.captions = { style: 'box', color: 'red', place: 'low', size: 'normal' } } }
  if (!['short', 'long'].includes(o.format) || !(FILM_STYLES as readonly string[]).includes(o.style) || !['true', 'story', 'advice'].includes(o.truth)) return { ok: false, message: 'Choose the length, the look and the kind of video.' }
  const input: FilmInput = { idea, format: o.format, style: o.style, ...(isDrawn(o.drawn) ? { drawn: o.drawn } : {}), truth: o.truth, minutes: o.format === 'long' ? Math.min(12, Math.max(3, Math.round(Number(o.minutes) || 6))) : undefined, channel: s(o.channel, 60) || undefined, tone: s(o.tone, 120) || undefined, voice: (NARRATORS as readonly string[]).includes(o.voice) ? o.voice : 'am_michael', lines: s(o.lines, 40_000) || undefined, ...(o.voices === 'many' ? { voices: 'many' as const } : {}), ...checkLook(o), ...(rec ? { recording: rec } : {}), ...(auto.length ? { auto } : {}) }
  if (input.style === 'body') { input.truth = 'true'; delete input.voices } // health is always checked against sources, and one voice reads it
  const h = o.hero ?? {}; const role = (FILM_ROLES as readonly string[]).includes(h.role) ? h.role : undefined; if (role) input.hero = { role, skin: ['light', 'tan', 'brown', 'dark'].includes(h.skin) ? h.skin : undefined, hair: ['black', 'brown', 'blonde', 'red', 'grey', 'white'].includes(h.hair) ? h.hair : undefined }
  return { ok: true, input }
}
export interface FilmDeps { fs: JobFs; now: () => string; ask: Ask; research?: (topic: string) => Promise<FactsTable>; mask?: (s: string) => string; log?: (s: string) => void }
const usable = (f: Fact) => !f.metadata && ['confirmed', 'primary_document', 'single_source'].includes(f.status)
const storyOf = async (story: FilmStory, input: FilmInput, facts: string[], problems = storyProblems(story.lines, input)) => ({ ...story, text: linesText(story.lines), seconds: storySeconds(story.lines, input.style === 'blocky' && input.format === 'short'), hash: await storyHash(story), problems, unsourced: input.truth === 'true' ? unsourced(story.lines, facts) : [] })
/** The one failure he can do nothing about: say what it is and when it ends. Google's day turns at midnight Pacific. */
export const plainError = (e: unknown, mask: (s: string) => string = String): string => { const x = e as { name?: string; message?: string; attempts?: { reason: string }[]; cause?: unknown }, all = `${x?.message ?? e} ${(x?.attempts ?? []).map((a) => a.reason).join(' ')}`; return (/All llm providers failed/.test(all) || x?.name === 'AllProvidersExhausted') && (!x?.attempts || /rate|quota|limit/i.test(all)) ? "Today's free AI allowance is used up. It refills at 9 AM Lagos time. Try again after that." : mask(String(x?.message ?? e)) }
const fail = (d: FilmDeps, r: FilmRecord, e: unknown) => saveFilm(d.fs, d.now, r, { state: 'failed', step: undefined, waitingFor: undefined, message: plainError(e, d.mask).slice(0, 300) })

export async function filmStory(d: FilmDeps, id: string, rawInput: unknown): Promise<FilmRecord> {
  if (!ID_RE.test(id)) throw new Error('Bad film id.'); const c = checkFilmInput(rawInput); const t = d.now(); const old = await loadFilm(d.fs, id); if (old && old.state !== 'failed') throw new Error('That film already exists.')
  let r: FilmRecord = { id, rev: 0, state: 'running', stage: 'story', step: 'Writing the script', createdAt: t, updatedAt: t, title: c.ok ? c.input.idea.slice(0, 80) : 'Video', input: c.ok ? c.input : ({} as FilmInput) }
  if (!c.ok) return fail(d, r, c.message); const heard = (rawInput as { heardError?: unknown } | null)?.heardError; if (typeof heard === 'string' && heard) return fail(d, r, new Error(heard)); r = await saveFilm(d.fs, d.now, r)
  return begin(d, r)
}
/** Choices, facts, then the script. Used for a new film and for one that was stopped before its script was started. */
async function begin(d: FilmDeps, r: FilmRecord): Promise<FilmRecord> {
  const c = { input: r.input }
  try {
    let facts = r.facts; if (!r.picks) { const p = await pickFor(d.ask, c.input); c.input = p.input; r = await saveFilm(d.fs, d.now, r, { input: c.input, picks: p.picks }) }
    if (!facts && c.input.truth === 'true' && !c.input.lines) { if (!d.research) throw new Error('Research is not available, so a true story cannot be checked.'); r = await saveFilm(d.fs, d.now, r, { step: 'Finding and checking facts' }); const table = await d.research(c.input.idea); facts = table.facts.filter(usable).slice(0, 40).map((f) => ({ claim: f.claim, url: f.url, status: f.status })); if (facts.length < 4) return fail(d, r, `Only ${facts.length} usable facts were found for this, which is not enough for a true video. Try a more specific idea (names, a year, a place), or choose "Made-up story".`) }
    r = await saveFilm(d.fs, d.now, r, { facts }); return await write(d, r, { key: 'story' })
  } catch (e) { return fail(d, r, e) }
}
export async function filmRewrite(d: FilmDeps, id: string, note: string): Promise<FilmRecord> {
  let r = await loadFilm(d.fs, id); if (!r?.story) throw new Error('No script to change.'); if (r.state === 'running') throw new Error('It is still working.')
  r = await saveFilm(d.fs, d.now, r, { state: 'running', stage: 'story', waitingFor: undefined, step: 'Rewriting the script', approved: undefined }); return write(d, r, { note, key: `rewrite${r.rev}` })
}
/** A parked film, started again when the best writers should be free. What they already wrote is kept in the answers file, so nothing is asked twice. */
export async function filmResume(d: FilmDeps, id: string): Promise<FilmRecord> {
  let r = await loadFilm(d.fs, id); if (!r) throw new Error('No such film.'); if (!(r.state === 'waiting' && r.waitingFor === 'writer' && r.todo) && !(r.state === 'paused' && r.stage === 'story')) return r
  r = await saveFilm(d.fs, d.now, r, { state: 'running', waitingFor: undefined, message: undefined, step: r.todo?.note ? 'Rewriting the script' : 'Writing the script' }); return r.todo ? write(d, r, r.todo) : begin(d, r)
}
/** His own script for a film whose script is not there yet. It is used word for word, in the same film, so nothing keeps waiting or asking. The facts stay as a list to check against. */
export async function filmUseScript(d: FilmDeps, id: string, text: string): Promise<FilmRecord> {
  let r = await loadFilm(d.fs, id); if (!r) throw new Error('No such film.'); if (!((r.state === 'waiting' && r.waitingFor === 'writer') || ((r.state === 'paused' || r.state === 'failed') && r.stage === 'story'))) return r
  const lines = scriptIn(text).trim().slice(0, 40_000); if (lines.split(/\s+/).filter(Boolean).length < 20) return saveFilm(d.fs, d.now, r, { message: 'That script is too short, so it was not used. It needs at least 20 words.' })
  const { voices: _, ...input } = r.input; r = await saveFilm(d.fs, d.now, r, { state: 'running', waitingFor: undefined, message: undefined, retryAt: undefined, tries: undefined, busyUntil: undefined, story: undefined, step: 'Reading your script', input: { ...input, lines, format: input.format } }); return r.picks ? write(d, r, { key: `own${r.rev}` }) : begin(d, { ...r, todo: undefined })
}
/** Google is asked once. If its best writers cannot answer, the film stops there and asks for his script. It never asks again by itself, so no free requests are wasted. */
const lagos = (t: number) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', weekday: 'short', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(t))
/** Write, then a strict reader judges it. If the best writers cannot be reached the film is parked, never handed to a weaker one. */
async function write(d: FilmDeps, r: FilmRecord, todo: { note?: string; key: string }): Promise<FilmRecord> {
  try {
    r = await saveFilm(d.fs, d.now, r, { todo })
    const facts = r.facts?.map((f) => f.claim) ?? [], given = !!r.input.lines && !todo.note, w = await writeStory(d.ask, r.input, { facts, key: todo.key, ...(todo.note ? { note: todo.note, previous: r.story?.lines } : {}) })
    let made: FilmStory = w.story, verdict: StoryVerdict | undefined; if (!given) { r = await saveFilm(d.fs, d.now, r, { step: 'A strict editor is reading it' }); try { const p = await polishStory(d.ask, r.input, made, facts, todo.key); made = p.story; verdict = p.verdict } catch (e) { if (e instanceof WaitForBest) throw e; d.log?.(`the strict check failed: ${(e as Error).message}`) } }
    const story = { ...(await storyOf(made, r.input, facts)), ...(verdict ? { verdict } : {}) }
    return await saveFilm(d.fs, d.now, r, { state: 'waiting', waitingFor: 'script', step: undefined, story, retryAt: undefined, tries: undefined, todo: undefined, title: story.titles[0] ?? r.title, message: !given && !verdict ? 'The strict check could not run on this one, so read it carefully before you approve.' : verdict && !verdict.pass ? 'Not good enough yet. The strict check still found faults, listed below. Ask for a change, edit it, or drop this idea.' : todo.note ? 'Here is the new version.' : 'Read the script. Change any line you like, then approve it.' })
  } catch (e) {
    if (e instanceof WaitForBest) {
      const why = e.why === 'used_up' ? `Google's free limit for today is used up. It resets around ${lagos(e.at)} (Lagos).` : 'Google is too busy to write right now.'
      if (todo.note && r.story) return saveFilm(d.fs, d.now, r, { state: 'waiting', stage: 'story', waitingFor: 'script', step: undefined, todo: undefined, tries: undefined, retryAt: undefined, message: `${why} Nothing was changed. Your last version is still here: edit the lines yourself, or ask again later.` })
      return saveFilm(d.fs, d.now, r, { state: 'paused', stage: 'story', waitingFor: undefined, step: undefined, todo, tries: undefined, retryAt: undefined, message: `${why} It stopped after one try. Paste your own script to go on now, or tap Continue later to ask Google once more.` })
    }
    if (todo.note && r.story) return saveFilm(d.fs, d.now, r, { state: 'waiting', waitingFor: 'script', step: undefined, todo: undefined, retryAt: undefined, message: `It could not be rewritten (${plainError(e, d.mask).slice(0, 160)}). The last version is still here.` })
    return fail(d, r, e)
  }
}
/** Script approval. The hash proves the owner saw this version; `text` is the version with their own edits, and that is what gets made. */
export async function filmApproveScript(d: FilmDeps, id: string, a: { hash?: string; text?: string; recording?: unknown; look?: unknown; style?: unknown; drawn?: unknown; voice?: unknown }): Promise<{ ok: boolean; film: FilmRecord | null; message?: string }> {
  let r = await loadFilm(d.fs, id); if (!r?.story) return { ok: false, film: null, message: 'No such script.' }; if (!['waiting', 'failed', 'paused'].includes(r.state)) return { ok: false, film: r, message: 'This script is not waiting for approval.' }
  if (a.hash !== r.story.hash) return { ok: false, film: await saveFilm(d.fs, d.now, r, { message: 'The script changed since you opened it. Read it again, then approve.' }), message: 'hash' }
  let story = r.story; if (a.text && a.text.trim() !== story.text) { const lines = parseEdited(a.text, story.cast, oneVoice(r.input) && story.lines.every((l) => l.who === 'N')); if (lines.length < 2) return { ok: false, film: await saveFilm(d.fs, d.now, r, { message: 'The edited script is empty, so nothing was approved.' }), message: 'empty' }; story = await storyOf({ ...story, lines }, r.input, r.facts?.map((f) => f.claim) ?? []) }
  if (a.recording === null) { const { recording: _, ...rest } = r.input; r = { ...r, input: rest } } else if (checkUpload(a.recording)) r = { ...r, input: { ...r.input, recording: checkUpload(a.recording) as Upload } }
  r = { ...r, input: { ...r.input, ...checkLook(a.look), ...((FILM_STYLES as readonly string[]).includes(a.style as string) ? { style: a.style as FilmInput['style'] } : {}), ...(isDrawn(a.drawn) ? { drawn: a.drawn } : {}), ...((NARRATORS as readonly string[]).includes(a.voice as string) ? { voice: a.voice as string } : {}) } }
  r = await saveFilm(d.fs, d.now, r, { state: 'running', stage: 'board', waitingFor: undefined, step: 'Planning the scenes', message: undefined, story, planned: false, fixing: undefined, approved: { script: story.hash } })
  try {
    const { board, report } = await planBoard(d.ask, story, r.input, { log: d.log }); const pack = await writePack(d.ask, story, r.input, board.scenes, r.facts); if (pack.title_card) board.title_card = pack.title_card; board.thumbs = pack.thumbs
    await writeBoard(d.fs, id, board, story, r.input); return { ok: true, film: await saveFilm(d.fs, d.now, r, { step: r.input.recording ? 'Matching your recording to the script' : 'Recording the voices', planned: true, scenes: describe(board, story), boardRev: (r.boardRev ?? 0) + 1, pack, title: pack.titles[0] ?? r.title, boardNote: report.failedBatches ? `The free AI was busy for ${report.failedBatches} of ${report.batches} parts, so simple scenes were used there. Check them.` : undefined }) }
  } catch (e) { return { ok: false, film: await fail(d, r, e), message: 'failed' } }
}
const describe = (b: Storyboard, s: FilmStory) => b.scenes.map((x) => ({ line: x.line, text: s.lines[x.line].text, what: x.card ? `${x.card.type}: ${[x.card.a, x.card.b, x.card.value, x.card.text, x.card.title, x.card.label].filter((q) => typeof q === 'string').slice(0, 2).join(' ')}`.replace(/: $/, ' card') : b.style === 'body' ? bodyWords(x) : x.image ? `picture: ${x.image.search}` : `${x.people.map((p) => p.who.toLowerCase()).join(' and ') || 'empty'} in ${x.place.replace(/_/g, ' ')}` }))
async function writeBoard(fs: JobFs, id: string, board: Storyboard, story: FilmStory, input: FilmInput) {
  const voices: Record<string, { voice: string; speed: number }> = { N: { voice: input.voice ?? 'am_michael', speed: input.format === 'short' ? (input.style === 'blocky' ? 1.2 : 1.08) : 1.03 } }; for (const c of story.cast as CastMember[]) voices[c.id] = { voice: c.voice, speed: c.speed ?? 1.03 }
  await fs.write(F.board(id), JSON.stringify({ ...board, ...(input.captions ? { captions: input.captions } : {}), ...(input.music ? { track: input.music } : {}) }) + '\n'); await fs.write(F.voice(id), JSON.stringify({ ...(input.recording ? { own: input.recording.url } : {}), voices, lines: story.lines.map((l, i) => ({ who: l.who, text: l.text, say: speakable(l.text), gap: i < story.lines.length - 1 && story.lines[i + 1].who !== l.who ? 0.2 : 0.12 })) }) + '\n')
}
/** Text for the voice: years and money said the way people say them. The captions keep the written form. */
export function speakable(t: string): string {
  const T = ['', 'ten', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'], O = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'], two = (n: number) => (n < 20 ? O[n] : `${T[Math.floor(n / 10)]}${n % 10 ? '-' + O[n % 10] : ''}`)
  return t.replace(/\b(1[1-9]|20)(\d\d)\b(?![,.]\d|%)/g, (_m, a, b) => (a === '20' && +b < 10 ? (+b ? `two thousand ${O[+b]}` : 'two thousand') : `${two(+a)} ${+b === 0 ? 'hundred' : +b < 10 ? 'oh ' + O[+b] : two(+b)}`)).replace(/\$(\d[\d,.]*\d|\d)\s*(thousand|million|billion|trillion)/gi, '$1 $2 dollars').replace(/\$(\d[\d,]*)(?!\.?\d)/g, '$1 dollars').replace(/%/g, ' percent').replace(/&/g, ' and ')
}
export async function filmBoardReady(fs: JobFs, now: () => string, id: string, x: { seconds: number; files?: Record<string, FilmFile>; problem?: string }): Promise<FilmRecord> {
  const r = await loadFilm(fs, id); if (!r) throw new Error('No such film.'); return saveFilm(fs, now, r, { state: 'waiting', stage: 'board', waitingFor: 'scenes', step: undefined, seconds: Math.round(x.seconds), files: { ...r.files, ...x.files }, message: x.problem ?? 'Check the scenes. Ask for a change on any of them, or approve to make the video.' })
}
export async function filmFix(d: FilmDeps, id: string, fixes: { scene: number; note: string }[]): Promise<{ film: FilmRecord; changed: number[] }> {
  let r = await loadFilm(d.fs, id); const b = await rd<Storyboard>(d.fs, F.board(id)); if (!r?.story || !b) throw new Error('No scenes to change.'); if (r.state === 'running') throw new Error('It is still working.')
  r = await saveFilm(d.fs, d.now, r, { state: 'running', stage: 'board', waitingFor: undefined, step: 'Changing scenes', fixing: fixes, approved: { script: r.approved?.script } })
  const x = await changeScenes(d.ask, b, r.story!, fixes, `fix${r.rev}`); await d.fs.write(F.board(id), JSON.stringify(x.board) + '\n')
  return { changed: x.changed, film: await saveFilm(d.fs, d.now, r, { step: 'Drawing the new scenes', fixing: undefined, scenes: describe(x.board, r.story!), boardRev: (r.boardRev ?? 1) + 1 }) }
}
/** Made on his own phone or laptop: nothing was stored here, so the record only says so. */
export async function filmMade(fs: JobFs, now: () => string, id: string, a: { boardRev?: number; minutes?: number }): Promise<{ ok: boolean; film: FilmRecord | null }> {
  const r = await loadFilm(fs, id); if (!r?.story || !r.boardRev || r.input.style !== 'body' || r.state === 'running' || a.boardRev !== r.boardRev) return { ok: false, film: r }; const pack = r.pack && { ...r.pack, description: withCredit(r.pack.description, r.input.music) }
  return { ok: true, film: await saveFilm(fs, now, r, { state: 'done', stage: 'render', waitingFor: undefined, step: undefined, madeOn: 'device', approved: { ...r.approved, scenes: r.boardRev }, pack, tookMinutes: Math.max(1, Math.round(a.minutes ?? 1)), message: 'Your video is ready. It was made on your own device, so save it there.' }) }
}
/** The render gate, and how many machines share the work. Factors are minutes of work per minute of video on one GitHub machine. */
export const RENDER_FACTOR: Record<FilmInput['style'], { short: number; long: number }> = { stick: { short: 4, long: 4 }, blocky: { short: 24, long: 20 }, real: { short: 9, long: 9 }, body: { short: 100, long: 100 } }
export async function filmRender(fs: JobFs, now: () => string, id: string, a: { boardRev?: number; title?: string; look?: unknown }): Promise<{ ok: boolean; parts: number; seconds: number; message?: string }> {
  const r = await loadFilm(fs, id); const no = (message: string) => ({ ok: false, parts: 0, seconds: 0, message }); if (!r?.story || !r.seconds) return no('The scenes are not ready.')
  if (r.approved?.script !== r.story.hash) return no('The script on file is not the one that was approved.'); if (r.state === 'running' || !r.boardRev || r.stage === 'story') return no('This film is not waiting for a render.'); if (r.input.style === 'body' && r.input.format === 'long') return no('Long videos in this look are made on your phone or laptop.')
  if (a.boardRev !== r.boardRev) { await saveFilm(fs, now, r, { message: 'The scenes changed since you opened them. Look again, then approve.' }); return no('The scenes changed.') }
  const parts = Math.min(16, Math.max(1, Math.ceil((r.seconds / 60) * RENDER_FACTOR[r.input.style][r.input.format] / 5))); const look = checkLook(a.look); await saveFilm(fs, now, r, { state: 'running', stage: 'render', waitingFor: undefined, message: undefined, input: { ...r.input, ...look }, step: `Making the video on ${parts} machine${parts > 1 ? 's' : ''}`, approved: { ...r.approved, scenes: r.boardRev }, ...(a.title ? { title: a.title.slice(0, 100) } : {}) }); return { ok: true, parts, seconds: r.seconds }
}
export async function filmDone(fs: JobFs, now: () => string, id: string, x: { files: Record<string, FilmFile>; credits?: string; tookMinutes?: number; problem?: string }): Promise<FilmRecord> {
  const r = await loadFilm(fs, id); if (!r) throw new Error('No such film.'); const pack: FilmPack | undefined = r.pack && x.credits ? { ...r.pack, description: r.pack.description.includes('Pictures:') ? r.pack.description : `${r.pack.description}\n\nPictures:\n${x.credits}`.slice(0, 4800) } : r.pack && { ...r.pack }
  if (pack) pack.description = withCredit(pack.description, r.input.music)
  return saveFilm(fs, now, r, { state: 'done', stage: 'render', waitingFor: undefined, step: undefined, message: x.problem ?? 'Your video is ready.', files: { ...r.files, ...x.files }, credits: x.credits, pack, tookMinutes: x.tookMinutes })
}
export async function filmFail(fs: JobFs, now: () => string, id: string, message: string): Promise<void> { const r = await loadFilm(fs, id); if (!r || r.state !== 'running') return; if (r.find) { const m = /Error: ([^{}]{12,220})$/.exec(message)?.[1]; await saveFilm(fs, now, r, { state: 'failed', step: undefined, message: m ?? 'The search stopped. Try again in a few minutes.' }); return } const back = r.stage === 'render' || (r.stage === 'board' && r.seconds) ? 'scenes' : r.stage === 'board' ? 'script' : undefined; await saveFilm(fs, now, r, { state: 'failed', step: undefined, waitingFor: back, message: message.slice(0, 300) }) }
/** Stop: whatever was being made is parked where it is. Nothing already finished is lost. A film that finished in the same moment stays finished. */
export async function filmStop(fs: JobFs, now: () => string, id: string): Promise<FilmRecord | null> {
  const r = await loadFilm(fs, id); if (!r || !(r.state === 'running' || r.state === 'failed' || (r.state === 'waiting' && r.waitingFor === 'writer'))) return r
  return saveFilm(fs, now, r, { state: 'paused', waitingFor: undefined, step: undefined, retryAt: undefined, busyUntil: undefined, message: r.stage === 'story' ? 'You stopped it while the script was being written. Continue carries on from there.' : r.stage === 'board' ? 'You stopped it while the scenes were being made. Your script is safe. Continue makes the scenes.' : 'You stopped it while the video was being made. Your script and scenes are safe. Continue starts the drawing again.' })
}
/** Continue in the middle of the scenes: redo the change that was cut off, or record and draw what is already planned, or plan it. */
export async function filmContinueBoard(d: FilmDeps, id: string): Promise<{ ok: boolean; film: FilmRecord | null }> {
  const r = await loadFilm(d.fs, id); if (r?.rank && r.state === 'paused') return { ok: true, film: await saveFilm(d.fs, d.now, r, { state: 'running', stage: 'board', message: undefined, step: RANK_STEP }) }
  if (!r?.story || r.state !== 'paused' || r.stage !== 'board' || !r.approved?.script) return { ok: false, film: r }
  if (r.planned && r.fixing?.length) return { ok: true, film: (await filmFix(d, id, r.fixing)).film }
  if (r.planned) return { ok: true, film: await saveFilm(d.fs, d.now, r, { state: 'running', message: undefined, step: r.input.recording ? 'Matching your recording to the script' : 'Recording the voices' }) }
  return filmApproveScript(d, id, { hash: r.story.hash })
}
/** Shown while it waits for a busy writer. Written beside the running job's own copy, so the next real step replaces it. */
export async function filmBusy(fs: JobFs, now: () => string, id: string, at: number | null): Promise<void> { const r = await loadFilm(fs, id); if (r?.state === 'running') await fs.write(F.film(id), JSON.stringify({ ...r, busyUntil: at == null ? undefined : new Date(at).toISOString(), updatedAt: now() }, null, 1) + '\n') }
/** The list on the Projects screen, newest first. */
export const filmIndex = (all: FilmRecord[]) => all.filter((r) => !r.find).map((r) => ({ id: r.id, title: r.title, state: r.state, stage: r.stage, waitingFor: r.waitingFor, retryAt: r.retryAt, step: r.step, message: r.message, style: r.input.style, ...(r.rank ? { rank: true } : {}), format: r.input.format, seconds: r.seconds ?? r.story?.seconds, channel: r.input.channel, updatedAt: r.updatedAt, thumb: !!r.files?.thumb1 })).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 100)


// ---------- ranking Shorts
const RANK_STEP = 'Cutting your clips, recording the voice and making the video'
/** Starts one, or makes one again after he changed a joke, a sound, an order or a moment. */
export async function rankStart(d: Pick<FilmDeps, 'fs' | 'now'>, id: string, raw: unknown): Promise<{ ok: boolean; film: FilmRecord }> {
  const t = d.now(), old = await loadFilm(d.fs, id), c = checkRank(raw); if (old && !old.rank) throw new Error('That is not a ranking Short.'); if (old?.state === 'running') throw new Error('It is still working.')
  if (!c.ok) { const f = old ?? { id, rev: 0, state: 'failed' as const, stage: 'board' as const, createdAt: t, updatedAt: t, title: 'Ranking Short', input: rankFilmInput({ title: 'Ranking Short', clips: [] } as never), rank: raw as RankInput }; return { ok: false, film: await saveFilm(d.fs, d.now, f, { state: 'failed', message: c.message }) } }
  const r = c.input, x = rankFiles(r), base: FilmRecord = old ?? { id, rev: 0, state: 'running', stage: 'board', createdAt: t, updatedAt: t, title: r.title, input: rankFilmInput(r) }
  await d.fs.write(`${F.dir(id)}/rank.json`, JSON.stringify(x.rank) + '\n'); await d.fs.write(`${F.dir(id)}/parts.json`, JSON.stringify(x.parts) + '\n'); await d.fs.write(F.voice(id), JSON.stringify(x.script) + '\n')
  const pack = rankPack(r); return { ok: true, film: await saveFilm(d.fs, d.now, base, { state: 'running', stage: 'board', waitingFor: undefined, message: undefined, step: RANK_STEP, title: pack.titles[0], input: rankFilmInput(r), rank: r, story: await rankStory(r), pack, boardRev: (base.boardRev ?? 0) + 1 }) }
}
/** The whole video is made in one go, so it is finished here. */
export async function rankReady(fs: JobFs, now: () => string, id: string, x: { seconds: number; files?: Record<string, FilmFile> }): Promise<FilmRecord> {
  const r = await loadFilm(fs, id); if (!r?.rank) throw new Error('No such ranking Short.'); const story = r.story && { ...r.story, seconds: Math.round(x.seconds) }
  return saveFilm(fs, now, r, { state: 'done', stage: 'render', waitingFor: undefined, step: undefined, story, seconds: Math.round(x.seconds), files: { ...r.files, ...x.files }, message: 'Your video is ready.' })
}

// ---------- finding clips for a ranking title
export async function findStart(d: Pick<FilmDeps, 'fs' | 'now'>, id: string, raw: unknown): Promise<{ ok: boolean; film: FilmRecord }> {
  const t = d.now(), c = checkFind(raw), old = await loadFilm(d.fs, id); if (old) throw new Error('That id is taken.'); const find = c.ok ? c.input : { title: '' }
  const f: FilmRecord = { id, rev: 0, state: 'running', stage: 'board', createdAt: t, updatedAt: t, title: find.title, input: rankFilmInput({ title: find.title, clips: [], voice: 'am_puck' } as never), find }
  if (!c.ok) return { ok: false, film: await saveFilm(d.fs, d.now, f, { state: 'failed', message: c.message }) }
  await d.fs.write(`${F.dir(id)}/find.json`, JSON.stringify(find) + '\n'); return { ok: true, film: await saveFilm(d.fs, d.now, f, { step: 'Looking for clips, watching them and picking the funniest' }) }
}
export async function findReady(fs: JobFs, now: () => string, id: string, found: FoundSet, files: Record<string, FilmFile>): Promise<FilmRecord> {
  const r = await loadFilm(fs, id); if (!r?.find) throw new Error('No such search.'); const clips = found.clips.filter((c) => files[`c${c.n}`]); if (!clips.length) return saveFilm(fs, now, r, { state: 'failed', step: undefined, message: 'The clips could not be stored. Try again.' })
  return saveFilm(fs, now, r, { state: 'done', step: undefined, message: undefined, files, found: { ...found, clips } })
}
