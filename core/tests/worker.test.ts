import { describe, expect, it } from 'vitest'
import worker, { wake, POLICY, newJobId, validateRequest, passphraseMatches, type Env, type KV, type Ctx } from '../../worker/src/index'

const TOKEN = 'github_pat_TESTTOKEN_do_not_leak_0123456789', PASS = 'correct horse battery'
class MemKV implements KV { m = new Map<string, string>(); fail = false
  async get(k: string, t?: string): Promise<any> { const v = this.m.get(k); return v == null ? null : t === 'stream' ? new Response(v).body : v }
  async put(k: string, v: string | ReadableStream | ArrayBuffer) { if (this.fail) throw new Error('kv limit'); this.m.set(k, typeof v === 'string' ? v : await new Response(v).text()) }
  async delete(k: string) { this.m.delete(k) } }
type Call = { url: string; method: string; headers: Record<string, string>; body?: string }
/** a fake GitHub: routes by "METHOD path"; anything not listed is a 404 */
function fakeGithub(routes: Record<string, (c: Call) => Response>) {
  const calls: Call[] = []
  const f: typeof fetch = async (input, init) => {
    const url = String(input); const c: Call = { url, method: (init?.method ?? 'GET').toUpperCase(), headers: Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>)), body: init?.body as string | undefined }; calls.push(c)
    const path = new URL(url).pathname.replace('/repos/Musty325199/reelwright-jobs', ''); const r = routes[`${c.method} ${path}`]
    return r ? r(c) : new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 })
  }
  return { f, calls }
}
const ok = (b: unknown, s = 200, h: Record<string, string> = {}) => (s === 204 ? new Response(null, { status: 204 }) : new Response(JSON.stringify(b), { status: s, headers: h }))
let clock = 1_800_000_000_000
const mk = (routes: Record<string, (c: Call) => Response> = {}, o: Partial<Env> = {}) => {
  const kv = new MemKV(); const gh = fakeGithub(routes); const env: Env = { APP_PASSPHRASE: PASS, GITHUB_TOKEN: TOKEN, GH_REPO: 'Musty325199/reelwright-jobs', ALLOWED_ORIGIN: 'https://musty325199.github.io', LOCK: kv, ...o }
  const ctx: Ctx = { fetch: gh.f, now: () => clock }
  const call = (path: string, init: RequestInit & { pass?: string | null; ip?: string } = {}) => {
    const headers: Record<string, string> = { 'cf-connecting-ip': init.ip ?? '1.1.1.1', ...(init.pass === null ? {} : { 'x-passphrase': init.pass ?? PASS }), ...((init.headers as Record<string, string>) ?? {}) }
    return worker.fetch(new Request(`https://w.example${path}`, { method: init.method, body: init.body, headers }), env, undefined, ctx)
  }
  return { kv, gh, env, call }
}
const readBody = async (r: Response) => (await r.json()) as Record<string, unknown>

