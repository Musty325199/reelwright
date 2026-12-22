import { test, expect, type Page } from '@playwright/test'

test.use({ serviceWorkers: 'block' }) // the page's own route mocks must see the Worker calls
const URL_ = 'https://reelwright.test', PASS = 'right passphrase'
const FACTS = [
  { id: 'F1', claim: 'The company reported a net loss of $150 million for the year.', status: 'confirmed', reportedBy: 'Reuters and AP', url: 'https://example.com/a', quote: 'net loss of $150 million' },
  { id: 'F2', claim: 'The regulator alleged the company misled customers.', status: 'primary_document', reportedBy: 'the regulator', url: 'https://example.com/order.pdf', quote: 'alleges that the company misled' },
  { id: 'F3', claim: 'Sales were reported to have halved.', status: 'single_source', reportedBy: 'a trade paper', url: 'https://example.com/c', quote: 'sales halved' },
  { id: 'F4', claim: 'The chief executive resigned in March or April.', status: 'disputed', reportedBy: 'two outlets', url: 'https://example.com/d', quote: 'resigned', dispute: 'Sources differ: March in one, April in another.' },
]
const SENT = [{ text: 'A company that promised the world ran out of money.', kind: 'framing', factIds: [] }, { text: 'It reported a net loss of $150 million for the year.', kind: 'claim', factIds: ['F1'] }, { text: 'The regulator alleged that the company misled customers.', kind: 'claim', factIds: ['F2'] }, { text: 'Here is what that cost.', kind: 'framing', factIds: [] }]
const HASH = 'ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12'

/** a fake Worker: answers the same routes the real one does, from memory */
async function fakeWorker(page: Page, seen: { url: string; headers: Record<string, string>; method: string; body: string }[]) {
  const state: Record<string, { kind: string; state: string; waitingFor?: string; message?: string; release?: unknown }> = {}; let n = 0
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'x-passphrase, content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS' }
  const send = (route: import('@playwright/test').Route, body: unknown, status = 200) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(body) })
  await page.route(`${URL_}/**`, async (route) => {
    const req = route.request(); const u = new URL(req.url()); const h = req.headers()
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    seen.push({ url: req.url(), headers: h, method: req.method(), body: req.postData() ?? '' })
    if (h['x-passphrase'] !== PASS) return send(route, { error: 'bad_passphrase', message: 'Wrong passphrase.' }, 401)
    const p = u.pathname
    if (p === '/auth') return send(route, { ok: true })
    if (p === '/selftest') return send(route, { ok: false, checks: [
      { name: 'Repo metadata (GET repo)', ok: true, status: 200, note: 'repository is private' }, { name: 'Read repository files (GET contents)', ok: true, status: 200, note: 'can list files' },
      { name: 'Start a workflow (POST dispatch ping.yml)', ok: false, status: 403, note: 'Resource not accessible by personal access token', needs: 'Actions: Read and write' },
      { name: 'Download link (GET release asset, expect 302)', ok: 'skipped', note: 'no release file exists yet. Run a render, then run this test again.' }] })
    if (p === '/jobs' && req.method() === 'POST') {
      const b = JSON.parse(req.postData() ?? '{}') as { kind: string }; const id = `j${b.kind}${String(++n).padStart(4, '0')}`.slice(0, 20); state[id] = { kind: b.kind, state: 'running' }
      if (b.kind === 'research') state[id] = { kind: 'research', state: 'waiting', waitingFor: 'facts_approval', message: 'Research is done. Read the facts table and approve it (or not) before a script is written.' }
      if (b.kind === 'script') state[id] = { kind: 'script', state: 'waiting', waitingFor: 'script_approval', message: 'The script is ready. Read it all and approve it before any voice or video is made.' }
      if (b.kind === 'render') state[id] = { kind: 'render', state: 'done', message: 'Your video is ready.', release: { name: 'video.mp4', bytes: 312_000_000 } }
      return send(route, { id, kind: b.kind }, 202)
    }
    const m = /^\/jobs\/([^/]+)(?:\/(result|approve|download))?$/.exec(p)
    if (m) {
      const [, id, what] = m; const s = state[id]; if (!s) return send(route, { id, state: 'queued', message: 'Waiting for GitHub to start the job.' })
      if (!what) return send(route, { id, ...s })
      if (what === 'result') return send(route, s.kind === 'research' ? { topic: 'Fixture Co collapse', facts: FACTS.length, counts: { confirmed: 1, primary_document: 1, single_source: 1, disputed: 1 }, factList: FACTS } : { sentences: SENT, scriptHash: HASH, format: 'long', from: 'x', check: { ok: true, errors: [], warnings: [{ rule: 'pacing', message: 'The middle is long.' }], reviewFlags: [{ name: 'Jane Roe', sentences: [2] }] }, packaging: { titles: [{ text: 'How Fixture Co ran out of money', ok: true }], hooks: [{ text: 'It had everything, and then it did not.', ok: true }] } })
      if (what === 'approve') { const b = JSON.parse(req.postData() ?? '{}') as { what: string }; s.state = 'done'; s.waitingFor = undefined; s.message = b.what === 'facts' ? 'Facts approved. You can now ask for a script.' : 'Script approved. You can now ask for the video.'; return send(route, { id, approving: b.what }, 202) }
      if (what === 'download') return send(route, { url: 'https://release-assets.githubusercontent.com/x/y?sp=r&sr=b&se=2026-12-22T22%3A46%3A33Z&sig=abc', name: 'video.mp4', expiresInSeconds: 3500 })
    }
    return send(route, { error: 'not_found', message: 'No such route.' }, 404)
  })
}
const noOverflow = async (page: Page, w: number, what: string) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `no horizontal overflow: ${what} @${w}`).toBeLessThanOrEqual(0)

