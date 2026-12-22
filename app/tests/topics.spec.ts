import { test, expect } from '@playwright/test'
for (const w of [320, 390, 430]) for (const mode of ['light', 'dark'] as const) {
  test(`Find topics @${w} ${mode}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: mode }); await page.setViewportSize({ width: w, height: 800 })
    await page.goto('/#/project/topics'); await page.waitForTimeout(600)
    await expect(page.getByRole('heading', { name: 'Find topics' }).first()).toBeVisible()
    await expect(page.getByRole('note')).toContainText('ranks how well a topic can be sourced'); await expect(page.getByRole('note')).toContainText('does not predict views')
    await expect(page.getByText('vidIQ demand check: off')).toBeVisible()
    const list = page.getByRole('list', { name: 'Candidates' }); expect(await list.getByRole('listitem').count()).toBe(5)
    expect(await page.locator('select, input[type=checkbox]:not([aria-hidden=true]), input[type=radio]:not([aria-hidden=true])').count()).toBe(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no horizontal overflow').toBeLessThanOrEqual(0)
    await page.screenshot({ path: `shots/topics-${w}-${mode}-top.png` })
    await list.scrollIntoViewIfNeeded(); await page.getByRole('button', { name: /What the search found/ }).first().click()
    for (const a of await list.getByRole('listitem').all()) { const bb = await a.boundingBox(); expect(bb!.x + bb!.width, 'card inside the screen').toBeLessThanOrEqual(w + 0.5) }
    await page.getByRole('listitem').first().scrollIntoViewIfNeeded(); await page.screenshot({ path: `shots/topics-${w}-${mode}-cards.png` })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no overflow with the list open').toBeLessThanOrEqual(0)
    // the covered list is editable and tells you when the saved batch is out of date
    await page.getByRole('button', { name: 'Remove MoviePass' }).click(); await expect(page.getByRole('status')).toContainText('differs from this saved batch')
    await page.getByLabel('Add a covered topic').fill('Enron'); await page.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(page.getByRole('list', { name: 'Already covered topics' })).toContainText('Enron'); await expect(page.getByRole('status')).toContainText('now on your covered list')
    await page.getByRole('button', { name: 'Give me 5 more' }).click(); await expect(page.getByText(/npm run topics/)).toBeVisible(); await expect(page.getByText(/vidIQ stays off/)).toBeVisible()
    await page.screenshot({ path: `shots/topics-${w}-${mode}-more.png` }); await page.keyboard.press('Escape')
    await page.getByRole('link', { name: /Research this topic/ }).first().click(); await page.waitForTimeout(300)
    await expect(page.getByLabel('Topic')).toHaveValue(/Enron|Therac|Theranos|WeWork|BlackBerry/)
  })
}
