/** Makes a generated test-pattern clip for a TECHNICAL TEST job whose clip slot has no clip. Refuses any other job (exit 6).
 *  npx tsx scripts/standin-clip.ts ../jobs/test20/job.json
 *  The clip is a lavfi test pattern (nothing third-party). A marker file next to it makes render.ts refuse it in a real job. */
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve, dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
const jobPath = resolve(process.argv[2] ?? ''); if (!existsSync(jobPath)) { console.error('usage: standin-clip.ts <job.json>'); process.exit(2) }
const job = JSON.parse(readFileSync(jobPath, 'utf8')) as { technical_test?: boolean; clip?: { file?: string } }
if (job.technical_test !== true) { console.error('Refused: a generated test-pattern clip is only for technical test jobs. A real job must supply its own clip or choose a drawn card.'); process.exit(6) }
if (process.env.CLIP_URL) { console.log('A clip link was given: no stand-in needed.'); process.exit(0) }
const file = resolve(dirname(jobPath), job.clip?.file ?? 'local/clip.mp4')
if (existsSync(file)) { console.log('A clip is already there: no stand-in needed.'); process.exit(0) }
mkdirSync(dirname(file), { recursive: true })
const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=1080x1920:r=30:d=8', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=8', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', file], { encoding: 'utf8' })
if (r.status !== 0) { console.error('ffmpeg failed:', r.stderr.slice(-300)); process.exit(1) }
writeFileSync(join(dirname(file), 'clip.standin'), 'generated test pattern; valid for technical test jobs only\n')
console.log('Technical test: the clip slot uses a generated test pattern, not a real clip.')
