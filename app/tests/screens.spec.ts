import { test, expect, type Page } from '@playwright/test'
test.use({ viewport: { width: 390, height: 844 } })
const JARGON = /\b(origin|origins|fixture|unverified|single_source|low_quality)\b/i
const boxes = (page: Page) => page.evaluate(() => { const r = (s: string) => document.querySelector(s)?.getBoundingClientRect(); return { bar: r('.action-bar'), tab: r('[data-testid="tabbar"]') } })

test.describe('Research screen, plain language', () => {
  for (const n of ['antwerp', 'business', 'crime']) test(`${n}: one-screen summary first, details collapsed, no internal words`, async ({ page }) => {
    await page.goto(`/#/project/research?n=${n}`); await page.waitForSelector('h1'); await page.locator('.summary').waitFor()
    const sum = page.locator('.summary'); await expect(sum.getByRole('heading')).toHaveText(/Ready for the script|Needs your attention/); await expect(sum).toContainText(/backed by two or more sources/)
    const top = await sum.boundingBox(); expect(top!.y + top!.height, 'summary ends within the first screen').toBeLessThan(844)
    for (const d of ['What the labels mean', 'Where sources disagree', 'People named', 'Pages read']) { const b = page.getByRole('button', { name: new RegExp(d) }); if (await b.count()) await expect(b, `${d} collapsed`).toHaveAttribute('aria-expanded', 'false') }
    expect(await page.locator('main').innerText()).not.toMatch(JARGON)
  })
  test('filter chips narrow the facts; the legend explains the four labels', async ({ page }) => {
    await page.goto('/#/project/research?n=antwerp'); await page.locator('.summary').waitFor()
    const all = await page.getByRole('article').count(); expect(all).toBeGreaterThan(0); expect(all).toBeLessThanOrEqual(10)
    await page.getByRole('radio', { name: /^Confirmed, \d+/ }).click(); const n = await page.getByRole('article').count(); expect(n).toBeGreaterThan(0)
    for (const a of await page.getByRole('article').all()) await expect(a).toContainText(/Confirmed/)
    await page.getByRole('radio', { name: /^Disagree, \d+/ }).click(); for (const a of await page.getByRole('article').all()) await expect(a).toContainText(/Sources disagree/)
    await page.getByRole('button', { name: /What the labels mean/ }).click(); for (const w of ['Confirmed', 'One source', 'Disagree', 'Not usable']) await expect(page.getByRole('note', { name: 'What the labels mean' })).toContainText(w)
  })
})

test.describe('Script screen', () => {
  test('antwerp: real hook and title options with a reason each; sticky approve bar sits above the tab bar; ONE approved state with Undo', async ({ page }) => {
    await page.goto('/#/project/script?n=antwerp'); await page.locator('.summary').waitFor()
    await expect(page.getByRole('radio', { name: /Antwerp diamond heist took place during the weekend|Over the weekend of February 15-16|Reported by Wikipedia, Leonardo/ }).first()).toBeVisible()
    expect(await page.getByRole('radiogroup', { name: /Opening hook/ }).getByRole('radio').count()).toBe(3); expect(await page.getByRole('radiogroup', { name: /Title/ }).getByRole('radio').count()).toBe(3)
    for (const g of ['Opening hook', 'Title']) for (const r of await page.getByRole('radiogroup', { name: new RegExp(g) }).getByRole('radio').all()) await expect(r).toContainText(/Passes|Fails/)
    const b = await boxes(page); expect(b.bar!.bottom, 'approve bar above the tab bar').toBeLessThanOrEqual(b.tab!.top + 1)
    expect(await page.locator('main').innerText()).not.toMatch(JARGON)
    await page.getByRole('button', { name: 'Approve script' }).click()
    await expect(page.getByText('Approved', { exact: true })).toHaveCount(1); await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible(); await expect(page.locator('.summary')).toHaveCount(0)
    await page.screenshot({ path: 'shots/script-antwerp-approved.png' })
    await page.getByRole('button', { name: 'Undo' }).click(); await expect(page.getByRole('button', { name: 'Approve script' })).toBeVisible(); await expect(page.getByText('Approved', { exact: true })).toHaveCount(0)
  })
  test('antwerp script: no website named except Wikipedia; no social media anywhere', async ({ page }) => {
    await page.goto('/#/project/script?n=antwerp'); await page.locator('.summary').waitFor()
    const text = await page.getByRole('list', { name: 'Script sentences' }).innerText()
    expect(text).not.toMatch(/\b[a-z0-9-]+\.(com|net|org|ca|co\.uk|be|io)\b/i); expect(text).not.toMatch(/facebook|instagram|twitter|tiktok/i)
  })
})

test('sticky approve bar stays above the visible bottom while scrolling', async ({ page }) => {
  await page.goto('/#/project/script?n=antwerp'); await page.locator('.summary').waitFor()
  const max = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)
  for (const y of [0, max / 2, max, 0]) { await page.evaluate((v) => window.scrollTo(0, v), y); await page.waitForTimeout(120); const b = await boxes(page); expect(b.bar!.bottom, `scrollY ${Math.round(y)}`).toBeLessThanOrEqual(b.tab!.top + 1) }
})
