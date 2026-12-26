/**
 * Reelwright phone-run Worker. A thin, stateless gate between the app (on your phone) and the private repo that holds the job files.
 *  - The passphrase arrives in the X-Passphrase header (never in a URL). Wrong attempts are rate-limited and then locked out (state in KV).
 *  - It holds ONE secret for GitHub: a fine-grained token scoped to the private jobs repo (Actions: read and write, Contents: read-only, Metadata: read-only).
 *  - It never streams the video: for a download it asks GitHub for the short-lived redirect link and hands that link to the phone.
 *  - It never writes to the repo itself. Jobs are started and approved by dispatching workflows; the workflows write the job files.
 * No dependencies; Web-standard APIs only, so the tests run it in Node with a fake fetch and a fake KV.
 */
export interface KV { get(k: string): Promise<string | null>; get(k: string, type: 'stream'): Promise<ReadableStream | null>; put(k: string, v: string | ReadableStream | ArrayBuffer, o?: { expirationTtl?: number }): Promise<void>; delete(k: string): Promise<void> }
export interface Env { APP_PASSPHRASE?: string; GITHUB_TOKEN?: string; GH_REPO: string; ALLOWED_ORIGIN: string; LOCK?: KV }
export type Ctx = { fetch: typeof fetch; now: () => number }

export const KINDS = ['topics', 'research', 'script', 'plan', 'render'] as const
export type Kind = (typeof KINDS)[number]
/** The workflow files the Worker dispatches, in the private repo. */
export const WORKFLOWS = { job: 'job.yml', approve: 'approve.yml', plan: 'plan.yml', shots: 'shots.yml', render: 'render.yml', film: 'film.yml', topics: 'topics.yml', ping: 'ping.yml' } as const
export const ID_RE = /^[a-z0-9][a-z0-9-]{5,39}$/
const MAX_PAYLOAD = 20_000
/** wrong-attempt policy: LIMIT wrong tries per WINDOW seconds from one address lock that address for LOCK seconds; ALL_LIMIT wrong tries from anywhere in ALL_WINDOW lock everyone for ALL_LOCK */
export const POLICY = { limit: 5, window: 600, lock: 1800, allLimit: 30, allWindow: 3600, allLock: 3600 }

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra } })
const cors = (env: Env): Record<string, string> => ({ 'access-control-allow-origin': env.ALLOWED_ORIGIN, 'access-control-allow-headers': 'x-passphrase, content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-max-age': '600', vary: 'origin' })

async function digest(s: string) { return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))) }
/** constant-time comparison of two SHA-256 digests */
export async function passphraseMatches(given: string, expected: string): Promise<boolean> {
  const a = await digest(given), b = await digest(expected); let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0
}

interface Counter { n: number; first: number; lockedUntil?: number }
async function readCounter(kv: KV, key: string): Promise<Counter | null> { const v = await kv.get(key); if (!v) return null; try { return JSON.parse(v) as Counter } catch { return null } }
/** Returns seconds left if this address (or everyone) is locked, else 0. */
async function lockedFor(kv: KV, ip: string, now: number): Promise<number> {
  for (const key of [`fail:ip:${ip}`, 'fail:all']) { const c = await readCounter(kv, key); if (c?.lockedUntil && c.lockedUntil > now) return Math.ceil((c.lockedUntil - now) / 1000) }
  return 0
}
async function recordFailure(kv: KV, ip: string, now: number): Promise<void> {
  const bump = async (key: string, limit: number, window: number, lock: number) => {
    let c = await readCounter(kv, key); if (!c || now - c.first > window * 1000) c = { n: 0, first: now }
    c.n += 1; if (c.n >= limit) c.lockedUntil = now + lock * 1000
    await kv.put(key, JSON.stringify(c), { expirationTtl: Math.max(60, Math.max(window, lock) + 60) })
  }
  await bump(`fail:ip:${ip}`, POLICY.limit, POLICY.window, POLICY.lock); await bump('fail:all', POLICY.allLimit, POLICY.allWindow, POLICY.allLock)
}

/** Which of the three things the Worker needs are absent. Names only; never a value. */
export const PARTS = [
  { key: 'passphrase', test: (e: Env) => !!e.APP_PASSPHRASE, fix: 'the app passphrase is not set: add the repository secret APP_PASSPHRASE in the public repo and run deploy-worker again' },
  { key: 'github_token', test: (e: Env) => !!e.GITHUB_TOKEN, fix: 'the GitHub token is not set: create the scoped token, add it as the repository secret JOBS_GITHUB_TOKEN in the public repo and run deploy-worker again' },
  { key: 'lock_store', test: (e: Env) => !!e.LOCK, fix: 'the lock store (KV) is not attached: run deploy-worker again, which finds or creates the namespace reelwright-lock' },
] as const
export function missingParts(env: Env) { return PARTS.filter(p => !p.test(env)) }
export function configMessage(gone: readonly { key: string; fix: string }[]) { return `The Worker is not ready. Missing: ${gone.map(m => m.key).join(', ')}. ${gone.map(m => m.fix.charAt(0).toUpperCase() + m.fix.slice(1)).join('. ')}.` }

