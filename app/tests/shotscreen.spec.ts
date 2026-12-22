import { test, expect } from '@playwright/test'
for (const w of [320, 390, 430]) for (const mode of ['light', 'dark'] as const) {
  test(`shot review @${w} ${mode}: layout, swap, lock, export`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: mode }); await page.setViewportSize({ width: w, height: 800 })
    await page.goto('/#/project/shots'); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('.summary'); await page.waitForTimeout(500)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no horizontal overflow').toBeLessThanOrEqual(0)
    expect(await page.locator('select, input[type=checkbox]:not([aria-hidden=true]), input[type=radio]:not([aria-hidden=true])').count()).toBe(0)
    await expect(page.getByRole('status', { name: 'Shot review summary' })).toContainText('0 of 6 shots confirmed')
    await page.screenshot({ path: `shots/shots-${w}-${mode}-top.png` })
    for (const b of await page.locator('.shot-actions .btn').all()) { const bb = await b.boundingBox(); expect(bb!.height).toBeGreaterThanOrEqual(44) }
    // swap: at most 3 passing options plus the drawn card and my upload
    await page.getByRole('button', { name: 'Swap' }).nth(1).click()
    const dlg = page.getByRole('dialog'); await expect(dlg).toBeVisible(); await expect(dlg.getByText('Use a drawn card')).toBeVisible(); await expect(dlg.getByText('Use my upload')).toBeVisible()
    expect(await dlg.locator('.shot-opt').count()).toBeLessThanOrEqual(5)
    await page.screenshot({ path: `shots/shots-${w}-${mode}-swap.png` })
    await dlg.getByText('Use a drawn card').click(); await expect(dlg).toHaveCount(0)
    await expect(page.getByText('Drawn scene').first()).toBeVisible()
    // lock one, then all; the bar stays above the tab bar
    await page.getByRole('button', { name: 'Lock', exact: true }).first().click(); await expect(page.getByRole('status', { name: 'Shot review summary' })).toContainText('1 of 6')
    const bar = await page.locator('.action-bar').boundingBox(); const tab = await page.getByTestId('tabbar').boundingBox(); expect(bar!.y + bar!.height).toBeLessThanOrEqual(tab!.y + 1)
    await page.getByRole('button', { name: /Lock all 5 remaining/ }).click(); await expect(page.getByRole('status', { name: 'Shot review summary' })).toContainText('All shots confirmed')
    await expect(page.getByRole('button', { name: 'Export confirmed shots.json' })).toBeVisible()
    await page.evaluate(() => window.scrollTo(0, 99999)); await page.waitForTimeout(300); await page.screenshot({ path: `shots/shots-${w}-${mode}-locked.png` })
  })
}
