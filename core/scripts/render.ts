/** Render runner: job.json -> video.mp4 + credits.txt + manifest.json. Used by .github/workflows/render.yml and locally.
 *  npx tsx scripts/render.ts ../jobs/test20/job.json [--tts silent|sapi|kokoro] [--no-net]
 *  Never prints a key. Real videos need an approval in the job file whose hash matches the script; the 20-second test is marked technical_test. */
import { readFileSync, existsSync, mkdirSync, writeFileSync, readdirSync, statSync } from 'node:fs'
import { resolve, dirname, join } from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { createRouter, MemoryStore, planScenes, toAss, creditsText, totalSeconds, FORMATS, scriptHash, type RenderFormat, type RenderSentence, type Scene, type Asset } from '../src'

const argv = process.argv.slice(2); const jobPath = resolve(argv.find((a) => !a.startsWith('--')) ?? '')
const flag = (n: string) => { const i = argv.indexOf(`--${n}`); return i < 0 ? undefined : (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : 'true') }
if (!existsSync(jobPath)) { console.error('usage: render.ts <job.json>'); process.exit(2) }
interface Job { id: string; format: RenderFormat; topic: string; technical_test?: boolean; sentences: (RenderSentence & { kind?: 'claim' | 'framing'; factIds?: string[] })[]
  avoidNames?: string[]; clip?: { file: string; sentence?: number; label?: string }; voice?: { engine?: string; name?: string }; approval?: { jobId: string; scriptHash: string } }
const job: Job = JSON.parse(readFileSync(jobPath, 'utf8')); const jobDir = dirname(jobPath); const outDir = join(jobDir, 'out'); const work = join(outDir, 'work')
mkdirSync(work, { recursive: true })
const log = (...a: unknown[]) => console.log('[render]', ...a)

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
let engine = flag('tts') ?? job.voice?.engine ?? 'auto'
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

// 4. plan
const fmt = job.format; const spec = FORMATS[fmt]; const gap = 0.3
const scenes: Scene[] = planScenes(job.sentences, { format: fmt, topic: job.topic, durations, gap, avoidNames: job.avoidNames, clip: job.clip ? { ...job.clip, file: resolve(jobDir, job.clip.file) } : undefined })
if (job.clip && !existsSync(resolve(jobDir, job.clip.file))) { log('clip not found, using stock for that scene:', job.clip.file); for (const s of scenes) if (s.visual.kind === 'clip') s.visual = { kind: 'video', query: job.topic } }

// 5. assets through the provider router (Pixabay needs its key; Wikimedia Commons needs none; engine graphic is the last fallback)
const router = createRouter({ store: new MemoryStore(), ctx: { fetch, env, now: () => Date.now() } as never })
const dl = async (url: string, to: string) => { const r = await fetch(url, { headers: { 'user-agent': 'Reelwright-render/0.1' } }); if (!r.ok) throw new Error(`download ${r.status}`); writeFileSync(to, Buffer.from(await r.arrayBuffer())) }
const used = new Set<string>()
for (const sc of scenes) {
  const v = sc.visual; if (v.kind !== 'image' && v.kind !== 'video') continue
  let done = false
  for (const kind of v.kind === 'video' ? ['stock_video', 'stock_image'] as const : ['stock_image', 'stock_video'] as const) {
    if (done) break
    try {
      const assets = (await router.run<{ query: string; max: number }, Asset[]>(kind, { query: v.query, max: 6 }, { jobId: job.id })).output.filter((a) => a.kind !== 'engine' && !used.has(a.id))
      for (const a of assets) {
        const ext = a.kind === 'video' ? 'mp4' : /\.png/i.test(a.url) ? 'png' : 'jpg'; const f = join(work, `asset${sc.index}.${ext}`)
        try { await dl(a.url, f) } catch { continue }
        used.add(a.id); sc.visual = { kind: a.kind === 'video' ? 'video' : 'image', query: v.query, file: f, license: { title: `${a.id.split(':')[0][0].toUpperCase()}${a.id.split(':')[0].slice(1)} ${a.kind === 'video' ? 'video' : 'photo'}`, creator: a.creator, license: a.license + (a.attribution ? '' : ''), url: a.pageUrl ?? a.url, source: a.id.split(':')[0] } }; done = true; break
      }
    } catch (e) { log(`scene ${sc.index} ${kind}:`, mask(String((e as Error).message)).slice(0, 140)) }
  }
  if (!done) { sc.visual = { kind: 'graphic', label: v.query }; log(`scene ${sc.index}: no licensed asset found for "${v.query}", using an original graphic`) }
}