describe('Worker: passphrase, rate limit and lockout', () => {
  it('P1 /health answers without a passphrase and reveals no secret', async () => { const { call } = mk(); const r = await call('/health', { pass: null }); expect(r.status).toBe(200); expect(JSON.stringify(await readBody(r))).not.toMatch(/token|passphrase/i) })
  it('P2 no passphrase or a wrong one is refused (401)', async () => { const { call } = mk(); expect((await call('/auth', { pass: null })).status).toBe(401); expect((await call('/auth', { pass: 'nope' })).status).toBe(401); expect((await call('/auth')).status).toBe(200) })
  it('P3 a passphrase in the URL is never accepted', async () => { const { call } = mk(); expect((await call(`/auth?passphrase=${encodeURIComponent(PASS)}`, { pass: null })).status).toBe(401); expect((await call(`/auth?x-passphrase=${PASS}`, { pass: 'wrong' })).status).toBe(401) })
  it('P4 five wrong tries lock that address, and even the right passphrase is refused while locked', async () => {
    const { call } = mk(); for (let i = 0; i < POLICY.limit; i++) expect((await call('/auth', { pass: `bad${i}` })).status).toBe(i < POLICY.limit ? 401 : 429)
    const r = await call('/auth'); expect(r.status).toBe(429); expect(Number(r.headers.get('retry-after'))).toBeGreaterThan(0); expect((await readBody(r)).error).toBe('locked')
    expect((await call('/auth', { ip: '2.2.2.2' })).status).toBe(200) // another address is not locked
  })
  it('P5 the lock ends after its time', async () => { const { call } = mk(); for (let i = 0; i < POLICY.limit; i++) await call('/auth', { pass: 'bad' }); expect((await call('/auth')).status).toBe(429); clock += (POLICY.lock + 5) * 1000; expect((await call('/auth')).status).toBe(200) })
  it('P6 wrong tries spread over a longer time than the window do not lock', async () => { const { call } = mk(); for (let i = 0; i < POLICY.limit + 3; i++) { clock += (POLICY.window + 5) * 1000; expect((await call('/auth', { pass: 'bad' })).status).toBe(401) } expect((await call('/auth')).status).toBe(200) })
  it('P7 many addresses guessing together hit the global lock', async () => { const { call } = mk(); for (let i = 0; i < POLICY.allLimit; i++) await call('/auth', { pass: 'bad', ip: `9.9.${i}.1` }); const r = await call('/auth', { ip: '8.8.8.8' }); expect(r.status).toBe(429) })
  it('P8 if the counter store refuses a write the Worker fails closed', async () => { const { call, kv } = mk(); kv.fail = true; expect((await call('/auth', { pass: 'bad' })).status).toBe(429) })
  it('P9 a missing secret or lock store gives 503, not open access', async () => { expect((await mk({}, { LOCK: undefined }).call('/auth')).status).toBe(503); expect((await mk({}, { APP_PASSPHRASE: undefined }).call('/auth')).status).toBe(503) })
  it('P9b the 503 names exactly which of the three parts is missing, and never a value', async () => {
    const one = async (over: Record<string, unknown>, want: string[]) => { const r = await mk({}, over).call('/auth'); const b = await r.json() as { error: string; missing: string[]; message: string }; expect(r.status).toBe(503); expect(b.error).toBe('not_configured'); expect(b.missing).toEqual(want); for (const w of want) expect(b.message).toContain(w); return b }
    await one({ APP_PASSPHRASE: undefined }, ['passphrase']); await one({ GITHUB_TOKEN: undefined }, ['github_token']); await one({ LOCK: undefined }, ['lock_store'])
    const all = await one({ APP_PASSPHRASE: undefined, GITHUB_TOKEN: undefined, LOCK: undefined }, ['passphrase', 'github_token', 'lock_store']); expect(all.message).not.toMatch(/Deploy it again/)
    const h = await (await mk({}, { GITHUB_TOKEN: undefined }).call('/health')).json() as { configured: boolean; missing: string[] }; expect(h).toMatchObject({ configured: false, missing: ['github_token'] })
  })
  it('P10 the comparison matches only the exact passphrase', async () => { expect(await passphraseMatches(PASS, PASS)).toBe(true); expect(await passphraseMatches(PASS + ' ', PASS)).toBe(false); expect(await passphraseMatches('', PASS)).toBe(false) })
  it('P11 CORS: only the app origin is allowed, preflight works without a passphrase, and the header list includes x-passphrase', async () => {
    const { call } = mk(); const r = await call('/auth', { method: 'OPTIONS', pass: null }); expect(r.status).toBe(204); expect(r.headers.get('access-control-allow-origin')).toBe('https://musty325199.github.io'); expect(r.headers.get('access-control-allow-headers')).toContain('x-passphrase')
    expect((await call('/auth')).headers.get('access-control-allow-origin')).not.toBe('*')
  })
})

