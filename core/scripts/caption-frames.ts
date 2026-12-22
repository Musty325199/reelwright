/** Caption readability frames: every caption style over a light, a dark and a busy background, for Shorts and long form, at the real video size.
 *  npx tsx scripts/caption-frames.ts [outDir]   (needs ffmpeg; no network, no provider calls). Frames show the safe-area guides when GUIDES=1. */
import { mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { planScenes, toAss, CAPTION_STYLES, FORMATS, SAFE, resolveStyle, ffColor, type RenderFormat } from '../src'

const out = resolve(process.argv[2] ?? '../app/shots'); mkdirSync(out, { recursive: true })
const work = resolve(process.cwd(), 'runs', 'captionframes'); mkdirSync(join(work, 'fonts'), { recursive: true })
for (const f of readdirSync(resolve(process.cwd(), '../render/fonts'))) if (f.endsWith('.ttf')) writeFileSync(join(work, 'fonts', f), readFileSync(resolve(process.cwd(), '../render/fonts', f)))
const ff = (args: string[]) => { const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { encoding: 'utf8', cwd: work }); if (r.status !== 0) throw new Error(r.stderr.slice(-600)) }
const { look } = resolveStyle(undefined)
const photo = resolve(process.cwd(), '../jobs/test20/local', readdirSync(resolve(process.cwd(), '../jobs/test20/local')).find((f) => /^photo.*\.jpg$/.test(f)) ?? 'photo.jpg')
const TEXT = 'Revenue fell by half in one quarter.'
const backs = (fmt: RenderFormat) => { const { width: W, height: H } = FORMATS[fmt]; return {
  light: ['-f', 'lavfi', '-i', `color=c=${ffColor(look.colors.paper)}:s=${W}x${H}:d=1`],
  dark: ['-f', 'lavfi', '-i', `color=c=${ffColor(look.colors.ink)}:s=${W}x${H}:d=1`],
  photo: existsSync(photo) ? ['-loop', '1', '-i', photo, '-t', '1'] : ['-f', 'lavfi', '-i', `testsrc2=s=${W}x${H}:d=1`],
  busy: ['-f', 'lavfi', '-i', `testsrc2=s=${W}x${H}:d=1,noise=alls=30:allf=t`],
} }
const frames: string[] = []
for (const fmt of ['short', 'long'] as const) for (const [bn, bin] of Object.entries(backs(fmt))) for (const st of Object.values(CAPTION_STYLES)) {
  const { width: W, height: H } = FORMATS[fmt]; const sc = planScenes([{ text: TEXT }], { format: fmt, topic: 't', durations: [3] })
  const ass = `cap-${fmt}-${bn}-${st.id}.ass`; writeFileSync(join(work, ass), toAss(sc, fmt, st))
  const s = SAFE[fmt]; const guides = process.env.GUIDES ? `,drawbox=x=0:y=${Math.round(H * s.top)}:w=${W}:h=3:color=red@0.8:t=fill,drawbox=x=0:y=${Math.round(H * s.bottom)}:w=${W}:h=3:color=red@0.8:t=fill,drawbox=x=${Math.round(W * (1 - s.rightRail))}:y=0:w=3:h=${H}:color=red@0.8:t=fill` : ''
  const o = join(work, `f-${fmt}-${bn}-${st.id}.png`)
  ff([...bin, '-vf', `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},format=yuv420p,subtitles=${ass}:fontsdir=fonts${guides}`, '-frames:v', '1', o]); frames.push(o)
}
// one sheet per format: rows = background, columns = caption style
for (const fmt of ['short', 'long'] as const) {
  const names = [...frames.filter((f) => f.includes(`f-${fmt}-`))]; const cols = Object.keys(CAPTION_STYLES).length; const scale = fmt === 'short' ? 'scale=-1:560' : 'scale=640:-1'
  const rows: string[] = []; for (let r = 0; r < 4; r++) { const row = join(work, `row-${fmt}-${r}.png`); ff([...names.slice(r * cols, r * cols + cols).flatMap((n) => ['-i', n]), '-filter_complex', `${names.slice(r * cols, r * cols + cols).map((_, i) => `[${i}:v]${scale}[v${i}]`).join(';')};${names.slice(r * cols, r * cols + cols).map((_, i) => `[v${i}]`).join('')}hstack=${cols}`, '-frames:v', '1', row]); rows.push(row) }
  ff([...rows.flatMap((n) => ['-i', n]), '-filter_complex', '[0:v][1:v][2:v][3:v]vstack=4', '-frames:v', '1', join(out, `captions-${fmt}${process.env.GUIDES ? '-guides' : ''}.png`)])
}
console.log('frames in', out)
