import { test, expect } from '@playwright/test'
const routes = ['', 'new', 'live', 'packages', 'studio', 'providers', 'settings', 'offline', 'about', 'dev/checklist']
for (const w of [320, 390, 430]) for (const mode of ['light', 'dark']) for (const r of routes) {
  test(`${r || 'projects'} @${w} ${mode}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: mode as 'light' | 'dark' })
    await page.setViewportSize({ width: w, height: 800 })
    await page.goto(`/#/${r}`)
    await page.waitForSelector('h1')
    // no horizontal overflow, tab bar visible
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
    // touch targets in nav >= 44
    for (const a of await page.getByRole('navigation', { name: 'Main' }).getByRole('link').all()) { const b = await a.boundingBox(); expect(b!.height).toBeGreaterThanOrEqual(44) }
    await page.screenshot({ path: `shots/${r.replace('/', '_') || 'projects'}-${w}-${mode}.png` })
  })
}
