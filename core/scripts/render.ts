/** Render runner: job.json -> video.mp4 + credits.txt + manifest.json. Used by .github/workflows/render.yml and locally.
 *  npx tsx scripts/render.ts ../jobs/test20/job.json [--tts silent|sapi|kokoro] [--no-net]
 *  Never prints a key. Real videos need an approval in the job file whose hash matches the script; the 20-second test is marked technical_test. */
import { readFileSync, existsSync, mkdirSync, writeFileSync, readdirSync, statSync, renameSync, unlinkSync } from 'node:fs'
import { resolve, dirname, join } from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { createRouter, MemoryStore, planScenes, toAss, creditsText, totalSeconds, FORMATS, scriptHash, type RenderFormat, type RenderSentence, type Scene, type Asset, intentFor, planShots, planTransitions, buildPackage, stamp, FADES, buildCard, resolveStyle, assColor, ffColor, type StyleChoice, type CardSpec, type ShotIntent, type ShotPlan } from '../src'

const argv = process.argv.slice(2); const jobPath = resolve(argv.find((a) => !a.startsWith('--')) ?? '')
const flag = (n: string) => { const i = argv.indexOf(`--${n}`); return i < 0 ? undefined : (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : 'true') }
if (!existsSync(jobPath)) { console.error('usage: render.ts <job.json>'); process.exit(2) }
interface Job { id: string; format: RenderFormat; topic: string; title?: string; technical_test?: boolean; sentences: (RenderSentence & { kind?: 'claim' | 'framing'; factIds?: string[] })[]
  avoidNames?: string[]; uploads?: { sentence: number; file: string }[]; clip?: { file?: string; sentence?: number; label?: string; trimStart?: number; cropX?: number; keepAudio?: boolean; duck?: number }; style?: StyleChoice; voice?: { engine?: string; name?: string }; approval?: { jobId: string; scriptHash: string } }
const job: Job = JSON.parse(readFileSync(jobPath, 'utf8')); const jobDir = dirname(jobPath); const outDir = join(jobDir, 'out'); const work = join(outDir, 'work')
mkdirSync(work, { recursive: true })
const { look, captions: capStyle } = resolveStyle({ ...job.style, ...(flag('look') ? { look: flag('look') } : {}), ...(flag('captions') ? { captions: flag('captions') } : {}) }) // the look and the caption style come from the job file; nothing below hard-codes a colour, font, grain or caption value
const T0 = Date.now(); mkdirSync(join(work, 'fonts'), { recursive: true }); for (const f of readdirSync(resolve(process.cwd(), '../render/fonts'))) if (f.endsWith('.ttf')) writeFileSync(join(work, 'fonts', f), readFileSync(resolve(process.cwd(), '../render/fonts', f)))
const log = (...a: unknown[]) => console.log(`[render +${Math.round((Date.now() - T0) / 1000)}s]`, ...a)

// 1. approval gate (a real video needs the user's approval; the technical test uses invented, non-factual lines)
if (!job.technical_test) {
  const h = await scriptHash(job.sentences.map((s) => ({ text: s.text, kind: s.kind ?? 'framing', factIds: s.factIds ?? [] })) as never)
  if (!job.approval || job.approval.scriptHash !== h) { console.error('Refused: no approval in the job file that matches this exact script. Approve it in the app, then render.'); process.exit(3) }
}

// 2. env: file (local) then process env (Actions secrets). Only these names are read.
const env: Record<string, string> = {}
for (const p of [resolve(process.cwd(), '../.env'), resolve(process.cwd(), '.env')]) if (existsSync(p)) for (const l of readFileSync(p, 'utf8').split(/\r?\n/)) { const m = /^\s*([A-Za-z_]\w*)\s*=\s*(.*?)\s*$/.exec(l); if (m && m[2]) env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2') }
for (const k of ['PIXABAY_API_KEY']) if (process.env[k]) env[k] = process.env[k]!
const secrets = Object.values(env).filter((v) => v.length >= 6); const mask = (s: string) => secrets.reduce((o, v) => o.split(v).join('***'), s)

const ff = (args: string[], cwd?: string) => { const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { encoding: 'utf8', cwd }); if (r.status !== 0) throw new Error('ffmpeg failed: ' + mask(r.stderr.slice(-800))) }
const probe = (f: string) => parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' }).trim())

