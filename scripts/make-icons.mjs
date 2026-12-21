// Renders public/icons/icon.svg to PNGs (iOS needs PNG apple-touch-icon). Run from app/: node ../scripts/make-icons.mjs
import { webkit } from '@playwright/test'
import fs from 'node:fs'
const svg = fs.readFileSync('public/icons/icon.svg', 'utf8')
const b = await webkit.launch(); 
for (const [name, size, pad] of [['apple-touch-icon.png', 180, 0], ['icon-192.png', 192, 0], ['icon-512.png', 512, 0], ['maskable-512.png', 512, 0.12]]) {
  const p = await b.newPage({ viewport: { width: size, height: size } })
  const inner = size * (1 - pad * 2)
  await p.setContent(`<body style="margin:0;background:#16140F;display:grid;place-items:center;height:100vh"><div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div></body>`)
  await p.screenshot({ path: `public/icons/${name}` }); await p.close()
}
await b.close(); console.log('icons ok')
