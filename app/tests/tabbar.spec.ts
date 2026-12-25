import { test, expect, type Page } from '@playwright/test'
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

const barBottom = (page: Page) => page.evaluate(() => { const r = document.querySelector('[data-testid="tabbar"]')!.getBoundingClientRect(); const v = window.visualViewport!; return { bar: r.bottom, visible: v.offsetTop + v.height } })

for (const [name, route] of [['research', '/#/project/research?n=crime'], ['script', '/#/project/script?n=crime'], ['research-antwerp', '/#/project/research?n=antwerp'], ['script-antwerp', '/#/project/script?n=antwerp']] as const) for (const mode of ['light', 'dark'] as const) {
  test(`tab bar stays at the bottom of the visual viewport while scrolling: ${name} ${mode}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: mode }); await page.goto(route); await page.waitForSelector('h1'); await page.waitForTimeout(800)
    const max = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight); expect(max, 'page must be scrollable for this test').toBeGreaterThan(300)
    let i = 0
    for (const y of [0, max * 0.3, max, max * 0.5, 0, max]) {
      await page.evaluate((v) => window.scrollTo(0, v), y); await page.waitForTimeout(150)
      const { bar, visible } = await barBottom(page); expect(Math.abs(bar - visible), `bar bottom ${bar} vs visible bottom ${visible} at scrollY ${Math.round(y)}`).toBeLessThanOrEqual(1)
      if (i++ % 2 === 0) await page.screenshot({ path: `shots/tabbar-${name}-${mode}-${i}.png` })
    }
    // last content must be reachable above the bar
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(150)
    const gap = await page.evaluate(() => { const bar = document.querySelector('[data-testid="tabbar"]')!.getBoundingClientRect().top; const els = [...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().height > 0); const low = Math.max(...els.map((e) => e.getBoundingClientRect().bottom)); return bar - low })
    expect(gap, 'nothing hidden behind the bar').toBeGreaterThanOrEqual(-1)
  })
}

test('an old screen height from the browser never moves the bar (Chrome on iPhone after the keyboard closes)', async ({ page }) => {
  await page.goto('/#/project/research?n=crime'); await page.waitForSelector('h1'); await page.waitForTimeout(600)
  for (const h of [330, 760, 844]) {
    await page.evaluate((hh) => { Object.defineProperty(window.visualViewport!, 'height', { configurable: true, get: () => hh }); window.visualViewport!.dispatchEvent(new Event('resize')); window.scrollBy(0, 120) }, h); await page.waitForTimeout(100)
    expect(await page.evaluate(() => innerHeight - document.querySelector('[data-testid="tabbar"]')!.getBoundingClientRect().bottom)).toBeLessThanOrEqual(1)
  }
})