for (const w of [320, 390, 430]) for (const mode of ['light', 'dark'] as const) {
  test(`Phone run: connect, self-test, research, approve facts, script, approve script, download @${w} ${mode}`, async ({ page }) => {
    test.setTimeout(90_000)
    await page.emulateMedia({ colorScheme: mode }); await page.setViewportSize({ width: w, height: 800 })
    const seen: { url: string; headers: Record<string, string>; method: string; body: string }[] = []; await fakeWorker(page, seen)
    await page.goto('/#/phone'); await page.waitForTimeout(500)
    await expect(page.getByRole('heading', { name: 'Run from your phone' }).first()).toBeVisible()
    // 1. connect: a wrong passphrase is refused in plain words; the right one connects
    await page.getByLabel('Worker address').fill(URL_); await page.getByLabel('Passphrase', { exact: true }).fill('nope')
    expect(await page.getByLabel('Passphrase', { exact: true }).getAttribute('type'), 'the passphrase is masked').toBe('password')
    await page.getByRole('button', { name: 'Check connection' }).click(); await expect(page.getByRole('alert')).toContainText('Wrong passphrase.')
    await page.getByLabel('Passphrase', { exact: true }).fill(PASS); await page.getByRole('button', { name: 'Check connection' }).click(); await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible()
    await page.getByRole('button', { name: 'Run self-test' }).click(); const test_ = page.getByRole('status', { name: 'Self-test result' }); await expect(test_).toContainText('Something failed'); await expect(test_).toContainText('Needs: Actions: Read and write'); await expect(test_).toContainText('HTTP 403'); await expect(test_.getByLabel('Skipped')).toHaveCount(1)
    await noOverflow(page, w, 'self-test'); await page.screenshot({ path: `shots/phone-${w}-${mode}-1-connect.png` })
    // 2. start a research job
    await page.getByRole('textbox', { name: 'Topic' }).fill('Fixture Co collapse'); await page.getByRole('button', { name: 'Start', exact: true }).click()
    const jobs = page.getByRole('list', { name: 'Jobs' }); await expect(jobs.getByRole('listitem')).toHaveCount(1); await expect(jobs).toContainText('Needs you'); await noOverflow(page, w, 'jobs list'); await page.screenshot({ path: `shots/phone-${w}-${mode}-2-jobs.png` })
    // 3. the facts table and its approval
    await jobs.getByRole('link', { name: 'Open' }).click(); await expect(page.getByText('4 facts')).toBeVisible()
    const approve = page.getByRole('button', { name: 'Approve these facts' }); await expect(approve).toBeDisabled(); await expect(page.getByText('Sources differ: March in one, April in another.')).toBeVisible()
    await noOverflow(page, w, 'facts'); await page.screenshot({ path: `shots/phone-${w}-${mode}-3-facts.png` })
    await page.getByRole('checkbox', { name: /read the facts table/ }).click(); await approve.click(); await expect(page.getByRole('status').filter({ hasText: 'Facts approved' })).toBeVisible()
    // 4. a script from the approved facts
    await page.getByRole('link', { name: 'Write a script from these facts' }).click(); await page.getByRole('button', { name: 'Start', exact: true }).click(); await expect(jobs.getByRole('listitem')).toHaveCount(2); await jobs.getByRole('link', { name: 'Open' }).first().click()
    await expect(page.getByRole('list', { name: 'The whole script' }).getByRole('listitem')).toHaveCount(4); await expect(page.getByText('How Fixture Co ran out of money')).toBeVisible()
    const ap = page.getByRole('button', { name: 'Approve this script' }); await expect(ap).toBeDisabled()
    await page.getByRole('checkbox', { name: /read the whole script/ }).click(); await expect(ap, 'a named person still needs reviewing').toBeDisabled()
    await page.getByRole('checkbox', { name: /Jane Roe/ }).click(); await expect(ap).toBeEnabled(); await noOverflow(page, w, 'script'); await page.screenshot({ path: `shots/phone-${w}-${mode}-4-script.png` })
    await ap.click(); await expect(page.getByRole('status').filter({ hasText: 'Script approved' })).toBeVisible()
    const body = JSON.parse(seen.filter((r) => r.url.endsWith('/approve') && r.method === 'POST').pop()!.body); expect(body).toEqual({ what: 'script', scriptHash: HASH, reviewed: ['Jane Roe'] })
    // 5. the video: the app asks for a link and the phone downloads it from GitHub directly
    await page.getByRole('link', { name: 'Make the video from this script' }).click(); await page.getByRole('button', { name: 'Start', exact: true }).click(); await expect(jobs.getByRole('listitem')).toHaveCount(3); await jobs.getByRole('link', { name: 'Open' }).first().click()
    await expect(page.getByText(/Your video is ready \(312 MB\)/)).toBeVisible(); await page.getByRole('button', { name: 'Get the download link' }).click()
    const dl = page.getByRole('link', { name: /Download video.mp4/ }); await expect(dl).toBeVisible(); expect(await dl.getAttribute('href')).toMatch(/^https:\/\/release-assets\.githubusercontent\.com\//); expect(await dl.getAttribute('download')).toBe('video.mp4')
    await expect(page.getByText(/Valid for about 58 minutes/)).toBeVisible(); await noOverflow(page, w, 'download'); await page.screenshot({ path: `shots/phone-${w}-${mode}-5-download.png` })
    // safety: the passphrase only ever travelled in a header; no link carried it; every call went to the Worker address
    expect(seen.length).toBeGreaterThan(8); for (const r of seen) { expect(r.url, 'no passphrase in a URL').not.toContain(encodeURIComponent(PASS)); expect(r.url).not.toContain('passphrase'); expect(r.url.startsWith(URL_)).toBe(true) }
    expect(await page.evaluate(() => document.body.innerHTML.includes('right passphrase')), 'the passphrase is not written into the page').toBe(false)
    expect(await page.locator('select, input[type=checkbox]:not([aria-hidden=true]), input[type=radio]:not([aria-hidden=true])').count()).toBe(0)
  })
}

test('Phone run: the passphrase is kept for the visit only unless you ask to remember it', async ({ page }) => {
  await page.goto('/#/phone'); await page.getByLabel('Worker address').fill(URL_); await page.getByLabel('Passphrase', { exact: true }).fill(PASS)
  expect(await page.evaluate(() => [localStorage.getItem('rw.phone.pass'), sessionStorage.getItem('rw.phone.pass')])).toEqual([null, PASS])
  await page.getByRole('switch', { name: /Remember the passphrase/ }).click(); expect(await page.evaluate(() => [localStorage.getItem('rw.phone.pass'), sessionStorage.getItem('rw.phone.pass')])).toEqual([PASS, null])
  await page.getByRole('button', { name: 'Forget passphrase' }).click(); const after = await page.evaluate(() => [localStorage.getItem('rw.phone.pass'), sessionStorage.getItem('rw.phone.pass'), localStorage.getItem('rw.phone.cfg')]); expect(after[0] === null || after[0] === '').toBe(true); expect(after[1] === null || after[1] === '').toBe(true); expect(after[2]).toContain('"remember":false')
})
test('Phone run: a locked-out Worker is explained, and nothing is started without connecting', async ({ page }) => {
  await page.route(`${URL_}/**`, (r) => (r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'x-passphrase, content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS' } }) : r.fulfill({ status: 429, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ error: 'locked', message: 'Too many wrong passphrases. Try again in 30 minute(s).' }) })))
  await page.goto('/#/phone'); await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeDisabled(); await expect(page.getByRole('button', { name: 'Check connection' })).toBeDisabled()
  await page.getByLabel('Worker address').fill(URL_); await page.getByLabel('Passphrase', { exact: true }).fill('x'); await page.getByRole('button', { name: 'Check connection' }).click(); await expect(page.getByRole('alert')).toContainText('Try again in 30 minute')
})
