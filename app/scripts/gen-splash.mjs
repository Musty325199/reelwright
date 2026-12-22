// Generates apple-touch-startup-image PNGs (flat paper / ink + app icon) and prints the <link> tags.
// Run from app/: node ../scripts/gen-splash.mjs
import { webkit } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const SIZES = [[440, 956, 3], [430, 932, 3], [428, 926, 3], [414, 896, 3], [414, 896, 2], [393, 852, 3], [390, 844, 3], [375, 812, 3], [375, 667, 2], [402, 874, 3]]
const THEMES = { light: '#F3EFE6', dark: '#12110E' }
const icon = readFileSync('public/icons/icon.svg', 'utf8')
mkdirSync('public/splash', { recursive: true })
const b = await webkit.launch(); const links = []
for (const [w, h, d] of SIZES) for (const [name, bg] of Object.entries(THEMES)) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: d })
  await p.setContent(`<body style="margin:0;background:${bg};display:grid;place-items:center;height:100vh"><div style="width:96px;height:96px;border-radius:22px;overflow:hidden">${icon.replace('<svg ', '<svg width="96" height="96" ')}</div></body>`)
  const file = `splash/${w * d}x${h * d}-${name}.png`; await p.screenshot({ path: `public/${file}` }); await p.close()
  links.push(`    <link rel="apple-touch-startup-image" href="${file}" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${d}) and (orientation: portrait) and (prefers-color-scheme: ${name})" />`)
}
await b.close(); writeFileSync('splash-links.tmp.txt', links.join('\n') + '\n'); console.log(links.length, 'images')