// 6. one segment per scene
const W = spec.width, H = spec.height, FPS = spec.fps
const fit = `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=${FPS},format=yuv420p`
const enc = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-an']
scenes.forEach((sc, i) => {
  const out = join(work, `seg${String(i).padStart(3, '0')}.mp4`); const d = sc.duration.toFixed(3); const v = sc.visual
  if (v.kind === 'image' && v.file) {
    const frames = Math.ceil(sc.duration * FPS); const dir = i % 2 === 0 ? 'min(zoom+0.0006,1.18)' : 'if(eq(on,0),1.18,max(zoom-0.0006,1.0))'
    ff(['-loop', '1', '-i', v.file, '-vf', `scale=${W * 2}:${H * 2}:force_original_aspect_ratio=increase,crop=${W * 2}:${H * 2},zoompan=z='${dir}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${W}x${H}:fps=${FPS},format=yuv420p`, '-frames:v', String(frames), ...enc, out])
  } else if ((v.kind === 'video' || v.kind === 'clip') && v.file) {
    ff(['-stream_loop', '-1', '-i', v.file, '-t', d, '-vf', fit, ...enc, out])
  } else { // original graphic: a dark gradient with the search words, never a stock asset
    const label = (v.kind === 'graphic' ? v.label : '').replace(/[^\w ]/g, '')
    ff(['-f', 'lavfi', '-i', `gradients=s=${W}x${H}:d=${d}:c0=0x14213d:c1=0x0b132b:speed=0.02:rate=${FPS}`, '-t', d, '-vf', 'format=yuv420p', ...enc, out])
    void label
  }
})
writeFileSync(join(work, 'list.txt'), scenes.map((_, i) => `file 'seg${String(i).padStart(3, '0')}.mp4'`).join('\n'))
ff(['-f', 'concat', '-safe', '0', '-i', join(work, 'list.txt'), '-c', 'copy', join(work, 'video_only.mp4')])

// 7. voice track on the same timeline as the scenes, captions burned in, final mux
const ins = texts.flatMap((_, i) => ['-i', wav(i)]); const filt = texts.map((_, i) => `[${i}:a]aresample=24000,apad=whole_dur=${(durations[i] + gap).toFixed(3)}[a${i}]`).join(';') + ';' + texts.map((_, i) => `[a${i}]`).join('') + `concat=n=${texts.length}:v=0:a=1[aout]`
ff([...ins, '-filter_complex', filt, '-map', '[aout]', '-ac', '1', join(work, 'voice.wav')])
writeFileSync(join(work, 'captions.ass'), toAss(scenes, fmt))
const finalOut = join(outDir, 'video.mp4')
ff(['-i', 'video_only.mp4', '-i', 'voice.wav', '-vf', 'subtitles=captions.ass', '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-shortest', '../video.mp4'], work)

// 8. credits and manifest
const credits = creditsText(scenes); writeFileSync(join(outDir, 'credits.txt'), credits + (credits ? '\n' : ''))
const kinds: Record<string, number> = {}; for (const s of scenes) kinds[s.visual.kind] = (kinds[s.visual.kind] ?? 0) + 1
const manifest = { id: job.id, format: fmt, technical_test: !!job.technical_test, voice_engine: engine, seconds: +probe(finalOut).toFixed(2), planned_seconds: +totalSeconds(scenes).toFixed(2), width: W, height: H, fps: FPS,
  scenes: scenes.map((s) => ({ i: s.index, start: +s.start.toFixed(2), end: +s.end.toFixed(2), sentence: s.sentence, visual: s.visual.kind, source: 'license' in s.visual && s.visual.license ? s.visual.license : undefined, clip: s.visual.kind === 'clip' ? s.visual.label : undefined })), visual_kinds: kinds }
writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2))
log('done', finalOut, `${manifest.seconds}s`, JSON.stringify(kinds))