describe('Worker: starting, reading and approving jobs', () => {
  const dispatchOk = () => ok(null, 204)
  it('J1 start a job dispatches job.yml with the id, kind and payload, and returns the id', async () => {
    const { call, gh } = mk({ 'POST /actions/workflows/job.yml/dispatches': dispatchOk }); const r = await call('/jobs', { method: 'POST', body: JSON.stringify({ kind: 'topics', input: { channel: 'Went Dark' } }) }); expect(r.status).toBe(202)
    const b = await readBody(r); expect(b.id).toMatch(/^j[a-z0-9]+$/); const c = gh.calls[0]; const sent = JSON.parse(c.body as string); expect(sent.ref).toBe('main'); expect(sent.inputs.job_id).toBe(b.id); expect(sent.inputs.kind).toBe('topics'); expect(JSON.parse(sent.inputs.payload)).toEqual({ channel: 'Went Dark' })
    expect(c.headers.authorization).toBe(`Bearer ${TOKEN}`) })
  it('J2 render goes to render.yml', async () => { const { call, gh } = mk({ 'POST /actions/workflows/render.yml/dispatches': dispatchOk }); const r = await call('/jobs', { method: 'POST', body: JSON.stringify({ kind: 'render', input: { from: 'jabc123456' } }) }); expect(r.status).toBe(202); expect(gh.calls[0].url).toContain('render.yml') })
  it('J3 bad requests are refused before GitHub is called', async () => {
    const { call, gh } = mk(); for (const b of [{ kind: 'nope', input: {} }, { kind: 'script', input: {} }, { kind: 'script', input: { from: '../etc' } }, { kind: 'research', input: { topic: 'x' } }, { kind: 'topics', input: [] }, { kind: 'topics', input: { channel: 'x', pad: 'y'.repeat(25_000) } }, 'text'])
      expect((await call('/jobs', { method: 'POST', body: JSON.stringify(b) })).status, JSON.stringify(b).slice(0, 40)).toBe(400)
    expect((await call('/jobs', { method: 'POST', body: '{bad' })).status).toBe(400); expect(gh.calls.length).toBe(0) })
  it('J4 GitHub refusing the dispatch is reported as 502 with GitHub\'s message and without the token', async () => {
    const { call } = mk({ 'POST /actions/workflows/job.yml/dispatches': () => ok({ message: 'Resource not accessible by personal access token' }, 403) }); const r = await call('/jobs', { method: 'POST', body: JSON.stringify({ kind: 'topics', input: { channel: 'c' } }) }); expect(r.status).toBe(502); const t = JSON.stringify(await readBody(r)); expect(t).toContain('not accessible'); expect(t).not.toContain(TOKEN) })
  it('J5 status: not written yet means queued; written means passthrough', async () => {
    const { call } = mk({ 'GET /contents/jobs/jabc123456/status.json': () => ok({ id: 'jabc123456', state: 'running', step: 'research' }) }); expect((await readBody(await call('/jobs/jabc123456'))).state).toBe('running'); expect((await readBody(await call('/jobs/jzzz999999'))).state).toBe('queued') })
  it('J6 job ids that are not plain ids are refused (no path tricks)', async () => { const { call, gh } = mk(); for (const id of ['..%2F..%2Fsecrets', 'A'.repeat(10), 'a', 'j1%2F..']) expect((await call(`/jobs/${id}`)).status, id).toBe(400); expect(gh.calls.length).toBe(0) })
  it('J7 approving a script needs the hash; facts do not; the dispatch carries both', async () => {
    const { call, gh } = mk({ 'POST /actions/workflows/approve.yml/dispatches': dispatchOk }); const id = 'jabc123456'
    expect((await call(`/jobs/${id}/approve`, { method: 'POST', body: JSON.stringify({ what: 'script' }) })).status).toBe(400)
    expect((await call(`/jobs/${id}/approve`, { method: 'POST', body: JSON.stringify({ what: 'other' }) })).status).toBe(400)
    expect((await call(`/jobs/${id}/approve`, { method: 'POST', body: JSON.stringify({ what: 'facts' }) })).status).toBe(202)
    const h = 'a'.repeat(64); expect((await call(`/jobs/${id}/approve`, { method: 'POST', body: JSON.stringify({ what: 'script', scriptHash: h }) })).status).toBe(202)
    expect(JSON.parse(gh.calls[1].body as string).inputs).toEqual({ job_id: id, what: 'script', script_hash: h, reviewed: '[]' }) })
})

describe('Worker: download hands the phone GitHub\'s own short-lived link', () => {
  const id = 'jabc123456'; const done = { state: 'done', release: { assetId: 77, name: 'video.mp4' } }; const link = 'https://release-assets.githubusercontent.com/x/y?sp=r&sr=b&se=2026-12-22T22%3A46%3A33Z&sig=abc'
  const base = { [`GET /contents/jobs/${id}/status.json`]: () => ok(done) }
  it('D1 a 302 becomes {url, name, expiresInSeconds}; the Worker never fetches the file', async () => {
    clock = Date.parse('2026-12-22T21:46:33Z'); const { call, gh } = mk({ ...base, 'GET /releases/assets/77': (c) => (c.headers.accept === 'application/octet-stream' ? new Response(null, { status: 302, headers: { location: link } }) : ok({})) })
    const b = await readBody(await call(`/jobs/${id}/download`)); expect(b.url).toBe(link); expect(b.name).toBe('video.mp4'); expect(b.expiresInSeconds).toBe(3600); expect(gh.calls.some((c) => c.url === link)).toBe(false) })
  it('D2 not ready is 409, an unknown job 404', async () => {
    expect((await mk({ [`GET /contents/jobs/${id}/status.json`]: () => ok({ state: 'running' }) }).call(`/jobs/${id}/download`)).status).toBe(409); expect((await mk().call(`/jobs/${id}/download`)).status).toBe(404) })
  it('D3 if GitHub streams (200) or redirects to a strange host the Worker says so instead of passing it on', async () => {
    expect((await mk({ ...base, 'GET /releases/assets/77': () => new Response('bytes', { status: 200 }) }).call(`/jobs/${id}/download`)).status).toBe(502)
    expect((await mk({ ...base, 'GET /releases/assets/77': () => new Response(null, { status: 302, headers: { location: 'https://evil.example/x' } }) }).call(`/jobs/${id}/download`)).status).toBe(502) })
})

