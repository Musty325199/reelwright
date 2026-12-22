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
