import { describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { scriptHash } from '../src'

/** The generated test-pattern clip can only ever be used by a technical test. A real job with an empty clip slot must refuse (exit 5) and say why. */
const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0
const CORE = resolve(__dirname, '..')
const SENT = ['This is a test of the render pipeline.', 'Slow waves roll across a quiet harbour at sunrise.', 'Next comes a clip supplied by the channel owner.', 'Old wooden boats rest beside the stone pier.', 'Gulls circle above the water while the morning light grows.', 'That is the end of the test.']
const run = (script: string, args: string[]) => spawnSync('npx', ['tsx', script, ...args], { cwd: CORE, encoding: 'utf8', shell: process.platform === 'win32', timeout: 120_000 })
async function makeJob(o: { technical: boolean; clipFile?: 'real' | 'standin' }) {
  const dir = mkdtempSync(join(tmpdir(), 'rw-guard-')); const sentences = SENT.map((text) => ({ text, kind: 'framing' as const }))
  const h = await scriptHash(sentences.map((s) => ({ text: s.text, kind: s.kind, factIds: [] })) as never)
  const job = { id: 'guard', format: 'short', topic: 'harbour sunrise', title: 'Guard test', technical_test: o.technical || undefined, clip: { sentence: 2, label: 'Your clip' }, voice: { engine: 'silent' }, sentences, ...(o.technical ? {} : { approval: { jobId: 'guard', scriptHash: h } }) }
  writeFileSync(join(dir, 'job.json'), JSON.stringify(job))
  // every shot confirmed; all of them drawn cards except the clip slot, so no network is needed
  const base = JSON.parse(readFileSync(resolve(CORE, '../jobs/test20/shots.json'), 'utf8'))
  base.entries = base.entries.map((e: any) => ({ ...e, locked: true, candidates: [], choice: e.mode === 'clip_slot' ? { type: 'upload' } : { type: 'card' } }))
  writeFileSync(join(dir, 'shots.json'), JSON.stringify(base))
  if (o.clipFile) { mkdirSync(join(dir, 'local')); writeFileSync(join(dir, 'local', 'clip.mp4'), 'not a real video'); if (o.clipFile === 'standin') writeFileSync(join(dir, 'local', 'clip.standin'), 'marker') }
  return { dir, jobPath: join(dir, 'job.json') }
}
describe.skipIf(!hasFfmpeg)('test-pattern guard', () => {
  it('G1 a REAL job (approved, shots confirmed) with an empty clip slot refuses with exit code 5 and says which sentence and what to do', async () => {
    const { dir, jobPath } = await makeJob({ technical: false })
    const r = run('scripts/render.ts', [jobPath, '--tts', 'silent']); rmSync(dir, { recursive: true, force: true })
    expect(r.status).toBe(5); expect(r.stderr).toMatch(/Refused: \d+ shot\(s\) still show a placeholder \(sentence 3\)/); expect(r.stderr).toMatch(/Upload a file for each, or choose "use a drawn card"/)
  }, 150_000)
  it('G2 --allow-placeholders does not get a real job past the refusal', async () => {
    const { dir, jobPath } = await makeJob({ technical: false })
    const r = run('scripts/render.ts', [jobPath, '--tts', 'silent', '--allow-placeholders']); rmSync(dir, { recursive: true, force: true })
    expect(r.status).toBe(5)
  }, 150_000)
  it('G3 a real job that finds the generated stand-in clip refuses with exit code 6', async () => {
    const { dir, jobPath } = await makeJob({ technical: false, clipFile: 'standin' })
    const r = run('scripts/render.ts', [jobPath, '--tts', 'silent']); rmSync(dir, { recursive: true, force: true })
    expect(r.status).toBe(6); expect(r.stderr).toMatch(/generated test pattern \(stand-in\), which only a technical test may use/)
  }, 150_000)
  it('G4 the stand-in generator refuses a real job (exit 6) and writes nothing', async () => {
    const { dir, jobPath } = await makeJob({ technical: false })
    const r = run('scripts/standin-clip.ts', [jobPath]); const made = existsSync(join(dir, 'local', 'clip.mp4')); rmSync(dir, { recursive: true, force: true })
    expect(r.status).toBe(6); expect(made).toBe(false); expect(r.stderr).toMatch(/only for technical test jobs/)
  }, 60_000)
  it('G5 for a technical test the generator makes the clip plus its marker; it never overwrites a real clip; a clip link means no stand-in', async () => {
    const t = await makeJob({ technical: true }); const r = run('scripts/standin-clip.ts', [t.jobPath])
    expect(r.status).toBe(0); expect(existsSync(join(t.dir, 'local', 'clip.mp4'))).toBe(true); expect(existsSync(join(t.dir, 'local', 'clip.standin'))).toBe(true); rmSync(t.dir, { recursive: true, force: true })
    const real = await makeJob({ technical: true, clipFile: 'real' }); run('scripts/standin-clip.ts', [real.jobPath])
    expect(readFileSync(join(real.dir, 'local', 'clip.mp4'), 'utf8')).toBe('not a real video'); expect(existsSync(join(real.dir, 'local', 'clip.standin'))).toBe(false); rmSync(real.dir, { recursive: true, force: true })
  }, 90_000)
  it('G6 the workflow calls the guarded script, not a bare ffmpeg line', () => {
    const y = readFileSync(resolve(CORE, '../.github/workflows/render.yml'), 'utf8'); expect(y).toContain('scripts/standin-clip.ts'); expect(y).not.toMatch(/testsrc2/); expect(y).toMatch(/publish_release:[\s\S]*default: false/)
  })
})