describe('Worker: self-test', () => {
  const good = (o: Record<string, (c: Call) => Response> = {}) => ({
    'GET ': () => ok({ private: true }, 200, { 'github-authentication-token-expiration': '2027-03-01 00:00:00 UTC' }), 'GET /contents/': () => ok([]),
    'GET /actions/workflows': () => ok({ workflows: ['job', 'approve', 'plan', 'shots', 'render', 'film', 'topics', 'ping'].map((n) => ({ path: `.github/workflows/${n}.yml` })) }), 'GET /actions/runs': () => ok({ workflow_runs: [] }),
    'POST /actions/workflows/ping.yml/dispatches': () => ok(null, 204), 'GET /releases': () => ok([{ assets: [{ id: 5 }] }]),
    'GET /releases/assets/5': () => new Response(null, { status: 302, headers: { location: 'https://release-assets.githubusercontent.com/a?se=2027' } }), ...o })
  it('S1 every call passes: one line per call, ok overall, and the token is nowhere in the answer', async () => {
    clock = Date.parse('2026-12-22T00:00:00Z'); const { call } = mk(good()); const r = await call('/selftest'); const raw = await r.text(); expect(raw).not.toContain(TOKEN); expect(raw).not.toContain(PASS)
    const b = JSON.parse(raw) as { ok: boolean; checks: { name: string; ok: boolean | string }[] }; expect(b.ok).toBe(true); expect(b.checks.length).toBeGreaterThanOrEqual(9); expect(b.checks.every((c) => c.ok === true)).toBe(true) })
  it('S2 a missing permission fails only its own calls and names the permission needed', async () => {
    const { call } = mk(good({ 'POST /actions/workflows/ping.yml/dispatches': () => ok({ message: 'Resource not accessible by personal access token' }, 403), 'GET /contents/': () => ok({ message: 'Resource not accessible by personal access token' }, 403) }))
    const b = (await readBody(await call('/selftest'))) as { ok: boolean; checks: { name: string; ok: boolean | string; needs?: string; status?: number }[] }; expect(b.ok).toBe(false)
    const bad = b.checks.filter((c) => c.ok === false); expect(bad.map((c) => c.name)).toEqual(['Read repository files (GET contents)', 'Start a workflow (POST dispatch ping.yml)']); expect(bad[0].needs).toContain('Contents'); expect(bad[1].needs).toContain('Actions'); expect(bad[1].status).toBe(403) })
  it('S3 a repo that is not private is flagged, a missing workflow file is named, no release means "skipped" (not pass)', async () => {
    const { call } = mk(good({ 'GET ': () => ok({ private: false }), 'GET /actions/workflows': () => ok({ workflows: [{ path: '.github/workflows/job.yml' }] }), 'GET /releases': () => ok([]) }))
    const b = (await readBody(await call('/selftest'))) as { ok: boolean; checks: { name: string; ok: boolean | string; note: string }[] }
    expect(b.checks[0].note).toContain('NOT private'); expect(b.checks.find((c) => c.name === 'Workflow files present')?.note).toContain('approve.yml'); expect(b.checks.find((c) => c.name.startsWith('Download link'))?.ok).toBe('skipped') })
  it('S4 a token that expires within 3 days fails; the lock store is exercised', async () => {
    clock = Date.parse('2027-02-27T00:00:00Z'); const { call } = mk(good()); const b = (await readBody(await call('/selftest'))) as { checks: { name: string; ok: boolean | string }[] }
    expect(b.checks.find((c) => c.name === 'Token expiry date')?.ok).toBe(false); expect(b.checks.find((c) => c.name.startsWith('Lock store'))?.ok).toBe(true) })
  it('S5 the self-test needs the passphrase too', async () => { expect((await mk(good()).call('/selftest', { pass: null })).status).toBe(401) })
  it('S6 a network failure is reported per call, not thrown, and the token is still not shown', async () => {
    const { env, kv } = mk(); const ctx: Ctx = { fetch: async () => { throw new TypeError(`fetch failed with ${TOKEN}`) }, now: () => clock }
    const r = await worker.fetch(new Request('https://w.example/selftest', { headers: { 'x-passphrase': PASS, 'cf-connecting-ip': '5.5.5.5' } }), { ...env, LOCK: kv }, undefined, ctx); const raw = await r.text(); expect(raw).not.toContain(TOKEN); expect(JSON.parse(raw).checks.some((c: { ok: unknown }) => c.ok === false)).toBe(true) })
})

describe('Worker: helpers', () => {
  it('H1 job ids are plain, unique across calls and match the id rule', () => { const a = newJobId(1_800_000_000_000), b = newJobId(1_800_000_000_001); expect(a).not.toBe(b); expect(a).toMatch(/^[a-z0-9]{6,20}$/) })
  it('H2 validateRequest accepts the four kinds with the right input', () => {
    expect(validateRequest({ kind: 'topics', input: { channel: 'c' } }).ok).toBe(true); expect(validateRequest({ kind: 'research', input: { topic: 'MoviePass' } }).ok).toBe(true); expect(validateRequest({ kind: 'script', input: { from: 'jabc123456' } }).ok).toBe(true); expect(validateRequest({ kind: 'render', input: { from: 'jabc123456' } }).ok).toBe(true) })
})

