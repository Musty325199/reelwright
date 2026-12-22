import { test, expect } from '@playwright/test'
for (const w of [320, 390, 430]) for (const mode of ['light', 'dark'] as const) {
  test(`MoviePass saved run @${w} ${mode}: facts, people with exact status wording`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: mode }); await page.setViewportSize({ width: w, height: 800 })
    await page.goto('/#/project/research?n=moviepass'); await page.waitForTimeout(600)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no horizontal overflow').toBeLessThanOrEqual(0)
    await expect(page.getByText('Research only: no script has been written')).toBeVisible()
    await page.screenshot({ path: `shots/moviepass-${w}-${mode}-top.png` })
    await page.getByRole('button', { name: /People named/ }).click()
    await expect(page.getByText('Pleaded guilty (September 16, 2024); no sentence stated on the pages read').first()).toBeVisible()
    await expect(page.getByText(/Also written: .*Mitch Lowe/)).toBeVisible()
    expect(await page.locator('select, input[type=checkbox]:not([aria-hidden=true]), input[type=radio]:not([aria-hidden=true])').count()).toBe(0)
    await page.getByText('J. Mitchell Lowe').first().scrollIntoViewIfNeeded(); await page.screenshot({ path: `shots/moviepass-${w}-${mode}-people.png` })
    await page.goto('/#/project/script?n=moviepass'); await page.waitForTimeout(500); await expect(page.getByText(/No script has been written/)).toBeVisible()
  })
}
for (const w of [320, 390, 430]) for (const mode of ['light', 'dark'] as const) {
  test(`MoviePass "Official document" status and filter @${w} ${mode}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: mode }); await page.setViewportSize({ width: w, height: 800 })
    await page.goto('/#/project/research?n=moviepass'); await page.waitForTimeout(600)
    await expect(page.getByRole('region', { name: 'Summary' })).toContainText('stated in an official document')
    const chip = page.getByRole('radiogroup', { name: 'Filter facts' }).getByRole('radio', { name: /^Official document, \d+/ }); await chip.scrollIntoViewIfNeeded()
    await chip.click(); await page.waitForTimeout(300)
    const list = page.getByRole('list', { name: 'Official document facts' }); await expect(list).toBeVisible()
    expect(await list.locator('article').count()).toBeGreaterThan(0)
    for (const a of await list.locator('article').all()) await expect(a.locator('.chip-doc')).toHaveCount(1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no horizontal overflow').toBeLessThanOrEqual(0)
    await list.locator('article').first().getByRole('button', { name: 'Show the evidence' }).click()
    await expect(list.locator('article').first()).toContainText(/From (the|an) /)
    for (const a of await list.locator('article').all()) { const bb = await a.boundingBox(); expect(bb!.x + bb!.width, 'card stays inside the screen').toBeLessThanOrEqual(w + 0.5) }
    await list.scrollIntoViewIfNeeded(); await page.screenshot({ path: `shots/primarydoc-${w}-${mode}.png` })
  })
}
for (const w of [320, 390, 430]) for (const mode of ['light', 'dark'] as const) {
  test(`MoviePass metadata hidden by default, wording shown, reason shown @${w} ${mode}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: mode }); await page.setViewportSize({ width: w, height: 800 })
    await page.goto('/#/project/research?n=moviepass'); await page.waitForTimeout(600)
    await expect(page.getByRole('region', { name: 'Summary' })).toContainText(/plus \d+ metadata/)
    await expect(page.getByRole('list', { name: 'Metadata facts' })).toHaveCount(0)
    await expect(page.getByText('The litigation release was issued on January 2, 2025.')).toHaveCount(0)
    const sw = page.getByRole('switch', { name: /Show metadata/ }); await sw.scrollIntoViewIfNeeded(); await sw.click()
    const meta = page.getByRole('list', { name: 'Metadata facts' }); await expect(meta).toBeVisible()
    await expect(meta.getByText('The litigation release was issued on January 2, 2025.')).toBeVisible()
    for (const a of await meta.locator('article').all()) await expect(a.getByText('Metadata', { exact: true })).toBeVisible()
    await meta.scrollIntoViewIfNeeded(); await page.screenshot({ path: `shots/metadata-${w}-${mode}.png` })
    await sw.click()
    const chip = page.getByRole('radiogroup', { name: 'Filter facts' }).getByRole('radio', { name: /^Official document, \d+/ }); await chip.scrollIntoViewIfNeeded(); await chip.click(); await page.waitForTimeout(250)
    const list = page.getByRole('list', { name: 'Official document facts' })
    const more = async (loc: import('@playwright/test').Locator) => { for (let i = 0; i < 6 && (await loc.count()) === 0; i++) await page.getByRole('button', { name: /^Show \d+ more/ }).click() }
    const card = list.locator('article', { hasText: 'The company acquired the Moviefone brand' }); await more(card); await card.getByRole('button', { name: 'Show the evidence' }).click()
    await expect(card).toContainText("How the script says it: according to Helios's own SEC filing")
    await expect(card).toContainText("Company's own filing")
    const ag = list.locator('article', { hasText: 'FTC gave final approval' }); await more(ag); await ag.getByRole('button', { name: 'Show the evidence' }).click(); await expect(ag).toContainText('Allegation'); await expect(ag).toContainText('the FTC alleged')
    const ctl = list.locator('article', { hasText: 'pled guilty' }); await more(ctl); const ct = ctl.first(); await ct.getByRole('button', { name: 'Show the evidence' }).click(); await expect(ct).toContainText('Court outcome'); await expect(ct).toContainText('state it plainly with the date')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no horizontal overflow').toBeLessThanOrEqual(0)
    await card.scrollIntoViewIfNeeded(); await page.screenshot({ path: `shots/docwording-${w}-${mode}.png` })
    await page.getByRole('radiogroup', { name: 'Filter facts' }).getByRole('radio', { name: /^One source, \d+/ }).click(); await page.waitForTimeout(250)
    const one = page.getByRole('list', { name: 'One source facts' }).locator('article', { hasText: 'acquired more than 90 percent of MoviePass' }); await more(one); await one.getByRole('button', { name: 'Show the evidence' }).click()
    await expect(one).toContainText('subject not in quote')
    await one.scrollIntoViewIfNeeded(); await page.screenshot({ path: `shots/notofficial-${w}-${mode}.png` })
  })
}
