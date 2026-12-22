/** Same-size caption crops for a before/after comparison.  npx tsx scripts/caption-compare.ts <label> [captionStyle]  -> ../app/shots/capcmp-<label>-<bg>.png
 *  Backgrounds: cream (paper), dark (ink), photo (the test photo), busy (test pattern + noise). Shorts frames are cropped to the caption zone at full video size. */
import { mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { planScenes, toAss, CAPTION_STYLES, FORMATS, SAFE, resolveStyle, ffColor, type RenderFormat } from '../src'
const label = process.argv[2] ?? 'now'; const styleId = process.argv[3] ?? 'plain'; const fmt = (process.env.FMT ?? 'short') as RenderFormat
const out = resolve('../app/shots'); mkdirSync(out, { recursive: true })
const work = resolve('runs', 'capcmp'); mkdirSync(join(work, 'fonts'), { recursive: true })
for (const f of readdirSync(resolve('../render/fonts'))) if (f.endsWith('.ttf')) writeFileSync(join(work, 'fonts', f), readFileSync(resolve('../render/fonts', f)))
const ff = (args: string[]) => { const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { encoding: 'utf8', cwd: work }); if (r.status !== 0) throw new Error(r.stderr.slice(-600)) }
const { look } = resolveStyle(undefined); const { width: W, height: H } = FORMATS[fmt]
const photo = resolve('../jobs/test20/local/photo_old.jpg')
const back: Record<string, string[]> = {
  cream: ['-f', 'lavfi', '-i', `color=c=${ffColor(look.colors.paper)}:s=${W}x${H}:d=1`], dark: ['-f', 'lavfi', '-i', `color=c=${ffColor(look.colors.ink)}:s=${W}x${H}:d=1`],
  photo: ['-loop', '1', '-i', photo, '-t', '1'], busy: ['-f', 'lavfi', '-i', `testsrc2=s=${W}x${H}:d=1,noise=alls=30:allf=t`] }
const TEXTS = process.env.TEXTS ? process.env.TEXTS.split('|') : fmt === 'long' ? ['Revenue fell by half in one quarter.', 'Old wooden boats rest beside the stone pier at dawn.'] : ['Revenue fell by half in one quarter.', 'Old wooden boats rest beside the stone pier.']
const base = CAPTION_STYLES[styleId]; const st = process.env.SIZE ? { ...base, size: { ...base.size, [fmt]: +process.env.SIZE }, outline: process.env.OUTLINE ? { ...base.outline, [fmt]: +process.env.OUTLINE } : base.outline } : base; const s = SAFE[fmt]; const y0 = Math.round(H * (fmt === 'short' ? s.top : 0.62)); const hh = Math.round(H * (fmt === 'short' ? 0.27 : 0.38))
const crops: string[] = []
for (const [bn, bin] of Object.entries(back)) for (let i = 0; i < TEXTS.length; i++) {
  const sc = planScenes([{ text: TEXTS[i] }], { format: fmt, topic: 't', durations: [3] }); const ass = `c-${bn}-${i}.ass`; writeFileSync(join(work, ass), toAss(sc, fmt, st))
  const o = join(work, `crop-${label}-${bn}-${i}.png`)
  ff([...bin, '-vf', `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},format=yuv420p,subtitles=${ass}:fontsdir=fonts,crop=${W}:${hh}:0:${y0}`, '-ss', '0.5', '-frames:v', '1', o]); crops.push(o)
}
ff([...crops.flatMap((c) => ['-i', c]), '-filter_complex', crops.map((_, i) => `[${i}:v]scale=${fmt === 'short' ? 540 : 960}:-1[s${i}]`).join(';') + ';' + crops.map((_, i) => `[s${i}]`).join('') + `xstack=inputs=${crops.length}:layout=${crops.map((_, i) => `${(i % 2) * (fmt === 'short' ? 540 : 960)}_${Math.floor(i / 2) * Math.round((fmt === 'short' ? 540 : 960) * hh / W)}`).join('|')}`, '-frames:v', '1', join(out, `capcmp-${fmt}-${styleId}-${label}.png`)])
console.log('wrote', `capcmp-${fmt}-${styleId}-${label}.png`)