// 3. voice: one wav per sentence + exact durations
const texts = job.sentences.map((s) => s.text); const wavDir = join(work, 'voice'); mkdirSync(wavDir, { recursive: true })
let engine = flag('plan-only') ? 'silent' : (flag('tts') ?? job.voice?.engine ?? 'auto') // planning shots needs no voice: sentence timing is not used
const have = (cmd: string[]) => spawnSync(cmd[0], cmd.slice(1), { encoding: 'utf8' }).status === 0
if (engine === 'auto') engine = have(['python', '-c', 'import kokoro_onnx']) ? 'kokoro' : have(['python3', '-c', 'import kokoro_onnx']) ? 'kokoro' : process.platform === 'win32' ? 'sapi' : 'silent'
const wav = (i: number) => join(wavDir, `s${String(i).padStart(3, '0')}.wav`)
if (engine === 'kokoro') {
  const py = have(['python', '-c', 'import kokoro_onnx']) ? 'python' : 'python3'
  writeFileSync(join(work, 'sentences.json'), JSON.stringify(texts)); execFileSync(py, [resolve(process.cwd(), '../render/kokoro_tts.py'), join(work, 'sentences.json'), wavDir, job.voice?.name ?? 'af_sarah'], { stdio: 'inherit', cwd: outDir, env: { ...process.env, KOKORO_MODELS: resolve(process.cwd(), '../jobs/models') } })
} else if (engine === 'sapi') {
  writeFileSync(join(work, 'sapi.ps1'), `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $t = Get-Content -Raw -Encoding UTF8 '${join(work, 'sentences.json').replace(/'/g, "''")}' | ConvertFrom-Json; for ($i=0; $i -lt $t.Count; $i++) { $s.SetOutputToWaveFile(('${wavDir.replace(/'/g, "''")}\\s{0:D3}.wav' -f $i)); $s.Speak($t[$i]); $s.SetOutputToNull() }`)
  writeFileSync(join(work, 'sentences.json'), JSON.stringify(texts)); execFileSync('powershell', ['-NoProfile', '-File', join(work, 'sapi.ps1')], { stdio: 'inherit' })
} else { // silent: timing only, for checking the picture side. The video says so in the manifest.
  texts.forEach((t, i) => ff(['-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono', '-t', String(Math.max(1, t.split(/\s+/).length / 2.6)), wav(i)]))
}
const durations = texts.map((_, i) => probe(wav(i))); log('voice engine:', engine, 'durations', durations.map((d) => d.toFixed(1)).join(' '))

// provider router (Pixabay needs its key; Wikimedia Commons needs none) and a downloader
const router = createRouter({ store: new MemoryStore(), ctx: { fetch, env, now: () => Date.now() } as never })
const dl = async (url: string, to: string) => { const r = await fetch(url, { headers: { 'user-agent': 'Reelwright-render/0.1' } }); if (!r.ok) throw new Error(`download ${r.status}`); writeFileSync(to, Buffer.from(await r.arrayBuffer())) }

// 4. plan: timing from the voice, one shot intent per sentence
const fmt = job.format; const spec = FORMATS[fmt]; const gap = 0.3
const clipSentence = job.clip ? (job.clip.sentence ?? 1) : -1
let clipFile: string | undefined
if (job.clip) {
  const local = resolve(jobDir, job.clip.file ?? 'local/clip.mp4')
  if (process.env.CLIP_URL) { clipFile = join(work, 'clip_dl.mp4'); try { await dl(process.env.CLIP_URL, clipFile); log('clip downloaded at render time (address not logged)') } catch { clipFile = undefined; log('clip download failed') } }
  else if (existsSync(local)) {
    if (existsSync(join(dirname(local), 'clip.standin')) && !job.technical_test) { console.error('Refused: the clip in the clip slot is a generated test pattern (stand-in), which only a technical test may use. Supply your own clip or choose "use a drawn card" in the shot review.'); process.exit(6) }
    clipFile = local
  }
}
const scenes: Scene[] = planScenes(job.sentences, { format: fmt, topic: job.topic, durations, gap, avoidNames: job.avoidNames })
const intents = job.sentences.map((s, i) => intentFor(s.text, i, { topic: job.topic, avoidNames: job.avoidNames, clipSlot: i === clipSentence }))

