import { test } from '@playwright/test'
// viewport-sized frames (what the phone actually shows) for review; not assertions
for (const w of [320, 390, 430]) for (const mode of ['light', 'dark'] as const) for (const [name, route] of [['research', '/#/project/research?n=antwerp'], ['script', '/#/project/script?n=antwerp']]) {
  test(`frame ${name} ${w} ${mode}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: mode }); await page.setViewportSize({ width: w, height: 800 }); await page.goto(route); await page.waitForSelector('.summary'); await page.waitForTimeout(500)
    await page.screenshot({ path: `shots/frame-${name}-${w}-${mode}-top.png` })
    await page.evaluate(() => window.scrollTo(0, 900)); await page.waitForTimeout(300)
    await page.screenshot({ path: `shots/frame-${name}-${w}-${mode}-scrolled.png` })
  })
}