describe('Worker: shot review routes', () => {
  const PLAN = { jobId: 'jplan000001', scriptJob: 'jscript0001', rev: 2, savedAt: 'x', entries: [{ sentence: 0, text: 'Hello.', mode: 'stock', fallback: 'drawn', why: 'w', intent: { secret: 'internal' }, choice: { type: 'candidate', id: 'pixabay:1' }, locked: false, candidates: [{ id: 'pixabay:1', kind: 'image', url: 'https://cdn/full.jpg', thumb: 'https://cdn/t.jpg', title: 'T', creator: 'C', license: 'L', page: 'https://p', thumbFile: 'thumbs/pixabay_1.jpg', tags: ['a'] }], rejected: [] }] }
  it('H1 shots are read from the plan file and trimmed: no internal intent, no hotlink addresses', async () => {
    const { call } = mk({ 'GET /contents/jobs/jplan000001/shots.json': () => ok(PLAN) }); const r = await call('/jobs/jplan000001/shots'); expect(r.status).toBe(200); const t = JSON.stringify(await r.json())
    expect(t).toContain('pixabay:1'); expect(t).toContain('thumbs/pixabay_1.jpg'); expect(t).not.toContain('internal'); expect(t).not.toContain('cdn/full'); expect(t).not.toContain('cdn/t.jpg')
  })
  it('H2 a missing plan is a plain 404', async () => { const { call } = mk(); const r = await call('/jobs/jplan000001/shots'); expect(r.status).toBe(404) })
  it('H3 saving choices dispatches shots.yml with the checked choices and refuses malformed ones', async () => {
    const { call, gh } = mk({ 'POST /actions/workflows/shots.yml/dispatches': () => ok({}, 204) })
    const good = { decisions: [{ sentence: 3, choice: { type: 'candidate', id: 'pixabay:3b' }, locked: true }, { sentence: 4, choice: { type: 'upload', file: 'my photo.jpg' } }, { sentence: 5, choice: { type: 'card' } }], lockAll: true, extra: 'ignored' }
    const r = await call('/jobs/jplan000001/shots', { method: 'POST', body: JSON.stringify(good) }); expect(r.status).toBe(202)
    const sent = JSON.parse(gh.calls.at(-1)!.body!) as { ref: string; inputs: { job_id: string; decisions: string } }; expect(sent.ref).toBe('main'); expect(sent.inputs.job_id).toBe('jplan000001'); const dec = JSON.parse(sent.inputs.decisions); expect(dec.lockAll).toBe(true); expect(dec.decisions).toHaveLength(3); expect(JSON.stringify(dec)).not.toContain('ignored')
    for (const bad of [{ decisions: 'x' }, { decisions: [{ sentence: -1, choice: { type: 'card' } }] }, { decisions: [{ sentence: 1, choice: { type: 'upload', file: '../../.env' } }] }, { decisions: [{ sentence: 1, choice: { type: 'upload', file: 'a.heic' } }] }, { decisions: [{ sentence: 1, choice: { type: 'candidate', id: 'bad id!' } }] }, { decisions: [{ sentence: 1, choice: { type: 'other' } }] }]) expect((await call('/jobs/jplan000001/shots', { method: 'POST', body: JSON.stringify(bad) })).status, JSON.stringify(bad)).toBe(400)
  })
  it('H4 the uploads list shows only files, hides .keep, and flags the unusable ones', async () => {
    const { call } = mk({ 'GET /contents/uploads/jplan000001': () => ok([{ name: '.keep', size: 3, type: 'file' }, { name: 'a.jpg', size: 900, type: 'file' }, { name: 'b.heic', size: 100, type: 'file' }, { name: 'sub', size: 0, type: 'dir' }]) })
    expect(await readBody(await call('/jobs/jplan000001/uploads'))).toEqual({ files: [{ name: 'a.jpg', size: 900, usable: true }, { name: 'b.heic', size: 100, usable: false }] })
    expect(await readBody(await mk().call('/jobs/jplan000001/uploads'))).toMatchObject({ files: [] })
  })
  it('H5 a preview is returned as an image, and only for a plain jpg name', async () => {
    const { call } = mk({ 'GET /contents/jobs/jplan000001/thumbs/pixabay_1.jpg': () => new Response(new Uint8Array([255, 216, 255]), { status: 200 }) })
    const r = await call('/jobs/jplan000001/thumb/pixabay_1.jpg'); expect(r.status).toBe(200); expect(r.headers.get('content-type')).toBe('image/jpeg'); expect((await r.arrayBuffer()).byteLength).toBe(3)
    expect((await call('/jobs/jplan000001/thumb/..%2F..%2Fstatus.json')).status).toBe(404); expect((await call('/jobs/jplan000001/thumb/x.png')).status).toBe(404)
  })
  it('H6 plan starts plan.yml; a render that continues a plan keeps the plan\'s job id; other ids are refused', async () => {
    const { call, gh } = mk({ 'POST /actions/workflows/plan.yml/dispatches': () => ok({}, 204), 'POST /actions/workflows/render.yml/dispatches': () => ok({}, 204) })
    const p = await readBody(await call('/jobs', { method: 'POST', body: JSON.stringify({ kind: 'plan', input: { from: 'jscript0001' } }) })); expect(p.kind).toBe('plan'); expect(gh.calls.at(-1)!.url).toContain('plan.yml')
    const r = await readBody(await call('/jobs', { method: 'POST', body: JSON.stringify({ kind: 'render', input: { from: 'jscript0001', job: 'jplan000001' } }) })); expect(r.id).toBe('jplan000001'); expect(gh.calls.at(-1)!.url).toContain('render.yml')
    expect((await call('/jobs', { method: 'POST', body: JSON.stringify({ kind: 'render', input: { from: 'jscript0001', job: '../x' } }) })).status).toBe(400)
    expect((await call('/jobs', { method: 'POST', body: JSON.stringify({ kind: 'plan', input: {} }) })).status).toBe(400)
  })
})