// 5. choose a visual for every scene. Stock only when its own title/tags pass the relevance check; otherwise a labelled card.
interface Choice { scene: number; sentence: number; text: string; mode: string; visual: string; why: string; query?: string; asset?: { id: string; title?: string; tags?: string[]; license: string; creator?: string; page?: string }; matched?: string[]; layout?: string; placeholder?: boolean; /** where the asset came from: Pixabay | Wikimedia Commons | Openverse | card | upload | placeholder */ host?: string; rejected: { title: string; reason: string }[]; weak?: string; move?: string }
const choices: Choice[] = []; const cache = new Map<string, Asset[]>()
let lastCall = 0
const search = async (kind: 'stock_video' | 'stock_image', query: string) => { const k = `${kind}|${query}`; if (cache.has(k)) return cache.get(k)!; let r: Asset[] = []; const wait = 700 - (Date.now() - lastCall); if (wait > 0) await new Promise((res) => setTimeout(res, wait)); lastCall = Date.now(); try { r = (await router.run<{ query: string; max: number }, Asset[]>(kind, { query, max: 15 }, { jobId: job.id })).output.filter((a) => a.kind !== 'engine') } catch (e) { log(`${kind} "${query}":`, mask(String((e as Error).message)).slice(0, 120)) } cache.set(k, r); return r }
const num = (t: string) => /\$\s?\d[\d,.]*(?:\s?(?:million|billion))?|\b\d[\d,.]*\s?(?:%|percent|million|billion)?/.exec(t)?.[0]?.trim()
const hostOf = (u?: string) => { if (!u) return undefined; try { return new URL(u).host.replace(/^www\./, '') } catch { return u } }
const cardFor = (t: Intent, text: string, sentence = 0, o: { explicit?: boolean; photoSlot?: boolean } = {}): Scene['visual'] => {
  let card = t.fallback; const src = job.sentences[sentence]?.source; const source = src ? `Source: ${hostOf(src)}` : undefined
  if (card === 'clip_slot' && o.explicit) card = 'drawn' // you chose "use a drawn card" for the slot
  if (card === 'clip_slot' && o.photoSlot) return { kind: 'card', spec: { card: 'photo_slot', text: '' } }
  const years = (text.match(/\b(?:1[5-9]|20)\d{2}\b/g) ?? []); const subj = (t.subject[0] ?? t.setting[0] ?? job.topic.split(/\s+/)[0] ?? 'scene')
  const spec: CardSpec = card === 'clip_slot' ? { card: 'clip_slot', text: '' }
    : card === 'title' ? { card, text: job.title ?? job.topic, kicker: job.technical_test ? 'pipeline test' : '' }
    : card === 'counter' ? { card, text: num(text) ?? '', kicker: 'by the numbers', label: text.replace(num(text) ?? '', '').replace(/\s+/g, ' ').trim().slice(0, 70) }
    : card === 'quote' ? { card, text: /["“]([^"”]+)["”]/.exec(text)?.[1] ?? text, source: source ? `— ${hostOf(src)}` : undefined }
    : card === 'timeline' ? { card, text, kicker: 'timeline', years }
    : card === 'place' ? { card, text: t.proper.filter((p) => !/^\d{4}$/.test(p)).slice(0, 3).join(' '), kicker: 'location' }
    : card === 'document' ? { card, text: t.proper.filter((p) => !/^\d{4}$/.test(p)).slice(0, 3).join(' ') || t.subject.slice(0, 2).join(' '), kicker: 'document', source, no: sentence + 1 }
    : { card: 'drawn', text: subj, label: [...t.subject, ...t.setting].slice(0, 3).join(' · '), variant: sentence }
  return { kind: 'card', spec }
}
type Intent = ShotIntent
let moveN = 0
// the shot plan: locked file next to the job (same picks on every machine), or planned now. A real video only uses shots you confirmed.
const planFile = join(jobDir, 'shots.json')
let plan: ShotPlan
if (existsSync(planFile)) { plan = JSON.parse(readFileSync(planFile, 'utf8')); log('using the locked shot plan', planFile.split(/[\\/]/).slice(-2).join('/')) }
else {
  plan = await planShots(job.sentences, { jobId: job.id, topic: job.topic, avoidNames: job.avoidNames, clipSentence }, (kind, q) => search(kind, q))
  // small previews for the shot review screen, saved once (never hotlinked): the first six options of each sentence
  const tdir = join(jobDir, 'thumbs'); mkdirSync(tdir, { recursive: true })
  for (const e of plan.entries) for (const c of e.candidates.slice(0, 6)) if (c.thumb) { const raw = join(tdir, `${c.id.replace(/[^\w]/g, '_')}.src`); const jpg = join(tdir, `${c.id.replace(/[^\w]/g, '_')}.jpg`); try { await dl(c.thumb, raw); ff(['-i', raw, '-vf', 'scale=240:-2', '-frames:v', '1', '-q:v', '5', jpg]); c.thumbFile = `thumbs/${c.id.replace(/[^\w]/g, '_')}.jpg`; unlinkSync(raw) } catch { /* no preview: the screen shows the title only */ } }
  writeFileSync(planFile, JSON.stringify(plan, null, 2)); log('planned shots and wrote', planFile.split(/[\\/]/).slice(-2).join('/'))
}
if (flag('plan-only')) { log('plan only: shots.json and thumbs are written, nothing rendered'); process.exit(0) }
writeFileSync(join(outDir, 'shots.json'), JSON.stringify(plan, null, 2))
if (!job.technical_test && plan.entries.some((e) => !e.locked)) { console.error('Refused: some shots are not confirmed. Review and lock every shot first.'); process.exit(4) }
const isImageFile = (f: string) => /\.(jpe?g|png|webp|gif|heic)$/i.test(f)
const partOf = new Map<number, number>()
for (const sc of scenes) {
  const e = plan.entries[sc.sentence]; const it = e.intent; const k = partOf.get(sc.sentence) ?? 0; partOf.set(sc.sentence, k + 1)
  const ch: Choice = { scene: sc.index, sentence: sc.sentence, text: sc.text, mode: it.mode, visual: '', why: e.why, rejected: e.rejected.slice(0, 4) }
  const upload = e.choice.type === 'upload' || (it.mode === 'clip_slot' && e.choice.type !== 'card')
  if (upload) {
    if (clipFile && sc.sentence === clipSentence) { sc.visual = { kind: 'clip', file: clipFile, label: job.clip?.label ?? 'Your clip' }; ch.visual = 'your clip'; ch.why = 'The clip slot: your uploaded clip plays here.' }
    else { if (e.choice.type === 'card') { sc.visual = cardFor(it, sc.text, sc.sentence, { explicit: true }); ch.visual = 'drawn card (your choice)'; ch.why = 'You chose a drawn card for this slot.' } else { sc.visual = cardFor(it, sc.text, sc.sentence, { photoSlot: sc.sentence !== clipSentence }); ch.visual = 'placeholder card (nothing uploaded)'; ch.why = 'An upload slot with nothing uploaded.'; ch.placeholder = true } }
  } else if (e.choice.type === 'candidate') {
    const chosenId = e.choice.id; const ordered = [e.candidates.find((c) => c.id === chosenId), ...e.candidates.filter((c) => c.id !== chosenId)].filter(Boolean) as typeof e.candidates
    const c = ordered[k] ?? ordered[0]; const ext = c.kind === 'video' ? 'mp4' : /\.png/i.test(c.url) ? 'png' : 'jpg'; const f = join(work, `asset${sc.index}.${ext}`)
    try { await dl(c.url, f); sc.visual = { kind: c.kind, query: c.query, file: f, license: { title: `${c.id.split(':')[0][0].toUpperCase()}${c.id.split(':')[0].slice(1)} ${c.kind === 'video' ? 'video' : 'photo'}`, creator: c.creator, license: c.license, url: c.page ?? c.url, source: c.id.split(':')[0] } }
      ch.visual = c.kind === 'video' ? 'stock video' : 'stock photo'; ch.query = c.query; ch.matched = c.matched; ch.asset = { id: c.id, title: c.title, tags: c.tags, license: c.license, creator: c.creator, page: c.page }; ch.why = `Query "${c.query}"; title/tags match: ${c.matched.join(', ')}.`
      if (it.setting.length && !c.matched.some((m) => it.setting.includes(m))) ch.weak = `does not match the setting (${it.setting.join(', ')}); matches ${c.matched.join(', ')}`
    } catch { sc.visual = cardFor(it, sc.text, sc.sentence); ch.visual = `${it.fallback} card (fallback)`; ch.why = 'The chosen file could not be downloaded; a card is used.'; ch.weak = 'download failed' }
  } else { sc.visual = cardFor(it, sc.text, sc.sentence, { explicit: true }); ch.visual = `${it.fallback === 'clip_slot' ? 'drawn' : it.fallback} card`; if (it.mode === 'stock') ch.weak = 'no licensed stock matched; card used' }
  const up = job.uploads?.find((u) => u.sentence === sc.sentence); if (up && existsSync(resolve(jobDir, up.file))) { sc.visual = { kind: 'clip', file: resolve(jobDir, up.file), label: 'Your upload' }; ch.visual = isImageFile(up.file) ? 'your image' : 'your clip'; ch.why = 'Your upload for this sentence.'; ch.placeholder = false; ch.asset = undefined; ch.weak = undefined }
  { const pre = ch.asset?.id.split(':')[0]; ch.host = ch.placeholder ? 'placeholder' : /your (image|clip)/.test(ch.visual) ? 'upload' : pre ? ({ pixabay: 'Pixabay', commons: 'Wikimedia Commons', openverse: 'Openverse' } as Record<string, string>)[pre] ?? pre : 'card' }
  choices.push(ch)
}

log('shots ready')
const placeholders = choices.filter((c) => c.placeholder)
// --allow-placeholders is honoured for technical tests only
if (placeholders.length && !(flag('allow-placeholders') && job.technical_test)) { console.error(`Refused: ${placeholders.length} shot(s) still show a placeholder (sentence ${[...new Set(placeholders.map((c) => c.sentence + 1))].join(', ')}). Upload a file for each, or choose "use a drawn card" in the shot review.`); process.exit(5) }
// 6. one segment per scene. Stills and stock clips get a slow move; the same move never runs twice in a row. Cards have their own motion.
const W = spec.width, H = spec.height, FPS = spec.fps
// Intermediate segments keep the grain but are capped so a grain-heavy card cannot reach 75 Mbps. The FINAL video stream is capped at 7.5 Mbps (VBV); with 160 kbit/s audio and the container the whole file stays at or under about 8 Mbps whatever the picture (about 600 MB per 10 minutes).
const enc = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-maxrate', '30M', '-bufsize', '60M', '-pix_fmt', 'yuv420p', '-an']
const FINAL_ENC = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-maxrate', '7500k', '-bufsize', '15M', '-pix_fmt', 'yuv420p']
const MOVES = ['push', 'panR', 'pull', 'tiltU', 'panL', 'tiltD'] as const
const assHead = (extra = '') => `[Script Info]\nScriptType: v4.00+\nPlayResX: ${W}\nPlayResY: ${H}\nWrapStyle: 0\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: K,${look.fonts.mono},${Math.round(W * look.layout.barLabelSize)},${assColor(look.layout.barLabel)},&H000000FF,${assColor(look.colors.ink)},${assColor(look.colors.ink)},1,0,0,0,100,100,6,0,1,0,0,5,0,0,0,1\nStyle: T,${look.fonts.display},${Math.round(W * 0.1)},${assColor(look.layout.panelText)},&H000000FF,${assColor(look.colors.ink)},${assColor(look.colors.ink, 0.61)},1,0,0,0,100,100,0,0,1,4,2,5,0,0,0,1\nStyle: D,${look.fonts.display},${Math.round(W * 0.075)},${assColor(look.colors.ink)},&H000000FF,${assColor(look.colors.ink)},${assColor(look.colors.ink)},1,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1\nStyle: DK,${look.fonts.mono},${Math.round(W * look.layout.barLabelSize)},${assColor(look.colors.muted)},&H000000FF,${assColor(look.colors.ink)},${assColor(look.colors.ink)},1,0,0,0,100,100,6,0,1,0,0,5,0,0,0,1\n${extra}\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`
const hms = (x: number) => `0:00:${x.toFixed(2).padStart(5, '0')}`
const BGC = { paper: ffColor(look.colors.paper), ink: ffColor(look.colors.ink) }
const cardSegment = (sc: Scene, v: Extract<Scene['visual'], { kind: 'card' }>, out: string) => {
  const art = buildCard(v.spec, fmt, sc.duration, look, capStyle); writeFileSync(join(work, `card${sc.index}.ass`), art.ass)
  ff(['-f', 'lavfi', '-i', `color=c=${BGC[art.bg]}:s=${W}x${H}:r=${FPS}:d=${sc.duration.toFixed(3)}`, '-vf', `format=yuv420p,noise=alls=${art.grain}:allf=t,vignette=${look.vignette},subtitles=card${sc.index}.ass:fontsdir=fonts`, '-t', sc.duration.toFixed(3), ...enc, out], work)
}
const moveFilter = (mv: typeof MOVES[number], d: number, amp: number, still: boolean) => {
  const D = d.toFixed(3); const cover = `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}`
  if (mv === 'push' || mv === 'pull') { const z = mv === 'push' ? `(1+${amp}*t/${D})` : `(1+${amp}-${amp}*t/${D})`; return `${cover},scale=w='trunc(iw*${z}/2)*2':h='trunc(ih*${z}/2)*2':eval=frame,crop=${W}:${H}` }
  const big = `scale=${Math.round(W * (1 + amp))}:${Math.round(H * (1 + amp))}:force_original_aspect_ratio=increase`; void still
  const xy = { panR: `x='(iw-ow)*t/${D}':y='(ih-oh)/2'`, panL: `x='(iw-ow)*(1-t/${D})':y='(ih-oh)/2'`, tiltU: `x='(iw-ow)/2':y='(ih-oh)*(1-t/${D})'`, tiltD: `x='(iw-ow)/2':y='(ih-oh)*t/${D}'` }[mv]
  return `${big},crop=${W}:${H}:${xy}`
}
// scene layouts for pictures and clips: full-bleed, photo + caption bar (credit line), picture-in-picture over a blurred copy, split screen with a text panel. Never the same layout twice in a row.
const LAYOUTS = ['full', 'pip', 'full', 'split', 'full', 'bar'] as const; let layoutN = 0
const textAss = (name: string, lines: { text: string; y: number; style?: string; size?: number }[], d: number) => writeFileSync(join(work, name), assHead() + lines.map((l) => `Dialogue: 0,${hms(0)},${hms(d)},${l.style ?? 'T'},,0,0,0,,{\\an5\\pos(${Math.round(W / 2)},${Math.round(H * l.y)})${l.size ? `\\fs${l.size}` : ''}}${l.text.replace(/[\\{}]/g, '')}`).join('\n') + '\n')
scenes.forEach((sc, i) => {
  const out = join(work, `seg${String(i).padStart(3, '0')}.mp4`); const d = sc.duration; const ds = d.toFixed(3); const v = sc.visual; const ch = choices[i]
  if (v.kind === 'card') { cardSegment(sc, v, out); return }
  if (!(v.kind === 'clip' || ((v.kind === 'image' || v.kind === 'video') && v.file))) throw new Error(`scene ${i} has no visual`)
  const file = v.file as string; const img = v.kind === 'image' || (v.kind === 'clip' && isImageFile(file)); const slotClip = v.kind === 'clip' && sc.sentence === clipSentence
  const layout = slotClip ? 'full' : LAYOUTS[layoutN++ % LAYOUTS.length]; ch.layout = layout
  let base: string
  if (v.kind === 'clip' && !img) { const c = job.clip ?? {}; const ax = Math.min(1, Math.max(0, (slotClip ? c.cropX : undefined) ?? 0.5)); base = `fps=${FPS},scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}:x='(iw-ow)*${ax}':y='(ih-oh)/2',setsar=1` }
  else { const mv = MOVES[moveN++ % MOVES.length]; ch.move = mv; base = `fps=${FPS},${moveFilter(mv, d, img ? 0.16 : 0.10, img)},setsar=1` }
  const first = scenes.find((x) => x.visual.kind === 'clip' && x.sentence === sc.sentence) ?? sc; const trim = slotClip ? Math.max(0, job.clip?.trimStart ?? 0) + (sc.start - first.start) : 0
  const src = img ? ['-loop', '1', '-framerate', String(FPS), '-i', file] : ['-ss', String(trim), '-stream_loop', '-1', '-i', file]
  const credit = v.kind === 'clip' ? (img ? 'Your photo' : 'Your clip') : `${(v.license?.source ?? '').replace(/^./, (c) => c.toUpperCase())} · ${v.license?.creator ?? 'unknown'}`
  const pw = Math.round(W * 0.8), ph = Math.round(pw * 1.12)
  if (layout === 'full') ff([...src, '-t', ds, '-vf', `${base},format=yuv420p`, ...enc, out])
  else if (layout === 'bar') {
    textAss(`bar${i}.ass`, [{ text: credit.toUpperCase(), y: look.layout.barTop + look.layout.barHeight / 2, style: 'K' }], d)
    ff([...src, '-t', ds, '-vf', `${base},drawbox=x=0:y=${Math.round(H * look.layout.barTop)}:w=${W}:h=${Math.round(H * look.layout.barHeight)}:color=${look.layout.barFill}:t=fill,subtitles=bar${i}.ass:fontsdir=fonts,format=yuv420p`, ...enc, out], work)
  } else if (layout === 'pip') {
    ff([...src, '-t', ds, '-filter_complex', `[0:v]${base},split=2[a][b];[a]boxblur=30:3,eq=brightness=-0.22[bg];[b]scale=${pw}:${ph}:force_original_aspect_ratio=increase,crop=${pw}:${ph},pad=iw+16:ih+16:8:8:color=white[fg];[bg][fg]overlay=(W-w)/2:${Math.round(H * 0.36)}-h/2,format=yuv420p[o]`, '-map', '[o]', ...enc, out])
  } else { // split: picture on top, text panel below
    const it = intents[sc.sentence]; const label = [...new Set([...it.subject, ...it.setting])].slice(0, 3).join(' · ').toUpperCase() || 'NOTE'
    textAss(`split${i}.ass`, [{ text: label, y: look.layout.splitLabelY, style: 'T', size: Math.round(W * look.layout.labelSize) }], d)
    ff([...src, '-f', 'lavfi', '-i', `color=c=${ffColor(look.layout.panelFill)}:s=${W}x${Math.round(H / 2)}:d=${ds}:r=${FPS},noise=alls=${look.layout.panelGrain}:allf=t,vignette=${look.vignette}`, '-t', ds, '-filter_complex', `[0:v]${base},crop=${W}:${Math.round(H / 2)}:0:${Math.round(H / 4)}[top];[top][1:v]vstack,subtitles=split${i}.ass:fontsdir=fonts,format=yuv420p[o]`, '-map', '[o]', ...enc, out], work)
  }
})
// transitions by meaning (see src/transitions.ts): a fade is added to the two segments that touch, the rest stay plain cuts
const trans = planTransitions(job.sentences.map((x) => ({ text: x.text, beat: x.beat })), { minSeconds: (i) => durations[i] })
{
  const fades = new Map<number, { in?: { d: number; c: string }; out?: { d: number; c: string } }>()
  scenes.forEach((sc, i) => {
    if (i === 0 || sc.sentence === scenes[i - 1].sentence) return
    const t = trans[sc.sentence]; if (!t || t.kind === 'cut') return; const f = FADES[t.kind]; const col = f.color === 'paper' ? BGC.paper : f.color
    if (f.in) fades.set(i, { ...fades.get(i), in: { d: f.in, c: col } }); if (f.out) fades.set(i - 1, { ...fades.get(i - 1), out: { d: f.out, c: col } })
  })
  for (const [i, f] of fades) {
    const seg = join(work, `seg${String(i).padStart(3, '0')}.mp4`); const tmp = seg.replace(/\.mp4$/, '_t.mp4'); const d = scenes[i].duration
    const chain = [f.in && `fade=t=in:st=0:d=${f.in.d}:color=${f.in.c}`, f.out && `fade=t=out:st=${Math.max(0, d - f.out.d).toFixed(3)}:d=${f.out.d}:color=${f.out.c}`].filter(Boolean).join(',')
    ff(['-i', seg, '-vf', `${chain},format=yuv420p`, '-t', d.toFixed(3), ...enc, tmp]); renameSync(tmp, seg)
  }
  log('transitions', trans.filter((t) => t.kind !== 'cut').map((t) => `${t.sentence + 1}:${t.kind}`).join(' ') || 'none')
}
writeFileSync(join(work, 'list.txt'), scenes.map((_, i) => `file 'seg${String(i).padStart(3, '0')}.mp4'`).join('\n'))
ff(['-f', 'concat', '-safe', '0', '-i', join(work, 'list.txt'), '-c', 'copy', join(work, 'video_only.mp4')])

log('segments built')
// 7. voice track on the scene timeline; the clip's own sound is ducked under the voice; captions burned in
const ins = texts.flatMap((_, i) => ['-i', wav(i)]); const filt = texts.map((_, i) => `[${i}:a]aresample=24000,apad=whole_dur=${(durations[i] + gap).toFixed(3)}[a${i}]`).join(';') + ';' + texts.map((_, i) => `[a${i}]`).join('') + `concat=n=${texts.length}:v=0:a=1[aout]`
ff([...ins, '-filter_complex', filt, '-map', '[aout]', '-ac', '1', join(work, 'voice.wav')])
let audioIn = 'voice.wav'; const clipScenes = scenes.filter((s) => s.visual.kind === 'clip'); const clipScene = clipScenes[0]
if (clipScene && clipScene.visual.kind === 'clip' && (job.clip?.keepAudio ?? true) && probeHasAudio(clipScene.visual.file)) {
  const c = job.clip!; const total = totalSeconds(scenes)
  ff(['-ss', String(Math.max(0, c.trimStart ?? 0)), '-t', (clipScenes[clipScenes.length - 1].end - clipScene.start).toFixed(3), '-i', clipScene.visual.file, '-af', `aresample=24000,apad=whole_dur=${(clipScenes[clipScenes.length - 1].end - clipScene.start).toFixed(3)},adelay=${Math.round(clipScene.start * 1000)}:all=1,apad=whole_dur=${total.toFixed(3)},atrim=0:${total.toFixed(3)}`, '-ac', '1', join(work, 'clipaudio.wav')])
  ff(['-i', 'voice.wav', '-i', 'clipaudio.wav', '-filter_complex', `[0:a]asplit=2[v1][v2];[1:a]volume=${c.duck === undefined ? 0.9 : 0.9}[ca];[ca][v2]sidechaincompress=threshold=0.02:ratio=12:attack=15:release=400:makeup=1[duck];[v1][duck]amix=inputs=2:normalize=0:duration=first[m]`, '-map', '[m]', '-ac', '1', 'mixed.wav'], work)
  audioIn = 'mixed.wav'
}
writeFileSync(join(work, 'captions.ass'), toAss(scenes, fmt, capStyle))
const finalOut = join(outDir, 'video.mp4')
ff(['-i', 'video_only.mp4', '-i', audioIn, '-vf', 'subtitles=captions.ass:fontsdir=fonts', '-map', '0:v', '-map', '1:a', ...FINAL_ENC, '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-shortest', '../video.mp4'], work)

ff(['-ss', String(Math.min(1.5, probe(finalOut) / 3)), '-i', finalOut, '-frames:v', '1', '-q:v', '3', join(outDir, 'preview.jpg')])
// 8. credits, manifest and the data the contact sheet is built from
const credits = creditsText(scenes); writeFileSync(join(outDir, 'credits.txt'), credits + (credits ? '\n' : ''))
const kinds: Record<string, number> = {}; for (const c of choices) kinds[c.visual.replace(/ \(fallback\)/, '')] = (kinds[c.visual.replace(/ \(fallback\)/, '')] ?? 0) + 1
writeFileSync(join(outDir, 'choices.json'), JSON.stringify(scenes.map((s, i) => ({ ...choices[i], start: +s.start.toFixed(2), end: +s.end.toFixed(2), intent: intents[s.sentence] })), null, 2))
const manifest = { id: job.id, format: fmt, style: { look: look.id, captions: capStyle.id, captionFont: capStyle.font, cardFonts: look.fonts }, technical_test: !!job.technical_test, voice_engine: engine, seconds: +probe(finalOut).toFixed(2), video_mbps: +(+spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=bit_rate', '-of', 'csv=p=0', finalOut], { encoding: 'utf8' }).stdout.trim() / 1e6).toFixed(2), file_mbps: +(statSync(finalOut).size * 8 / probe(finalOut) / 1e6).toFixed(2), planned_seconds: +totalSeconds(scenes).toFixed(2), width: W, height: H, fps: FPS, visual_kinds: kinds, weak_shots: choices.filter((c) => c.weak).length,
  transitions: trans.filter((t) => t.kind !== 'cut'), scenes: scenes.map((s, i) => ({ i, start: +s.start.toFixed(2), end: +s.end.toFixed(2), sentence: s.sentence, visual: choices[i].visual, move: choices[i].move, source: 'license' in s.visual && s.visual.license ? s.visual.license : undefined })) }
writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2))
// 9. the publish package, from the FINAL timeline (only when the job carries its packaging record; technical tests do not)
const pkgFile = join(jobDir, 'packaging.json')
if (existsSync(pkgFile) && !job.technical_test) {
  const pk = JSON.parse(readFileSync(pkgFile, 'utf8')) as { topic: string; titles: never[]; outline?: never; table: never; nicheTags?: string[] }
  const starts = job.sentences.map((_, si) => scenes.find((x) => x.sentence === si)?.start ?? 0); const secs = probe(finalOut)
  const pkg = buildPackage({ topic: pk.topic, format: fmt, titles: pk.titles, outline: pk.outline, sentences: job.sentences as never, table: pk.table, sentenceStarts: starts, durationSeconds: secs, scenes: scenes.map((x, i) => ({ sentence: x.sentence, start: x.start, end: x.end, real: /^(stock|your)/.test(choices[i].visual) })), credits, nicheTags: pk.nicheTags })
  let made = false
  if (pkg.thumbnail && fmt === 'long') {
    const th = pkg.thumbnail; const lines: string[] = []; for (const w of th.text.replace(/[\\{}]/g, '').split(/\s+/)) { const l = lines.at(-1); if (l !== undefined && (l + ' ' + w).length <= 14) lines[lines.length - 1] = l + ' ' + w; else lines.push(w) }
    const longest = Math.max(...lines.map((l) => l.length)); const fs0 = Math.max(56, Math.min(lines.length > 2 ? 104 : 128, Math.floor(1100 / (longest * 0.68)))) // bold capitals are about 0.68 of the size wide
    const ass = `[Script Info]\nScriptType: v4.00+\nPlayResX: 1280\nPlayResY: 720\nWrapStyle: 2\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: T,${capStyle.font},${fs0},${assColor(capStyle.color)},&H000000FF,${assColor(capStyle.outlineColor)},${assColor(capStyle.outlineColor)},${capStyle.bold ? -1 : 0},0,0,0,100,100,0,0,1,9,0,1,60,60,50,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:00.00,0:00:05.00,T,,0,0,0,,${lines.join('\\N')}\n`
    writeFileSync(join(work, 'thumb.ass'), ass)
    try { ff(['-ss', String(th.seconds), '-i', 'video_only.mp4', '-frames:v', '1', '-vf', `scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,${Array.from({ length: 16 }, (_, k) => `drawbox=x=0:y=ih*${(0.4 + k * 0.0375).toFixed(4)}:w=iw:h=ih*${(0.6 - k * 0.0375).toFixed(4)}:color=black@0.045:t=fill`).join(',')},subtitles=thumb.ass:fontsdir=fonts`, '-q:v', '3', join(outDir, 'thumbnail.jpg')], work); made = statSync(join(outDir, 'thumbnail.jpg')).size > 5000 } catch (e) { log('thumbnail failed:', String(e).slice(0, 200)) }
    if (made && statSync(join(outDir, 'thumbnail.jpg')).size > 2_000_000) { pkg.notes.push('The thumbnail is over YouTube\'s 2 MB limit; re-export it smaller.') }
  } else if (fmt === 'short') pkg.notes.push('A Short takes its cover from a frame you pick in YouTube Studio; no 1280x720 thumbnail was made.')
  if (pkg.thumbnail && fmt === 'long' && !made) pkg.notes.push('The thumbnail could not be made (see the run log).')
  writeFileSync(join(outDir, 'package.json'), JSON.stringify({ ...pkg, thumbnailFile: made ? 'thumbnail.jpg' : null, videoSeconds: +secs.toFixed(2) }, null, 2)); log('package written', `${pkg.titles.length} titles, ${pkg.chapters.length} chapters, thumbnail ${made ? 'yes' : 'no'}`)
}
log('done', finalOut, `${manifest.seconds}s`, JSON.stringify(kinds))
function probeHasAudio(f: string) { return spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', f], { encoding: 'utf8' }).stdout.trim().length > 0 }