/** Files he sends from his phone: a voice recording (kept 14 days, long enough to finish the film) or his own music (kept until he removes it). They live in the same store as the lock. */
export const FILES = { max: 25 * 1024 * 1024, tracks: 20, sounds: 40, voiceDays: 14, clipDays: 14 }
export interface MyTrack { key: string; name: string; at: string }
const tracks = async (kv: KV, shelf: 'music' | 'sound' = 'music'): Promise<MyTrack[]> => { try { return JSON.parse((await kv.get(`${shelf}:index`)) ?? '[]') as MyTrack[] } catch { return [] } }
const newKey = () => [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('')

export type Gate = { ok: true } | { ok: false; res: Response }
async function gate(req: Request, env: Env, ctx: Ctx): Promise<Gate> {
  const h = cors(env)
  const gone = missingParts(env)
  if (gone.length) return { ok: false, res: json({ error: 'not_configured', missing: gone.map(m => m.key), message: configMessage(gone) }, 503, h) }
  const LOCK = env.LOCK as KV, PASS = env.APP_PASSPHRASE as string // both proven present by missingParts above
  const ip = req.headers.get('cf-connecting-ip') ?? 'unknown'; const now = ctx.now()
  const left = await lockedFor(LOCK, ip, now)
  if (left > 0) return { ok: false, res: json({ error: 'locked', message: `Too many wrong passphrases. Try again in ${Math.ceil(left / 60)} minute(s).`, retryAfterSeconds: left }, 429, { ...h, 'retry-after': String(left) }) }
  const given = req.headers.get('x-passphrase') ?? ''
  if (given && await passphraseMatches(given, PASS)) return { ok: true }
  try { await recordFailure(LOCK, ip, now) } catch { /* the store refused (daily write limit): fail closed below */ return { ok: false, res: json({ error: 'locked', message: 'The attempt counter is unavailable, so access is closed for now. Try again later.' }, 429, { ...h, 'retry-after': '3600' }) } }
  return { ok: false, res: json({ error: 'bad_passphrase', message: 'Wrong passphrase.' }, 401, h) }
}

const GH = 'https://api.github.com'
function gh(env: Env, ctx: Ctx, path: string, init: RequestInit & { raw?: boolean; manual?: boolean } = {}) {
  const headers: Record<string, string> = { authorization: `Bearer ${env.GITHUB_TOKEN}`, 'x-github-api-version': '2022-11-28', 'user-agent': 'reelwright-worker', accept: init.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', ...(init.headers as Record<string, string> | undefined) }
  return ctx.fetch(`${GH}/repos/${env.GH_REPO}${path}`, { method: init.method, body: init.body, headers, redirect: init.manual ? 'manual' : 'follow' })
}
const dispatch = (env: Env, ctx: Ctx, workflow: string, inputs: Record<string, string>) => gh(env, ctx, `/actions/workflows/${workflow}/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'main', inputs }), headers: { 'content-type': 'application/json' } })

export function newJobId(now: number, rnd: (n: number) => number[] = (n) => [...crypto.getRandomValues(new Uint8Array(n))]): string {
  return `j${now.toString(36)}${rnd(3).map((b) => b.toString(36).padStart(2, '0')).join('')}`.slice(0, 20)
}
const UPLOAD_OK = /^[A-Za-z0-9][A-Za-z0-9._ -]{0,80}\.(jpe?g|png|webp)$/i
export type ShotDecisionIn = { sentence: number; choice: { type: 'candidate'; id: string } | { type: 'card' } | { type: 'upload'; file?: string }; locked?: boolean }
/** Checks the shape of the phone's shot choices before they are dispatched. The workflow checks them again against the plan and the files. */
export function validateShotChoices(b: unknown): { ok: true; value: { decisions: ShotDecisionIn[]; lockAll?: boolean } } | { ok: false; error: string } {
  if (!b || typeof b !== 'object') return { ok: false, error: 'Send {decisions, lockAll}.' }
  const { decisions, lockAll } = b as { decisions?: unknown; lockAll?: unknown }; if (!Array.isArray(decisions) || decisions.length > 400) return { ok: false, error: 'decisions must be a list of at most 400 choices.' }
  const out: ShotDecisionIn[] = []
  for (const d of decisions as Record<string, unknown>[]) {
    const c = d?.choice as Record<string, unknown> | undefined
    if (!Number.isInteger(d?.sentence) || (d.sentence as number) < 0 || (d.sentence as number) > 2000 || !c || typeof c !== 'object') return { ok: false, error: 'Each choice needs a sentence number and a choice.' }
    if (d.locked !== undefined && typeof d.locked !== 'boolean') return { ok: false, error: 'locked must be true or false.' }
    if (c.type === 'candidate') { if (typeof c.id !== 'string' || !/^[\w:.-]{1,80}$/.test(c.id)) return { ok: false, error: 'Bad picture id.' }; out.push({ sentence: d.sentence as number, choice: { type: 'candidate', id: c.id }, locked: d.locked as boolean | undefined }) }
    else if (c.type === 'card') out.push({ sentence: d.sentence as number, choice: { type: 'card' }, locked: d.locked as boolean | undefined })
    else if (c.type === 'upload') { if (c.file !== undefined && !(typeof c.file === 'string' && UPLOAD_OK.test(c.file))) return { ok: false, error: 'An upload must be a JPG, PNG or WebP file name without folders.' }; out.push({ sentence: d.sentence as number, choice: { type: 'upload', ...(c.file ? { file: c.file as string } : {}) }, locked: d.locked as boolean | undefined }) }
    else return { ok: false, error: 'Unknown choice type.' }
  }
  return { ok: true, value: { decisions: out, ...(lockAll === true ? { lockAll: true } : {}) } }
}
/** What the phone needs from shots.json: no internal intent data. */
export function trimShots(p: { jobId?: string; scriptJob?: string; rev?: number; savedAt?: string; entries?: Record<string, unknown>[] }) {
  return { jobId: p.jobId, scriptJob: p.scriptJob, rev: p.rev ?? 0, savedAt: p.savedAt, entries: (p.entries ?? []).map((e) => ({
    sentence: e.sentence, text: e.text, mode: e.mode, fallback: e.fallback, why: e.why, choice: e.choice, locked: !!e.locked, uploadFile: e.uploadFile, slot: !!e.slot,
    candidates: ((e.candidates as Record<string, unknown>[] | undefined) ?? []).map((c) => ({ id: c.id, kind: c.kind, title: c.title, creator: c.creator, license: c.license, page: c.page, thumbFile: c.thumbFile })) })) }
}
export interface JobRequest { kind: Kind; input: Record<string, unknown> }
export function validateRequest(b: unknown): { ok: true; req: JobRequest } | { ok: false; error: string } {
  if (!b || typeof b !== 'object') return { ok: false, error: 'Send a JSON object with a kind and an input.' }
  const { kind, input } = b as { kind?: unknown; input?: unknown }
  if (typeof kind !== 'string' || !(KINDS as readonly string[]).includes(kind)) return { ok: false, error: `kind must be one of: ${KINDS.join(', ')}.` }
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, error: 'input must be a JSON object.' }
  const inp = input as Record<string, unknown>
  if (JSON.stringify(inp).length > MAX_PAYLOAD) return { ok: false, error: 'input is too large.' }
  if ((kind === 'script' || kind === 'plan' || kind === 'render') && !(typeof inp.from === 'string' && ID_RE.test(inp.from))) return { ok: false, error: `${kind} needs input.from: the id of the earlier job it continues.` }
  if (kind === 'render' && inp.job !== undefined && !(typeof inp.job === 'string' && ID_RE.test(inp.job))) return { ok: false, error: 'input.job must be the id of the shot plan this video uses.' }
  if (kind === 'research' && !(typeof inp.topic === 'string' && inp.topic.trim().length >= 3)) return { ok: false, error: 'research needs input.topic.' }
  if (kind === 'topics' && !(typeof inp.channel === 'string' && inp.channel.trim())) return { ok: false, error: 'topics needs input.channel.' }
  return { ok: true, req: { kind: kind as Kind, input: inp } }
}

/** The film studio: one id from idea to finished video. Each step is a workflow stage; the workflow checks every gate again. */
export const FILM_STEPS = ['rewrite', 'resume', 'board', 'fix', 'render', 'made', 'script', 'rank'] as const
const rankShape = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && Array.isArray((v as { clips?: unknown }).clips) && JSON.stringify(v).length < 20_000
/** only the shape is checked here; the studio checks every value again */
const upload = (v: unknown) => !!v && typeof v === 'object' && typeof (v as { url?: unknown }).url === 'string' && JSON.stringify(v).length < 400
const look = (v: unknown) => (v && typeof v === 'object' && JSON.stringify(v).length < 1200 ? { look: v } : {})
export function validateFilmStep(b: unknown): { ok: true; step: (typeof FILM_STEPS)[number]; payload: Record<string, unknown> } | { ok: false; error: string } {
  const o = (b ?? {}) as Record<string, unknown>; const step = o.step as (typeof FILM_STEPS)[number]; if (!FILM_STEPS.includes(step)) return { ok: false, error: `step must be one of: ${FILM_STEPS.join(', ')}.` }
  if (step === 'resume') return { ok: true, step, payload: {} }
  if (step === 'rank') return rankShape(o.rank) ? { ok: true, step, payload: { rank: o.rank } } : { ok: false, error: 'The clips are missing.' }
  if (step === 'script') { const t = typeof o.text === 'string' ? o.text.trim() : ''; return t.length > 40_000 ? { ok: false, error: 'The script is too long.' } : t.split(/\s+/).filter(Boolean).length < 20 ? { ok: false, error: 'Paste the whole script. It needs at least 20 words.' } : { ok: true, step, payload: { script: t } } }
  if (step === 'made') { const m = Number(o.minutes); return Number.isInteger(o.boardRev) ? { ok: true, step, payload: { made: { boardRev: o.boardRev, minutes: Number.isFinite(m) ? Math.max(1, Math.min(600, Math.round(m))) : 1 } } } : { ok: false, error: 'Say which scenes the video was made from.' } }
  if (step === 'rewrite') { const n = typeof o.note === 'string' ? o.note.trim().slice(0, 500) : ''; return n ? { ok: true, step, payload: { note: n } } : { ok: false, error: 'Say what to change.' } }
  if (step === 'board') { if (typeof o.hash !== 'string' || !/^[0-9a-f]{64}$/.test(o.hash)) return { ok: false, error: 'Approving a script needs its hash, so you approve exactly the script you saw.' }; const t = typeof o.text === 'string' ? o.text : undefined; return t && t.length > 48_000 ? { ok: false, error: 'The script is too long.' } : { ok: true, step, payload: { hash: o.hash, ...(t ? { text: t } : {}), ...(o.recording === null || upload(o.recording) ? { recording: o.recording } : {}), ...look(o.look), ...(typeof o.style === 'string' ? { style: o.style.slice(0, 10) } : {}), ...(typeof o.drawn === 'string' ? { drawn: o.drawn.slice(0, 10) } : {}), ...(typeof o.voice === 'string' ? { voice: o.voice.slice(0, 20) } : {}) } } }
  if (step === 'fix') { const f = (Array.isArray(o.fixes) ? o.fixes : []).filter((x): x is { scene: number; note?: unknown } => Number.isInteger(x?.scene) && x.scene >= 0 && x.scene < 1000).slice(0, 12).map((x) => ({ scene: x.scene, note: typeof x.note === 'string' ? x.note.slice(0, 300) : '' })); return f.length ? { ok: true, step, payload: { fixes: f } } : { ok: false, error: 'Choose at least one scene to change.' } }
  return Number.isInteger(o.boardRev) ? { ok: true, step, payload: { boardRev: o.boardRev, ...(typeof o.title === 'string' ? { title: o.title.slice(0, 100) } : {}), ...look(o.look) } } : { ok: false, error: 'Approving the scenes needs their version number.' }
}
const FILM_IMG = /^(s\d{1,3}|thumb[1-4])\.jpg$/

async function readJson(res: Response) { try { return await res.json() as Record<string, unknown> } catch { return {} } }
const ghError = async (res: Response) => { const j = await readJson(res); return typeof j.message === 'string' ? j.message.slice(0, 160) : `HTTP ${res.status}` }

export interface Check { name: string; ok: boolean | 'skipped'; status?: number; note: string; needs?: string }
/** Calls every GitHub endpoint the Worker relies on and reports pass/fail per call. Never includes the token. */
export async function selfTest(env: Env, ctx: Ctx): Promise<{ ok: boolean; checks: Check[] }> {
  const checks: Check[] = []; const add = (c: Check) => { checks.push(c); return c }
  const run = async (name: string, needs: string, f: () => Promise<Omit<Check, 'name' | 'needs'>>) => { try { const r = await f(); add({ name, needs: r.ok === true ? undefined : needs, ...r }) } catch (e) { add({ name, ok: false, needs, note: `request failed: ${(e as Error).name}` }) } }
  let expires: string | null = null
  await run('Repo metadata (GET repo)', 'Metadata: Read-only (and the token must include this repository)', async () => {
    const r = await gh(env, ctx, ''); expires = r.headers.get('github-authentication-token-expiration')
    if (!r.ok) return { ok: false, status: r.status, note: await ghError(r) }
    const j = await readJson(r); return { ok: true, status: r.status, note: j.private === true ? 'repository is private' : 'WARNING: repository is NOT private' }
  })
  await run('Read repository files (GET contents)', 'Contents: Read-only', async () => { const r = await gh(env, ctx, '/contents/'); return r.ok ? { ok: true, status: r.status, note: 'can list files' } : { ok: false, status: r.status, note: await ghError(r) } })
  let have: string[] = []
  await run('List workflows (GET actions/workflows)', 'Actions: Read and write', async () => {
    const r = await gh(env, ctx, '/actions/workflows'); if (!r.ok) return { ok: false, status: r.status, note: await ghError(r) }
    const j = await readJson(r); have = ((j.workflows as { path: string }[] | undefined) ?? []).map((w) => w.path.split('/').pop() ?? ''); return { ok: true, status: r.status, note: `${have.length} workflow(s) found` }
  })
  await run('Workflow files present', 'the workflow files must be pushed to the jobs repo (see SETUP.md)', async () => { const miss = Object.values(WORKFLOWS).filter((w) => !have.includes(w)); return miss.length ? { ok: false, note: `missing: ${miss.join(', ')}` } : { ok: true, note: 'job, approve, plan, shots, render, film and ping are all there' } })
  await run('List runs (GET actions/runs)', 'Actions: Read and write', async () => { const r = await gh(env, ctx, '/actions/runs?per_page=1'); return r.ok ? { ok: true, status: r.status, note: 'can read run status' } : { ok: false, status: r.status, note: await ghError(r) } })
  await run('Start a workflow (POST dispatch ping.yml)', 'Actions: Read and write', async () => { const r = await dispatch(env, ctx, WORKFLOWS.ping, { job_id: 'selftest' }); return r.status === 204 ? { ok: true, status: 204, note: 'dispatch accepted (a harmless ping run starts)' } : { ok: false, status: r.status, note: await ghError(r) } })
  let assetId: number | null = null
  await run('List releases (GET releases)', 'Contents: Read-only', async () => {
    const r = await gh(env, ctx, '/releases?per_page=5'); if (!r.ok) return { ok: false, status: r.status, note: await ghError(r) }
    const rel = (await r.json()) as { assets?: { id: number }[] }[]; assetId = rel.flatMap((x) => x.assets ?? [])[0]?.id ?? null; return { ok: true, status: r.status, note: assetId ? 'found a release file to test the download link with' : 'no release file yet' }
  })
  if (assetId == null) add({ name: 'Download link (GET release asset, expect 302)', ok: 'skipped', note: 'no release file exists yet. Run a render, then run this test again.' })
  else await run('Download link (GET release asset, expect 302)', 'Contents: Read-only', async () => {
    const r = await gh(env, ctx, `/releases/assets/${assetId}`, { headers: { accept: 'application/octet-stream' }, manual: true }); const loc = r.headers.get('location') ?? ''
    if (r.status !== 302) return { ok: false, status: r.status, note: r.status === 200 ? 'GitHub streamed the file instead of redirecting' : await ghError(r) }
    let host = ''; try { host = new URL(loc).host } catch { /* bad url */ }
    return /\.githubusercontent\.com$/.test(host) ? { ok: true, status: 302, note: `redirect to ${host} (a signed link)` } : { ok: false, status: 302, note: 'redirect went to an unexpected host' }
  })
  await run('Token expiry date', 'create a new token with a later expiry', async () => {
    if (!expires) return { ok: 'skipped', note: 'GitHub did not report an expiry (the token may not expire)' }
    const days = Math.floor((Date.parse(expires) - ctx.now()) / 86_400_000); return days >= 3 ? { ok: true, note: `expires in ${days} day(s)` } : { ok: false, note: days < 0 ? 'the token has expired' : `expires in ${days} day(s)` }
  })
  await run('Lock store (KV write, read, delete)', 'the KV namespace binding named LOCK', async () => {
    if (!env.LOCK) return { ok: false, note: 'no LOCK binding' }
    const k = 'selftest'; await env.LOCK.put(k, 'x', { expirationTtl: 60 }); const v = await env.LOCK.get(k); await env.LOCK.delete(k); return v === 'x' ? { ok: true, note: 'works' } : { ok: false, note: 'read-back did not match' }
  })
  return { ok: checks.every((c) => c.ok !== false), checks }
}

const isClip = (n: string) => /^c\d{1,2}$/.test(n)
const PLAY: Record<string, string> = { voice: 'audio/mp4', video: 'video/mp4', kit: 'application/json' }
/** Voice and video for the player. GitHub hands files over as a download with no real type, which iPhones refuse to play, so they pass through here with the right type and with seeking. */
async function play(req: Request, env: Env, ctx: Ctx, key: string, h: Record<string, string>): Promise<Response> {
  const t = await (env.LOCK as KV).get(`play:${key}`); if (!t) return json({ error: 'not_found', message: 'That link has expired. Open the video again.' }, 404, h)
  const x = JSON.parse(t) as { url: string; type: string }, range = req.headers.get('range'), r = await ctx.fetch(x.url, { headers: range ? { range } : {} })
  if (!r.ok && r.status !== 416) return json({ error: 'github', message: `The file could not be read (HTTP ${r.status}).` }, 502, h)
  const o: Record<string, string> = { ...h, 'content-type': x.type, 'accept-ranges': 'bytes', 'content-disposition': 'inline', 'cache-control': 'private, max-age=600' }; for (const k of ['content-length', 'content-range', 'etag']) { const v = r.headers.get(k); if (v) o[k] = v }
  return new Response(req.method === 'HEAD' ? null : r.body, { status: r.status, headers: o })
}
/** Every 10 minutes: films parked until the best writers are free are started again when their time has come. */
/** Stop and Delete show at once on the phone, before GitHub has written them down. */
type Flags = { stop: Record<string, number>; gone: Record<string, number> }
const readFlags = async (env: Env, now: number): Promise<Flags> => { let f: Partial<Flags> = {}; try { f = JSON.parse((await env.LOCK?.get('films:flags')) ?? '{}') as Partial<Flags> } catch { /* start clean */ } const keep = (o: Record<string, number> = {}, ms: number) => Object.fromEntries(Object.entries(o).filter(([, at]) => now - at < ms)); return { stop: keep(f.stop, 15 * 60_000), gone: keep(f.gone, 7 * 86_400_000) } }
const writeFlags = async (env: Env, f: Flags) => { await env.LOCK?.put('films:flags', JSON.stringify(f), { expirationTtl: 8 * 86_400 }) }
type Row = { id: string; state: string; stage?: string; waitingFor?: string; retryAt?: string; boardRev?: number }
const halting = (f: Row, flags: Flags) => !!flags.stop[f.id] && (f.state === 'running' || f.state === 'failed' || (f.state === 'waiting' && f.waitingFor === 'writer'))
const asStopping = <T extends Row>(f: T, flags: Flags): T => (halting(f, flags) ? { ...f, state: 'running', waitingFor: undefined, busyUntil: undefined, step: 'Stopping', stopping: true } : f)
/** Cancels every run of this film that has not finished. The runs carry the film's id in their name. */
async function cancelRuns(env: Env, ctx: Ctx, id: string): Promise<string | null> {
  const r = await gh(env, ctx, `/actions/workflows/${WORKFLOWS.film}/runs?per_page=40`); if (!r.ok) return ghError(r)
  const L = ((await readJson(r)).workflow_runs ?? []) as { id: number; status: string; display_title?: string }[]
  for (const x of L) if (x.status !== 'completed' && (x.display_title ?? '').split(' ').includes(id)) { const c = await gh(env, ctx, `/actions/runs/${x.id}/cancel`, { method: 'POST' }); if (!c.ok && c.status !== 409) return ghError(c) }
  return null
}
export async function wake(env: Env, ctx: Ctx): Promise<string[]> {
  if (!env.GITHUB_TOKEN || !env.LOCK) return []; const r = await gh(env, ctx, '/contents/films/index.json', { raw: true }); if (!r.ok) return []
  const flags = await readFlags(env, ctx.now()), L = ((JSON.parse(await r.text()) as { films?: Row[] }).films ?? []).filter((f) => ID_RE.test(f.id) && !flags.stop[f.id] && !flags.gone[f.id] && f.state === 'waiting' && f.waitingFor === 'writer' && Date.parse(f.retryAt ?? '') <= ctx.now()), done: string[] = []
  // one at a time: two films asking together only make the writers busier
  for (const f of L.reverse()) { const k = `wake:${f.id}:${f.retryAt}`; if (await env.LOCK.get(k)) continue; await env.LOCK.put(k, '1', { expirationTtl: 3600 }); const d = await dispatch(env, ctx, WORKFLOWS.film, { job_id: f.id, stage: 'resume', payload: '{}' }); if (d.status === 204) { done.push(f.id); break } }
  return done
}

export default {
  async scheduled(_event: unknown, env: Env, _exec?: unknown, deps?: Ctx): Promise<void> { await wake(env, deps ?? { fetch: (...a) => fetch(...a), now: () => Date.now() }) },
  /** `_exec` is Cloudflare's ExecutionContext (unused); `deps` lets the tests inject a fake fetch and clock. */
  async fetch(req: Request, env: Env, _exec?: unknown, deps?: Ctx): Promise<Response> {
    const ctx: Ctx = deps ?? { fetch: (...a) => fetch(...a), now: () => Date.now() }
    const h = cors(env); const url = new URL(req.url); const path = url.pathname.replace(/\/+$/, '') || '/'
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h })
    if (path === '/health') { const gone = missingParts(env); return json({ ok: true, configured: gone.length === 0, missing: gone.map(m => m.key) }, 200, h) }
    const pk = /^\/p\/([0-9a-f]{32})$/.exec(path); if (pk && (req.method === 'GET' || req.method === 'HEAD') && env.LOCK) return play(req, env, ctx, pk[1], h)
    // the studio's machine fetches an uploaded file by its unguessable key; nothing lists the keys without the passphrase
    const fk = /^\/f\/([0-9a-f]{32})$/.exec(path); if (fk && req.method === 'GET' && env.LOCK) { const b = await env.LOCK.get(`file:${fk[1]}`, 'stream'); return b ? new Response(b, { status: 200, headers: { 'content-type': 'application/octet-stream', 'cache-control': 'private, max-age=3600', ...h } }) : json({ error: 'not_found', message: 'That file is no longer stored.' }, 404, h) }
    const g = await gate(req, env, ctx); if (!g.ok) return g.res
    const out = (b: unknown, s = 200) => json(b, s, h)
    try {
      if (path === '/auth' && req.method === 'GET') return out({ ok: true })
      if (path === '/selftest' && req.method === 'GET') return out(await selfTest(env, ctx))
      if (path === '/jobs' && req.method === 'POST') {
        let body: unknown; try { body = await req.json() } catch { return out({ error: 'bad_request', message: 'The body is not JSON.' }, 400) }
        const v = validateRequest(body); if (!v.ok) return out({ error: 'bad_request', message: v.error }, 400)
        // a video made from a reviewed shot plan keeps the plan's job id, so the plan, the uploads and the video are one record
        const id = v.req.kind === 'render' && typeof v.req.input.job === 'string' ? v.req.input.job : newJobId(ctx.now()); const wf = v.req.kind === 'render' ? WORKFLOWS.render : v.req.kind === 'plan' ? WORKFLOWS.plan : WORKFLOWS.job
        const r = await dispatch(env, ctx, wf, { job_id: id, kind: v.req.kind, payload: JSON.stringify(v.req.input) })
        return r.status === 204 ? out({ id, kind: v.req.kind }, 202) : out({ error: 'github', message: await ghError(r) }, 502)
      }
      if (path === '/upload' && req.method === 'POST') {
        const kv = env.LOCK as KV, kind = (['music', 'clip', 'sound'] as const).find((k) => k === url.searchParams.get('kind')) ?? 'voice', n = Number(req.headers.get('content-length') ?? 0), name = (url.searchParams.get('name') ?? kind).replace(/[^\p{L}\p{N} ._()-]/gu, '').trim().slice(0, 80) || kind
        if (!req.body || n < 2000) return out({ error: 'bad_request', message: 'That file is empty.' }, 400); if (n > FILES.max) return out({ error: 'too_big', message: kind === 'clip' ? 'That clip is over 25 MB. Cut it shorter in Photos first, or save it in a lower quality.' : 'That file is over 25 MB. Send it as an MP3 or M4A.' }, 413)
        const kept = kind === 'music' || kind === 'sound', list = kept ? await tracks(kv, kind) : [], max = kind === 'sound' ? FILES.sounds : FILES.tracks; if (kept && list.length >= max) return out({ error: 'full', message: kind === 'sound' ? `You have ${max} sounds. Remove one first.` : `You have ${max} tracks. Remove one first.` }, 409)
        const feel = kind === 'sound' ? ['fail', 'shock', 'awkward', 'laugh', 'win', 'lead'].find((f) => f === url.searchParams.get('feel')) ?? 'fail' : undefined
        const key = newKey(); try { await kv.put(`file:${key}`, req.body, kept ? undefined : { expirationTtl: (kind === 'clip' ? FILES.clipDays : FILES.voiceDays) * 86_400 }); if (kept) await kv.put(`${kind}:index`, JSON.stringify([{ key, name, ...(feel ? { feel } : {}), at: new Date(ctx.now()).toISOString() }, ...list])) } catch { return out({ error: 'store', message: 'The file could not be stored right now. Try again later.' }, 503) }
        return out({ url: `${url.origin}/f/${key}`, name, key }, 201)
      }
      if ((path === '/music' || path === '/sounds') && req.method === 'GET') return out({ tracks: (await tracks(env.LOCK as KV, path === '/music' ? 'music' : 'sound')).map((t) => ({ ...t, url: `${url.origin}/f/${t.key}` })) })
      if ((path === '/music/remove' || path === '/sounds/remove') && req.method === 'POST') { const kv = env.LOCK as KV, shelf = path === '/music/remove' ? 'music' : 'sound'; let k = ''; try { k = String(((await req.json()) as { key?: unknown }).key ?? '') } catch { /* below */ } const list = await tracks(kv, shelf); if (!list.some((t) => t.key === k)) return out({ error: 'not_found', message: 'It is already gone.' }, 404); await kv.put(`${shelf}:index`, JSON.stringify(list.filter((t) => t.key !== k))); await kv.delete(`file:${k}`); return out({ ok: true }) }
      if (path === '/topics' && req.method === 'POST') {
        let b: Record<string, unknown>; try { b = (await req.json()) as Record<string, unknown> } catch { return out({ error: 'bad_request', message: 'The body is not JSON.' }, 400) } const nicheId = typeof b?.nicheId === 'string' && /^[a-z-]{2,30}$/.test(b.nicheId) ? b.nicheId : undefined, niche = typeof b?.niche === 'string' ? b.niche.trim().slice(0, 80) : ''; if (niche.length < 3) return out({ error: 'bad_request', message: 'Type a niche, like "true crime".' }, 400)
        const id = newJobId(ctx.now()), skip = (Array.isArray(b.skip) ? b.skip : []).filter((x): x is string => typeof x === 'string').map((x) => x.slice(0, 120)).slice(0, 40), r = await dispatch(env, ctx, WORKFLOWS.topics, { job_id: id, payload: JSON.stringify({ niche, ...(nicheId ? { nicheId } : {}), format: b.format === 'long' ? 'long' : 'short', skip }) }); return r.status === 204 ? out({ id }, 202) : out({ error: 'github', message: await ghError(r) }, 502)
      }
      const tp = /^\/topics\/([^/]+)$/.exec(path); if (tp && req.method === 'GET') { if (!ID_RE.test(tp[1])) return out({ error: 'bad_request', message: 'Bad id.' }, 400); const r = await gh(env, ctx, `/contents/topics/${tp[1]}.json`, { raw: true }); if (r.status === 404) return out({ id: tp[1], state: 'queued' }); if (!r.ok) return out({ error: 'github', message: await ghError(r) }, 502); return out(JSON.parse(await r.text())) }
      if (path === '/films' && req.method === 'GET') { const r = await gh(env, ctx, '/contents/films/index.json', { raw: true }); if (r.status === 404) return out({ films: [] }); if (!r.ok) return out({ error: 'github', message: await ghError(r) }, 502); const flags = await readFlags(env, ctx.now()), x = JSON.parse(await r.text()) as { films?: Row[] }; return out({ ...x, films: (x.films ?? []).filter((f) => !flags.gone[f.id]).map((f) => asStopping(f, flags)) }) }
      if (path === '/films' && req.method === 'POST') {
        let body: unknown; try { body = await req.json() } catch { return out({ error: 'bad_request', message: 'The body is not JSON.' }, 400) }
        if (rankShape((body as { rank?: unknown } | null)?.rank)) { const id = newJobId(ctx.now()), r = await dispatch(env, ctx, WORKFLOWS.film, { job_id: id, stage: 'board', payload: JSON.stringify({ rank: (body as { rank: unknown }).rank }) }); return r.status === 204 ? out({ id }, 202) : out({ error: 'github', message: await ghError(r) }, 502) }
        const fd = (body as { find?: { title?: unknown } } | null)?.find; if (fd && typeof fd === 'object') { if (typeof fd.title !== 'string' || fd.title.trim().length < 4 || JSON.stringify(fd).length > 30_000) return out({ error: 'bad_request', message: 'Type the title first.' }, 400); const id = newJobId(ctx.now()), r = await dispatch(env, ctx, WORKFLOWS.film, { job_id: id, stage: 'board', payload: JSON.stringify({ find: fd }) }); return r.status === 204 ? out({ id }, 202) : out({ error: 'github', message: await ghError(r) }, 502) }
        if (!body || typeof body !== 'object' || typeof (body as { idea?: unknown }).idea !== 'string' || (body as { idea: string }).idea.trim().length < 4) return out({ error: 'bad_request', message: 'Say what the video is about.' }, 400)
        const p = JSON.stringify(body); if (p.length > 24_000) return out({ error: 'bad_request', message: 'That is too long.' }, 400)
        const id = newJobId(ctx.now()); const r = await dispatch(env, ctx, WORKFLOWS.film, { job_id: id, stage: 'story', payload: p }); return r.status === 204 ? out({ id }, 202) : out({ error: 'github', message: await ghError(r) }, 502)
      }
      const fm = /^\/films\/([^/]+)(?:\/(step|img|link|keep)(?:\/([A-Za-z0-9.]{1,20}))?)?$/.exec(path)
      if (fm) {
        const [, id, what, name] = fm; if (!ID_RE.test(id)) return out({ error: 'bad_request', message: 'Bad film id.' }, 400)
        if (what === 'step' && req.method === 'POST') {
          let body: unknown; try { body = await req.json() } catch { return out({ error: 'bad_request', message: 'The body is not JSON.' }, 400) }
          const s = (body as { step?: unknown } | null)?.step, flags = await readFlags(env, ctx.now())
          if (s === 'stop' || s === 'delete') {
            const no = await cancelRuns(env, ctx, id); if (no) return out({ error: 'github', message: `GitHub did not stop it: ${no}` }, 502)
            const r = await dispatch(env, ctx, WORKFLOWS.film, { job_id: id, stage: s, payload: '{}' }); if (r.status !== 204) return out({ error: 'github', message: await ghError(r) }, 502)
            flags[s === 'stop' ? 'stop' : 'gone'][id] = ctx.now(); await writeFlags(env, flags); return out({ id, started: s }, 202)
          }
          if (flags.gone[id]) return out({ error: 'gone', message: 'That video was deleted.' }, 410)
          if (s === 'continue') {
            const r = await gh(env, ctx, `/contents/films/${id}/film.json`, { raw: true }); if (!r.ok) return out({ error: 'not_found', message: 'There is nothing to continue. Start it again.' }, 404); const f = JSON.parse(await r.text()) as Row; if (f.state !== 'paused') return out({ error: 'busy', message: 'It is not stopped yet. Wait a few seconds.' }, 409)
            const [stage, payload] = f.stage === 'story' ? ['resume', {}] : f.stage === 'board' ? ['board', { continue: true }] : ['render', { boardRev: f.boardRev }], d = await dispatch(env, ctx, WORKFLOWS.film, { job_id: id, stage: stage as string, payload: JSON.stringify(payload) }); if (d.status !== 204) return out({ error: 'github', message: await ghError(d) }, 502)
            delete flags.stop[id]; await writeFlags(env, flags); return out({ id, started: 'continue' }, 202)
          }
          if (flags.stop[id]) { delete flags.stop[id]; await writeFlags(env, flags) }
          const v = validateFilmStep(body); if (!v.ok) return out({ error: 'bad_request', message: v.error }, 400)
          const r = await dispatch(env, ctx, WORKFLOWS.film, { job_id: id, stage: v.step === 'made' || v.step === 'script' ? 'resume' : v.step === 'rank' ? ((body as { again?: unknown }).again === true ? 'fix' : 'board') : v.step, payload: JSON.stringify(v.payload) }); return r.status === 204 ? out({ id, started: v.step }, 202) : out({ error: 'github', message: await ghError(r) }, 502)
        }
        if (req.method !== (what === 'keep' ? 'POST' : 'GET')) return out({ error: 'method', message: 'Use GET.' }, 405)
        if (what === 'img') { if (!name || !FILM_IMG.test(name)) return out({ error: 'bad_request', message: 'Bad picture name.' }, 400); const r = await gh(env, ctx, `/contents/films/${id}/prev/${name}`, { raw: true }); if (!r.ok) return out({ error: 'not_found', message: 'No picture.' }, 404); return new Response(r.body, { status: 200, headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=600', ...h } }) }
        const flags = await readFlags(env, ctx.now()); if (flags.gone[id]) return out({ error: 'gone', message: 'That video was deleted.' }, 410)
        const fr = await gh(env, ctx, `/contents/films/${id}/film.json`, { raw: true }); if (fr.status === 404 && !what && flags.stop[id]) return out({ id, state: 'failed', message: 'You stopped it before it began.' }); if (fr.status === 404) return out(what ? { error: 'not_found', message: 'No such film yet.' } : { id, state: 'queued', message: 'Waiting for GitHub to start. This can take a minute.' }, what ? 404 : 200); if (!fr.ok) return out({ error: 'github', message: await ghError(fr) }, 502)
        const film = JSON.parse(await fr.text()) as { files?: Record<string, { assetId: number; name: string }> }; if (!what) return out(asStopping(film as unknown as Row, flags))
        const f = (what === 'link' || (what === 'keep' && isClip(name ?? ''))) && name ? film.files?.[name] : undefined; if (!f?.assetId || name === 'project') return out({ error: 'not_ready', message: 'That file is not ready.' }, 409)
        const r = await gh(env, ctx, `/releases/assets/${f.assetId}`, { headers: { accept: 'application/octet-stream' }, manual: true }); let u: URL | null = null; try { u = new URL(r.headers.get('location') ?? '') } catch { /* none */ }
        if (r.status !== 302 || !u || !/\.githubusercontent\.com$/.test(u.host)) return out({ error: 'github', message: `GitHub did not give a download link (HTTP ${r.status}).` }, 502)
        if (what === 'keep') {      // a found clip he wants: from now on it is a clip like one he uploaded
          const c = await ctx.fetch(u.href), n = Number(c.headers.get('content-length') ?? 0); if (!c.ok || !c.body) return out({ error: 'github', message: 'The clip could not be read. Try again.' }, 502); if (n > FILES.max) return out({ error: 'too_big', message: 'That clip is too big.' }, 413)
          const key = newKey(); try { await (env.LOCK as KV).put(`file:${key}`, c.body, { expirationTtl: FILES.clipDays * 86_400 }) } catch { return out({ error: 'store', message: 'The clip could not be stored right now. Try again later.' }, 503) } return out({ url: `${url.origin}/f/${key}`, key }, 201)
        }
        const type = PLAY[name as string] ?? (isClip(name as string) ? 'video/mp4' : ''); let at: string | undefined; if (type) { const key = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join(''), se = Date.parse(u.searchParams.get('se') ?? ''), ttl = Number.isFinite(se) ? Math.floor((se - ctx.now()) / 1000) : 300; await (env.LOCK as KV).put(`play:${key}`, JSON.stringify({ url: u.href, type }), { expirationTtl: Math.max(60, Math.min(3600, ttl)) }); at = `${url.origin}/p/${key}` }
        return out({ url: u.href, name: f.name, ...(at ? { play: at } : {}) })
      }
      const th = /^\/jobs\/([^/]+)\/thumb\/([A-Za-z0-9_-]{1,100}\.jpg)$/.exec(path)
      if (th && req.method === 'GET') {
        if (!ID_RE.test(th[1])) return out({ error: 'bad_request', message: 'Bad job id.' }, 400)
        const r = await gh(env, ctx, `/contents/jobs/${th[1]}/thumbs/${th[2]}`, { raw: true }); if (!r.ok) return out({ error: 'not_found', message: 'No preview.' }, 404)
        return new Response(r.body, { status: 200, headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=86400', ...h } })
      }
      const m = /^\/jobs\/([^/]+)(?:\/(status|result|approve|download|shots|uploads|package|thumbnail))?$/.exec(path)
      if (m) {
        const id = m[1]; const what = m[2] ?? 'status'; if (!ID_RE.test(id)) return out({ error: 'bad_request', message: 'Bad job id.' }, 400)
        if (what === 'approve' && req.method === 'POST') {
          let b: { what?: string; scriptHash?: string; reviewed?: unknown } = {}; try { b = await req.json() } catch { /* empty */ }
          if (b.what !== 'facts' && b.what !== 'script') return out({ error: 'bad_request', message: 'what must be "facts" or "script".' }, 400)
          if (b.what === 'script' && !(typeof b.scriptHash === 'string' && /^[0-9a-f]{64}$/.test(b.scriptHash))) return out({ error: 'bad_request', message: 'Approving a script needs its hash, so you approve exactly the script you saw.' }, 400)
          const reviewed = Array.isArray(b.reviewed) ? b.reviewed.filter((x): x is string => typeof x === 'string' && x.length < 80).slice(0, 20) : []
          const r = await dispatch(env, ctx, WORKFLOWS.approve, { job_id: id, what: b.what, script_hash: b.scriptHash ?? '', reviewed: JSON.stringify(reviewed) })
          return r.status === 204 ? out({ id, approving: b.what }, 202) : out({ error: 'github', message: await ghError(r) }, 502)
        }
        if (what === 'shots' && req.method === 'POST') {
          let b: unknown; try { b = await req.json() } catch { return out({ error: 'bad_request', message: 'The body is not JSON.' }, 400) }
          const v = validateShotChoices(b); if (!v.ok) return out({ error: 'bad_request', message: v.error }, 400)
          const r = await dispatch(env, ctx, WORKFLOWS.shots, { job_id: id, decisions: JSON.stringify(v.value) })
          return r.status === 204 ? out({ id, saving: v.value.decisions.length, lockAll: !!v.value.lockAll }, 202) : out({ error: 'github', message: await ghError(r) }, 502)
        }
        if (req.method !== 'GET') return out({ error: 'method', message: 'Use GET.' }, 405)
        if (what === 'shots') {
          const r = await gh(env, ctx, `/contents/jobs/${id}/shots.json`, { raw: true }); if (r.status === 404) return out({ error: 'not_found', message: 'The shots have not been planned yet.' }, 404); if (!r.ok) return out({ error: 'github', message: await ghError(r) }, 502)
          return out(trimShots(JSON.parse(await r.text())))
        }
        if (what === 'package') {
          const r = await gh(env, ctx, `/contents/jobs/${id}/package.json`, { raw: true }); if (r.status === 404) return out({ error: 'not_found', message: 'No publish package for this job yet.' }, 404); if (!r.ok) return out({ error: 'github', message: await ghError(r) }, 502)
          return out(JSON.parse(await r.text()))
        }
        if (what === 'thumbnail') {
          const r = await gh(env, ctx, `/contents/jobs/${id}/thumbnail.jpg`, { raw: true }); if (!r.ok) return out({ error: 'not_found', message: 'No thumbnail for this job.' }, 404)
          return new Response(r.body, { status: 200, headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=300', ...h } })
        }
        if (what === 'uploads') {
          const r = await gh(env, ctx, `/contents/uploads/${id}`); if (r.status === 404) return out({ files: [], note: 'The uploads folder does not exist yet.' })
          if (!r.ok) return out({ error: 'github', message: await ghError(r) }, 502)
          const list = (await r.json()) as { name: string; size: number; type: string }[]
          return out({ files: list.filter((f) => f.type === 'file' && f.name !== '.keep').map((f) => ({ name: f.name, size: f.size, usable: UPLOAD_OK.test(f.name) })) })
        }
        if (what === 'status' || what === 'result') {
          const r = await gh(env, ctx, `/contents/jobs/${id}/${what === 'status' ? 'status' : 'result'}.json`, { raw: true })
          if (r.status === 404) return out(what === 'status' ? { id, state: 'queued', message: 'Waiting for GitHub to start the job. This can take a minute.' } : { error: 'not_found', message: 'No result yet.' }, what === 'status' ? 200 : 404)
          if (!r.ok) return out({ error: 'github', message: await ghError(r) }, 502)
          return out(JSON.parse(await r.text()))
        }
        if (what === 'download') {
          const sr = await gh(env, ctx, `/contents/jobs/${id}/status.json`, { raw: true }); if (!sr.ok) return out({ error: 'not_found', message: 'No such job yet.' }, 404)
          const st = JSON.parse(await sr.text()) as { state?: string; release?: { assetId?: number; name?: string } }
          if (st.state !== 'done' || !st.release?.assetId) return out({ error: 'not_ready', message: 'The video is not ready.' }, 409)
          const r = await gh(env, ctx, `/releases/assets/${st.release.assetId}`, { headers: { accept: 'application/octet-stream' }, manual: true }); const loc = r.headers.get('location') ?? ''
          let u: URL | null = null; try { u = new URL(loc) } catch { /* none */ }
          if (r.status !== 302 || !u || !/\.githubusercontent\.com$/.test(u.host)) return out({ error: 'github', message: `GitHub did not give a download link (HTTP ${r.status}).` }, 502)
          const se = Date.parse(decodeURIComponent(u.searchParams.get('se') ?? '')); const expiresIn = Number.isFinite(se) ? Math.max(0, Math.round((se - ctx.now()) / 1000)) : null
          return out({ url: loc, name: st.release.name ?? 'video.mp4', expiresInSeconds: expiresIn })
        }
      }
      return out({ error: 'not_found', message: 'No such route.' }, 404)
    } catch (e) { return out({ error: 'worker', message: `The Worker hit an error (${(e as Error).name}).` }, 500) }
  },
}