describe('Worker: publish package routes', () => {
  it('K1 the package is read from the job folder and the thumbnail is returned as an image; a missing one is a plain 404', async () => {
    const { call } = mk({ 'GET /contents/jobs/jrender0001/package.json': () => ok({ titles: [{ text: 'T' }] }), 'GET /contents/jobs/jrender0001/thumbnail.jpg': () => new Response(new Uint8Array([255, 216, 255, 1]), { status: 200 }) })
    expect(await readBody(await call('/jobs/jrender0001/package'))).toEqual({ titles: [{ text: 'T' }] }); const t = await call('/jobs/jrender0001/thumbnail'); expect(t.headers.get('content-type')).toBe('image/jpeg'); expect((await t.arrayBuffer()).byteLength).toBe(4)
    expect((await call('/jobs/jrender0002/package')).status).toBe(404); expect((await call('/jobs/jrender0002/thumbnail')).status).toBe(404)
  })
})

describe('Worker: film studio', () => {
  const D = 'POST /actions/workflows/film.yml/dispatches'; const post = (b: unknown) => ({ method: 'POST', body: JSON.stringify(b) })
  it('F1 starting a film dispatches the story stage and answers with its id', async () => { const { call, gh } = mk({ [D]: () => ok({}, 204) }); const r = await call('/films', post({ idea: 'A man buys a trunk', format: 'short' })); expect(r.status).toBe(202); const b = JSON.parse(gh.calls[0].body!); expect(b.inputs.stage).toBe('story'); expect(b.inputs.job_id).toBe((await readBody(r)).id) })
  it('T1 a niche starts a search; its answer is read back; a short niche starts nothing', async () => { const { call, gh } = mk({ 'POST /actions/workflows/topics.yml/dispatches': () => ok({}, 204), 'GET /contents/topics/jabc1234.json': () => ok({ id: 'jabc1234', state: 'done', ideas: [] }) }); const r = await call('/topics', post({ niche: ' true crime ', format: 'long' })); expect(r.status).toBe(202); expect(JSON.stringify(gh.calls[0].body)).toContain('true crime'); expect((await readBody(await call('/topics/jabc1234'))).state).toBe('done'); expect((await readBody(await call('/topics/jabc9999'))).state).toBe('queued'); expect((await call('/topics', post({ niche: 'x' }))).status).toBe(400); expect((await call('/topics', { ...post({ niche: 'true crime' }), pass: 'no', ip: 'q' })).status).toBe(401) })
  it('F2 an empty idea starts nothing', async () => { const { call, gh } = mk(); expect((await call('/films', post({ idea: ' ' }))).status).toBe(400); expect(gh.calls).toHaveLength(0) })
  it('F3 approving needs the script hash and the scenes version', async () => { const { call, gh } = mk({ [D]: () => ok({}, 204) }); expect((await call('/films/jabc1234/step', post({ step: 'board' }))).status).toBe(400); expect((await call('/films/jabc1234/step', post({ step: 'render' }))).status).toBe(400); expect((await call('/films/jabc1234/step', post({ step: 'render', boardRev: 2 }))).status).toBe(202); expect(gh.calls).toHaveLength(1) })
  it('F4 the list is empty before the first film; pictures have fixed names; the work folder is never linked', async () => { const { call } = mk({ 'GET /contents/films/jabc1234/film.json': () => ok({ id: 'jabc1234', files: { project: { assetId: 5, name: 'p' }, video: { assetId: 6, name: 'video.mp4' } } }), 'GET /releases/assets/6': () => new Response(null, { status: 302, headers: { location: 'https://release-assets.githubusercontent.com/x?se=1' } }) }); expect(await readBody(await call('/films'))).toEqual({ films: [] }); expect((await call('/films/jabc1234/img/x.png')).status).toBe(400); expect((await call('/films/jabc1234/link/project')).status).toBe(409); expect((await call('/films/jabc1234/link/video')).status).toBe(200) })
  it('F6 the voice and video play through the Worker with a real type and seeking; the link needs no passphrase but cannot be guessed', async () => {
    const seen: string[] = [], { call, gh, kv } = mk({ 'GET /contents/films/jabc1234/film.json': () => ok({ id: 'jabc1234', files: { voice: { assetId: 9, name: 'voice.m4a' }, thumb1: { assetId: 9, name: 't.jpg' } } }), 'GET /releases/assets/9': () => new Response(null, { status: 302, headers: { location: 'https://release-assets.githubusercontent.com/x?se=2099-01-01T00%3A00%3A00Z' } }) }); void gh
    const r = await readBody(await call('/films/jabc1234/link/voice')); expect(String(r.play)).toMatch(/\/p\/[0-9a-f]{32}$/); expect((await readBody(await call('/films/jabc1234/link/thumb1'))).play).toBeUndefined()
    const e: Env = { APP_PASSPHRASE: PASS, GITHUB_TOKEN: TOKEN, GH_REPO: 'a/b', ALLOWED_ORIGIN: 'https://x', LOCK: kv }, f = (async (u: string, o: RequestInit) => { seen.push(u, JSON.stringify(o.headers)); return new Response('ab', { status: 206, headers: { 'content-range': 'bytes 0-1/99', 'content-type': 'application/octet-stream', 'content-disposition': 'attachment' } }) }) as never
    const p = await worker.fetch(new Request(String(r.play), { headers: { range: 'bytes=0-1' } }), e, undefined, { fetch: f, now: () => clock }); expect(p.status).toBe(206); expect(p.headers.get('content-type')).toBe('audio/mp4'); expect(p.headers.get('content-range')).toBe('bytes 0-1/99'); expect(p.headers.get('content-disposition')).toBe('inline'); expect(seen[1]).toBe('{"range":"bytes=0-1"}')
    expect((await call('/p/' + '0'.repeat(32), { pass: null })).status).toBe(404)
  })
  it('F7 parked films are started again once, when their time has come', async () => {
    const sent: string[] = [], at = (ms: number) => new Date(clock + ms).toISOString(), films = [{ id: 'jparked01', state: 'waiting', waitingFor: 'writer', retryAt: at(-1000) }, { id: 'jparked02', state: 'waiting', waitingFor: 'writer', retryAt: at(9e6) }, { id: 'jparked03', state: 'waiting', waitingFor: 'script', retryAt: at(-1000) }]
    const { env } = mk(), ctx = { now: () => clock, fetch: (async (u: string, o: RequestInit) => { if (String(u).endsWith('/dispatches')) { sent.push(String(o.body)); return new Response(null, { status: 204 }) } return new Response(JSON.stringify({ films })) }) as never }
    expect(await wake(env, ctx)).toEqual(['jparked01']); expect(await wake(env, ctx)).toEqual([]); expect(sent).toHaveLength(1); expect(JSON.parse(sent[0]).inputs).toMatchObject({ job_id: 'jparked01', stage: 'resume' })
  })
  const act = (step: string, more: object = {}) => ({ method: 'POST', body: JSON.stringify({ step, ...more }) })
  const rec = (o: object) => () => ok({ id: 'jabc1234', stage: 'story', ...o }), RUNS = 'GET /actions/workflows/film.yml/runs', GO = 'POST /actions/workflows/film.yml/dispatches'
  it('F8 stop cancels only this film, shows at once, and is never woken again', async () => {
    const hit: number[] = [], film = { state: 'running' } as Record<string, unknown>, c = (n: number) => () => { hit.push(n); return ok({}, 202) }
    const { call, gh } = mk({ [RUNS]: () => ok({ workflow_runs: [{ id: 1, status: 'in_progress', display_title: 'film jabc1234 story' }, { id: 2, status: 'in_progress', display_title: 'film jother999 render' }, { id: 3, status: 'completed', display_title: 'film jabc1234 board' }] }), 'POST /actions/runs/1/cancel': c(1), 'POST /actions/runs/2/cancel': c(2), 'POST /actions/runs/3/cancel': c(3), [GO]: () => ok({}, 204), 'GET /contents/films/jabc1234/film.json': () => rec(film)(), 'GET /contents/films/index.json': () => ok({ films: [{ id: 'jabc1234', ...film }] }) }); void gh
    expect((await call('/films/jabc1234/step', act('stop'))).status).toBe(202); expect(hit).toEqual([1])
    expect(await readBody(await call('/films/jabc1234'))).toMatchObject({ state: 'running', step: 'Stopping', stopping: true }); expect(((await readBody(await call('/films'))).films as unknown[])[0]).toMatchObject({ step: 'Stopping' })
    expect((await call('/films/jabc1234/step', act('continue'))).status).toBe(409); film.state = 'paused'; expect((await readBody(await call('/films/jabc1234'))).state).toBe('paused'); expect((await call('/films/jabc1234/step', act('continue'))).status).toBe(202)
  })
  it('his own script and a video made on his device travel on the resume run', async () => { const sent: { inputs: { stage: string; payload: string } }[] = []; const { call } = mk({ [GO]: (c) => { sent.push(typeof c.body === 'string' ? JSON.parse(c.body) : c.body as never); return ok({}, 204) } }), words = 'one two three four five six seven eight nine ten '.repeat(3); expect((await call('/films/jabc1234/step', act('script', { text: 'short' }))).status).toBe(400); expect((await call('/films/jabc1234/step', act('script', { text: words }))).status).toBe(202); expect((await call('/films/jabc1234/step', act('made', { boardRev: 3, minutes: 2 }))).status).toBe(202); expect(sent.map((s) => [s.inputs.stage, JSON.parse(s.inputs.payload)])).toEqual([['resume', { script: words.trim() }], ['resume', { made: { boardRev: 3, minutes: 2 } }]]) })
  it('F9 continue goes back to the step it was in', async () => { for (const [stage, want] of [['story', 'resume'], ['board', 'board'], ['render', 'render']]) { let sent = ''; const { call } = mk({ 'GET /contents/films/jabc1234/film.json': rec({ state: 'paused', stage, boardRev: 4 }), [GO]: (c) => { sent = JSON.stringify(c.body); return ok({}, 204) } }); expect((await call('/films/jabc1234/step', act('continue'))).status).toBe(202); expect(sent).toContain(want); if (stage === 'render') expect(sent).toContain('boardRev'); if (stage === 'board') expect(sent).toContain('continue') } })
  it('F10 delete hides it at once; a refused cancel is said plainly', async () => {
    const { call } = mk({ [RUNS]: () => ok({ workflow_runs: [] }), [GO]: () => ok({}, 204), 'GET /contents/films/jabc1234/film.json': rec({ state: 'done' }), 'GET /contents/films/index.json': () => ok({ films: [{ id: 'jabc1234', state: 'done' }, { id: 'jkeep1234', state: 'done' }] }) })
    expect((await call('/films/jabc1234/step', act('delete'))).status).toBe(202); expect((await call('/films/jabc1234')).status).toBe(410); expect(((await readBody(await call('/films'))).films as { id: string }[]).map((f) => f.id)).toEqual(['jkeep1234']); expect((await call('/films/jabc1234/step', act('resume'))).status).toBe(410)
    const bad = mk({ [RUNS]: () => ok({ message: 'Resource not accessible' }, 403) }); const r = await bad.call('/films/jabc1234/step', act('stop')); expect(r.status).toBe(502); expect(String((await readBody(r)).message)).toMatch(/did not stop it/)
  })
  it('F5 every film route needs the passphrase', async () => { const { call } = mk(); for (const p of ['/films', '/films/jabc1234', '/films/jabc1234/link/video']) expect((await call(p, { pass: 'no', ip: p })).status).toBe(401) })
})

