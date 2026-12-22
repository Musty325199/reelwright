import { test, expect } from '@playwright/test'
const routes = ['', 'new', 'live', 'packages', 'studio', 'providers', 'settings', 'offline', 'about', 'dev/checklist', 'project/research?n=business', 'project/research?n=crime', 'project/research?n=business&manual=1', 'project/script?n=business', 'project/script?n=crime', 'project/research?n=antwerp', 'project/script?n=antwerp']
const slug = (r: string) => r.replace(/[/?&=]/g, '_') || 'projects'
for (const w of [320, 390, 430]) for (const mode of ['light', 'dark']) for (const r of routes) {
  test(`${slug(r)} @${w} ${mode}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: mode as 'light' | 'dark' })
    await page.setViewportSize({ width: w, height: 800 })
    await page.goto(`/#/${r}`)
    await page.waitForSelector('h1')
    await page.waitForLoadState('networkidle'); await page.waitForTimeout(600) // let lazy routes and the fixture research settle before measuring
    // no horizontal overflow, tab bar visible
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow, `horizontal overflow on ${r} @${w}`).toBeLessThanOrEqual(0)
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
    // touch targets in nav >= 44
    for (const a of await page.getByRole('navigation', { name: 'Main' }).getByRole('link').all()) { const b = await a.boundingBox(); expect(b!.height).toBeGreaterThanOrEqual(44) }
    await page.screenshot({ path: `shots/${slug(r)}-${w}-${mode}.png`, fullPage: true })
  })
}

test.describe('phase 3 behaviour', () => {
  test.use({ viewport: { width: 390, height: 844 } })
  test('flawed draft blocks approval and lists problems; clean draft approves', async ({ page }) => {
    await page.goto('/#/project/script?n=business'); await page.waitForSelector('h1')
    const approve = page.getByRole('button', { name: /Approve script/ }); await expect(approve).toBeEnabled()
    await page.getByRole('radio', { name: 'Draft with problems' }).click()
    await expect(page.getByRole('button', { name: /Fix \d+ problems? to approve/ })).toBeDisabled()
    await expect(page.getByText('does not appear in the cited facts').first()).toBeVisible()
    await page.getByRole('radio', { name: /Flagged/ }).click(); await expect(page.getByRole('listitem').filter({ hasText: /^0/ }).first()).toBeVisible()
    await page.getByRole('radio', { name: 'Clean draft' }).click(); await page.getByRole('button', { name: /Approve script/ }).click(); await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible()
  })
  test('true crime: named unconvicted people must be reviewed (custom checkbox) before approval', async ({ page }) => {
    await page.goto('/#/project/script?n=crime'); await page.waitForSelector('h1')
    const btn = page.getByRole('button', { name: /Review 1 named person to approve/ }); await expect(btn).toBeDisabled()
    await page.getByRole('checkbox', { name: /I reviewed how Tobias Wrenfield/ }).click()
    await expect(page.getByRole('button', { name: 'Approve script' })).toBeEnabled()
    await page.getByRole('radio', { name: 'Draft with problems' }).click()
    for (const t of [/alleged|accused|charged with/, /Imagined|re-enacted/, /Graphic wording/, /Dialogue-style/]) await expect(page.getByText(t).first()).toBeVisible()
  })
  test('editing a sentence re-runs the check', async ({ page }) => {
    await page.goto('/#/project/script?n=business'); await page.waitForSelector('h1')
    await page.getByRole('radio', { name: 'Draft with problems' }).click()
    await page.getByRole('button', { name: 'Edit sentence 2' }).click()
    await page.getByRole('textbox', { name: 'Sentence 2' }).fill('Lantern Holdings bought StreamNest for $480,000 on March 3, 2021.')
    await expect(page.getByText('"$520,000" does not appear')).toHaveCount(0)
  })
  test('custom picker is a sheet, not a native select', async ({ page }) => {
    await page.goto('/#/project/research?n=business'); await page.waitForSelector('h1')
    expect(await page.locator('select').count()).toBe(0)
    await page.getByRole('button', { name: /Example/ }).click(); await page.getByRole('radio', { name: /Harlow Creek/ }).click()
    await expect(page.getByText('astrolabe').first()).toBeVisible()
  })
  test('manual model mode: bad reply rejected, fixture reply accepted, job continues', async ({ page }) => {
    await page.goto('/#/project/research?n=business&manual=1'); await page.waitForSelector('h1')
    await expect(page.getByText('Waiting for you')).toBeVisible(); await expect(page.locator('pre.prompt-box')).toContainText('PAGE TEXT')
    await page.getByLabel('Model reply').fill('not json'); await page.getByRole('button', { name: 'Check reply and continue' }).click()
    await expect(page.getByText('That reply was not accepted')).toBeVisible()
    for (let i = 0; i < 8; i++) {
      if (await page.getByRole('region', { name: 'Facts table' }).isVisible().catch(() => false)) break
      await page.getByRole('button', { name: /Practice: fill in a canned reply/ }).click(); await page.getByRole('button', { name: 'Check reply and continue' }).click(); await page.waitForTimeout(150)
    }
    await expect(page.getByRole('region', { name: 'Facts table' })).toBeVisible()
  })
  test('presets: edit, save, reset; no native controls', async ({ page }) => {
    await page.goto('/#/studio'); await page.waitForSelector('h1')
    await page.getByRole('button', { name: 'Edit' }).first().click(); await page.getByLabel('Tone', { exact: true }).fill('Edited tone here'); await page.getByRole('button', { name: 'Save preset' }).click()
    await expect(page.getByText('Edited tone here')).toBeVisible(); await expect(page.getByRole('button', { name: /Reset to starter/ })).toBeVisible()
  })
  test('no native form controls in the DOM on any new screen', async ({ page }) => {
    for (const r of ['new', 'settings', 'studio', 'project/research?n=crime', 'project/script?n=crime']) { await page.goto(`/#/${r}`); await page.waitForSelector('h1')
      expect(await page.locator('select, input[type=checkbox]:not([aria-hidden=true]), input[type=radio]:not([aria-hidden=true]), input[type=date], input[type=range]').count(), r).toBe(0) }
  })
})

