// The files that make the phone-run system hang together: the Worker's dispatches must match the workflows' inputs, and the workflows must not be injectable.
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, chmodSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { WORKFLOWS, KINDS } from '../../worker/src/index'
import { ID_RE } from '../src'

const rd = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
const WF = Object.fromEntries(Object.values(WORKFLOWS).map((f) => [f, rd(`../../jobs-repo/.github/workflows/${f}`)]))
const inputsOf = (y: string) => { const blk = /workflow_dispatch:\s*\n\s*inputs:\n([\s\S]*?)\npermissions:/.exec(y)?.[1] ?? ''; return [...blk.matchAll(/^ {6}([a-z_]+):/gm)].map((m) => m[1]) }

describe('jobs repo workflows', () => {
  it('F1 every workflow the Worker dispatches exists in the jobs repo, and each is manually startable', () => {
    expect(readdirSync(new URL('../../jobs-repo/.github/workflows/', import.meta.url)).sort()).toEqual(Object.values(WORKFLOWS).sort())
    for (const [f, y] of Object.entries(WF)) expect(y, f).toMatch(/on:\s*\n\s*workflow_dispatch:/)
  })
  it('F2 the inputs the Worker sends are the inputs each workflow declares', () => {
    expect(inputsOf(WF['job.yml'])).toEqual(['job_id', 'kind', 'payload']); expect(inputsOf(WF['render.yml'])).toEqual(['job_id', 'kind', 'payload'])
    expect(inputsOf(WF['plan.yml'])).toEqual(['job_id', 'kind', 'payload']); expect(inputsOf(WF['shots.yml'])).toEqual(['job_id', 'decisions']); expect(inputsOf(WF['approve.yml'])).toEqual(['job_id', 'what', 'script_hash', 'reviewed']); expect(inputsOf(WF['ping.yml'])).toEqual(['job_id'])
    const w = rd('../../worker/src/index.ts'); expect(w).toMatch(/job_id: id, kind: v\.req\.kind, payload:/); expect(w).toMatch(/job_id: id, what: b\.what, script_hash: b\.scriptHash \?\? '', reviewed:/)
  })
  it('F3 no workflow interpolates an input inside a run script (inputs go through env, then are checked with the job-id pattern)', () => {
    for (const [f, y] of Object.entries(WF)) {
      const lines = y.split('\n'); let inRun = false; let indent = 0
      for (const l of lines) { const m = /^(\s*)(?:- )?run:\s*(\|?)/.exec(l); if (m) { inRun = true; indent = m[1].length; if (!m[2] && /\$\{\{/.test(l) && /inputs\./.test(l)) throw new Error(`${f}: inputs in a run line: ${l}`); continue }
        if (inRun && l.trim() && l.search(/\S/) <= indent) inRun = false
        if (inRun && /\$\{\{\s*inputs\./.test(l)) throw new Error(`${f}: inputs in a run block: ${l.trim()}`) }
    }
    for (const f of ['job.yml', 'approve.yml', 'render.yml']) expect(WF[f], f).toContain('^[a-z0-9][a-z0-9-]{5,39}$'); expect(ID_RE.source).toBe('^[a-z0-9][a-z0-9-]{5,39}$')
  })
  it('F4 keys come only from this repo\'s Actions secrets, and only the expected names are used', () => {
    const names = new Set(Object.values(WF).flatMap((y) => [...y.matchAll(/secrets\.([A-Z_]+)/g)].map((m) => m[1]))); expect([...names].sort()).toEqual(['GEMINI_API_KEY', 'GROQ_API_KEY', 'PIXABAY_API_KEY', 'TAVILY_API_KEY', 'YOUTUBE_API_KEY'])
    for (const y of Object.values(WF)) expect(y).not.toMatch(/(AIza|gsk_|tvly-|ghp_|github_pat_)[A-Za-z0-9_]{8,}/)
  })
  it('F5 render and approve write job files from the files only: render re-checks approval, and the runner has the commands the workflows call', () => {
    const r = rd('../scripts/job-runner.ts'); for (const c of ['run', 'approve', 'render-prep', 'status']) expect(r).toContain(`cmd === '${c}'`)
    expect(WF['render.yml']).toContain('render-prep'); expect(WF['render.yml'].indexOf('render-prep')).toBeLessThan(WF['render.yml'].indexOf('scripts/render.ts'))
    expect(WF['render.yml']).not.toContain('technical_test'); expect(WF['render.yml']).not.toContain('--allow-placeholders')
  })
  it('F6 state commits are serialised per job and never include media', () => {
    for (const f of ['job.yml', 'approve.yml', 'render.yml']) { expect(WF[f]).toContain('concurrency:'); expect(WF[f]).toContain('git pull -q --rebase') }
    expect(rd('../../jobs-repo/.gitignore')).toContain('jobs/*/out/'); expect(WF['render.yml']).not.toMatch(/git add .*out\//)
  })
  it('F7 job kinds line up: the Worker accepts what job.yml runs, and render goes to its own workflow', () => {
    expect(KINDS).toEqual(['topics', 'research', 'script', 'plan', 'render']); expect(WF['job.yml']).toContain('topics|research|script')
  })
})

describe('deploy workflow (public repo)', () => {
  const d = rd('../../.github/workflows/deploy-worker.yml')
  it('D1 it is startable from a phone, names its secrets, and never echoes a value', () => {
    expect(d).toMatch(/on:\s*\n\s*workflow_dispatch:/); for (const s of ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'APP_PASSPHRASE', 'JOBS_GITHUB_TOKEN']) expect(d).toContain(`secrets.${s}`)
    expect(d).not.toMatch(/echo[^\n]*\$(CLOUDFLARE_API_TOKEN|APP_PASSPHRASE|JOBS_GITHUB_TOKEN)/); expect(d).toContain('wrangler@4 secret put GITHUB_TOKEN')
  })
  it('D2 the token for the jobs repo is optional on the first deploy (the Worker exists before the token is created)', () => { expect(d).toContain('if [ -n "$JOBS_GITHUB_TOKEN" ]'); expect(d).toContain("env.JOBS_GITHUB_TOKEN != ''") })
  it('D3 wrangler.toml holds no secret and the KV id is filled at deploy time', () => {
    const t = rd('../../worker/wrangler.toml'); expect(t).toContain('REPLACED_AT_DEPLOY'); expect(t).not.toMatch(/PASSPHRASE\s*=|GITHUB_TOKEN\s*=|github_pat_/); expect(t).toContain('GH_REPO = "Musty325199/reelwright-jobs"')
  })
})

// The deploy steps are run for real in bash with a fake wrangler / curl, to prove a failing deploy cannot end green.
function stepScript(y: string, name: string): string {
  const i = y.indexOf(`- name: ${name}`); expect(i, name).toBeGreaterThan(-1)
  const m = /\n {8}run: \|\n([\s\S]*?)(?=\n {6}- |\n?$)/.exec(y.slice(i)); expect(m, name).toBeTruthy()
  return m![1].split('\n').map((l) => l.replace(/^ {10}/, '')).join('\n')
}
function runStep(name: string, fakes: Record<string, string>, extraEnv: Record<string, string> = {}) {
  const d = mkdtempSync(join(tmpdir(), 'dw-')); const bin = join(d, 'bin'); require('node:fs').mkdirSync(bin)
  for (const [n, body] of Object.entries(fakes)) { writeFileSync(join(bin, n), `#!/usr/bin/env bash\n${body}\n`); chmodSync(join(bin, n), 0o755) }
  const script = join(d, 'step.sh'); writeFileSync(script, stepScript(rd('../../.github/workflows/deploy-worker.yml'), name))
  const summary = join(d, 'summary.md'); writeFileSync(summary, ''); const wd = join(d, 'worker'); require('node:fs').mkdirSync(wd); writeFileSync(join(wd, 'wrangler.toml'), 'name = "reelwright"\n')
  const r = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', script], { cwd: join(d, name.startsWith('Find the workers') ? '.' : 'worker'), encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, RUNNER_TEMP: d, GITHUB_STEP_SUMMARY: summary, GITHUB_ENV: join(d, 'env'), WORKER_URL: 'https://reelwright.example.workers.dev', CLOUDFLARE_API_TOKEN: 'x', CLOUDFLARE_ACCOUNT_ID: 'a', ...extraEnv } })
  return { code: r.status, out: (r.stdout ?? '') + (r.stderr ?? ''), summary: require('node:fs').readFileSync(summary, 'utf8') }
}
const HAS_JQ = spawnSync('jq', ['--version']).status === 0 // GitHub's runners always have jq; a laptop may not
describe('deploy workflow fails when it should', () => {
  const d = rd('../../.github/workflows/deploy-worker.yml')
  it('D4 every step runs under bash -eo pipefail and nothing important is piped into tee', () => {
    expect(d).toMatch(/defaults:\s*\n\s*run:\s*\n\s*shell: bash/); expect(d).not.toMatch(/wrangler@4 deploy[^\n]*\|/)
    expect(d).not.toMatch(/continue-on-error/); expect(d).not.toMatch(/if: always\(\)/)
  })
  it('D5 a failing wrangler deploy exits non-zero and puts the real error line in the summary', () => {
    const r = runStep('Deploy the Worker', { npx: 'echo "Uploading..."; echo "✘ [ERROR] You need to register a workers.dev subdomain before publishing to workers.dev" >&2; exit 1' })
    expect(r.code).not.toBe(0); expect(r.summary).toContain('Deploy FAILED'); expect(r.summary).toContain('register a workers.dev subdomain'); expect(r.summary).toContain('Cloudflare dashboard')
  })
  it('D6 a succeeding wrangler deploy exits zero', () => { expect(runStep('Deploy the Worker', { npx: 'echo "Deployed reelwright https://reelwright.example.workers.dev"' }).code).toBe(0) })
  it.skipIf(!HAS_JQ)('D7 a missing workers.dev subdomain stops before deploying, in plain words', () => {
    const r = runStep('Find the workers.dev subdomain (the address comes from Cloudflare, not from a log)', { curl: 'echo \'{"success":false,"errors":[{"message":"not found"}],"result":null}\'' })
    expect(r.code).not.toBe(0); expect(r.summary).toContain('workers.dev subdomain'); expect(r.summary).toContain('Cloudflare dashboard')
  })
  it.skipIf(!HAS_JQ)('D8 the address check fails on a Cloudflare error page and passes on the Worker JSON', () => {
    const bad = runStep('Prove the Worker answers (must be JSON from the Worker, not a Cloudflare error page)', { curl: 'for a in "$@"; do if [ "$p" = "-o" ]; then echo "<html>error 1042</html>" > "$a"; fi; p=$a; done; echo -n 404', sleep: 'exit 0' })
    expect(bad.code).not.toBe(0); expect(bad.summary).toContain('did not answer')
    const good = runStep('Prove the Worker answers (must be JSON from the Worker, not a Cloudflare error page)', { curl: 'o=""; u=""; for a in "$@"; do if [ "$p" = "-o" ]; then o=$a; fi; p=$a; u=$a; done\ncase "$u" in */health) echo \'{"ok":true,"configured":false,"missing":["github_token"]}\' > "$o"; echo -n 200;; *) echo \'{"error":"not_configured","message":"Missing: github_token"}\' > "$o"; echo -n 503;; esac', sleep: 'exit 0' })
    expect(good.code).toBe(0); expect(good.summary).toContain('github_token')
  }, 40_000)
})