describe('Worker: his own files', () => {
  const file = 'x'.repeat(5000), send = (kind: string, name = 'My song.mp3') => ({ path: `/upload?kind=${kind}&name=${encodeURIComponent(name)}`, init: { method: 'POST', body: file, headers: { 'content-length': '5000', 'content-type': 'audio/mpeg' } } })
  it('needs the passphrase to store, and gives back an address only its holder knows', async () => {
    const { call, kv } = mk(), u = send('voice'); expect((await call(u.path, { ...u.init, pass: null })).status).toBe(401); const r = await readBody(await call(u.path, u.init)); expect(String(r.url)).toMatch(/^https:\/\/w\.example\/f\/[0-9a-f]{32}$/)
    const g = await call(new URL(String(r.url)).pathname, { pass: null }); expect(g.status).toBe(200); expect(await g.text()).toBe(file); expect((await call('/f/' + '0'.repeat(32), { pass: null })).status).toBe(404); expect(kv.m.has('music:index')).toBe(false)
  })
  it('keeps a music list and removes from it; refuses empty and huge files', async () => {
    const { call } = mk(), u = send('music'); const a = await readBody(await call(u.path, u.init)); const L = (await readBody(await call('/music'))).tracks as { key: string; name: string }[]; expect(L).toHaveLength(1); expect(L[0].name).toBe('My song.mp3')
    expect((await call('/music/remove', { method: 'POST', body: JSON.stringify({ key: a.key }) })).status).toBe(200); expect((await readBody(await call('/music'))).tracks).toEqual([]); expect((await call(new URL(String(a.url)).pathname)).status).toBe(404)
    expect((await call(u.path, { ...u.init, headers: { 'content-length': String(26 * 1024 * 1024) } })).status).toBe(413); expect((await call(u.path, { ...u.init, body: 'x', headers: { 'content-length': '1' } })).status).toBe(400)
  })
})