test.describe('loading states always end', () => {
  test.use({ viewport: { width: 390, height: 844 } })
  for (const r of routes) test(`no skeleton or busy region after 3 s: ${slug(r)}`, async ({ page }) => {
    await page.goto(`/#/${r}`); await page.waitForSelector('h1')
    await page.waitForTimeout(3000)
    await expect(page.locator('.skeleton, [aria-busy="true"]'), `still loading on ${r}`).toHaveCount(0)
  })
  test('providers: every provider is listed with an honest quota label, no job needed', async ({ page }) => {
    await page.goto('/#/providers'); await page.waitForSelector('[data-testid="providers-ready"]', { timeout: 3000 })
    for (const name of ['Tavily', 'Gemini', 'Groq gpt-oss-20b', 'Pixabay', 'Wikimedia Commons']) await expect(page.getByText(name).first()).toBeVisible()
    const items = page.locator('[data-testid="providers-ready"] li'); expect(await items.count()).toBeGreaterThan(15)
    for (const li of await items.all()) await expect(li.getByText(/^(Reported|Estimated|Unknown|No quota)$/)).toHaveCount(1)
  })
  test('settings: fonts option changes the body font and persists', async ({ page }) => {
    await page.goto('/#/settings'); await page.waitForSelector('h1')
    await page.getByRole('radio', { name: 'Easy to read' }).click()
    expect(await page.evaluate(() => document.documentElement.dataset.font)).toBe('readable')
    await page.reload(); await page.waitForSelector('h1')
    expect(await page.evaluate(() => document.documentElement.dataset.font)).toBe('readable')
  })
  test('first paint colours come from the saved theme before any script bundle runs', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('rw.theme', 'dark'))
    await page.route('**/assets/*.js', (r) => r.abort()) // JS never loads: the inline CSS alone must paint
    await page.goto('/'); await page.waitForTimeout(500)
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)).toBe('rgb(18, 17, 14)')
    expect(await page.evaluate(() => document.querySelector('meta[name="theme-color"]')?.getAttribute('content'))).toBe('#12110E')
  })
})

test.describe('phase 4: generated script, packaging, approval', () => {
  test.use({ viewport: { width: 390, height: 844 } })
  test('generated draft shows 3 hooks, 3 titles tied to facts, the plan and per-paragraph support; approval survives a refresh; an edit withdraws it', async ({ page }) => {
    await page.goto('/#/project/script?n=business'); await page.waitForSelector('h1')
    await page.getByRole('radio', { name: 'Generated' }).click()
    await expect(page.getByRole('radio', { name: /Start with what the record shows/ })).toHaveCount(3)
    await expect(page.getByRole('radio', { name: /What the record shows|The record, step by step|What happened, from the sources/ })).toHaveCount(3)
    await expect(page.getByText(/Passes\. Backed by F\d+/).first()).toBeVisible(); await page.getByRole('button', { name: /The plan/ }).click(); await expect(page.getByText('Promise.')).toBeVisible()
    for (const w of [320, 390, 430]) { await page.setViewportSize({ width: w, height: 844 }); await page.waitForTimeout(200); expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `overflow at ${w}`).toBeLessThanOrEqual(0) }
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: /Which facts support each paragraph/ }).click(); await expect(page.getByText(/ch 1 · sentence/)).toBeVisible()
    await expect(page.getByText(/Sources differ: .* says \$480,000/).first()).toBeVisible()
    const approve = page.getByRole('button', { name: 'Approve script' }); await expect(approve).toBeEnabled()
    await page.goto('/#/live'); await expect(page.getByText('Needs you')).toHaveCount(1) // script exists, not approved yet
    await page.goto('/#/project/script?n=business'); await page.getByRole('radio', { name: 'Generated' }).click(); await page.getByRole('button', { name: 'Approve script' }).click(); await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible()
    await page.reload(); await page.waitForSelector('h1'); await page.getByRole('radio', { name: 'Generated' }).click(); await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible() // exact same script: still approved
    await page.getByRole('button', { name: 'Edit sentence 3' }).click(); await page.getByLabel('Sentence 3', { exact: true }).fill('A changed sentence.')
    await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0)
  })
  test('the Live checklist shows the approval step as waiting until the script is approved, then done', async ({ page }) => {
    await page.goto('/#/project/script?n=crime'); await page.waitForSelector('h1'); await page.getByRole('radio', { name: 'Clean draft' }).click(); await page.waitForTimeout(400)
    await page.goto('/#/live'); await page.waitForSelector('h1'); await expect(page.getByText('Needs you')).toBeVisible()
    await page.goto('/#/project/script?n=crime'); await page.getByRole('checkbox', { name: /I reviewed how Tobias Wrenfield/ }).click(); await page.getByRole('button', { name: 'Approve script' }).click(); await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible()
    await page.goto('/#/live'); await expect(page.getByText('Needs you')).toHaveCount(0)
  })
})
