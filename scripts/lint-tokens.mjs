// Fails if components hard-code colors or font names. Allowed: tokens.css (generated), SVG fixtures use var().
import fs from 'node:fs'; import path from 'node:path'
const root = new URL('../app/src/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const bad = [/#[0-9a-fA-F]{3,8}\b/, /\brgba?\(/, /\bhsla?\(/, /font-family:\s*(?!\s|var\()/i, /\bfontFamily\s*:/]
let n = 0
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
  const p = path.join(d, e.name)
  if (e.isDirectory()) return walk(p)
  if (!/\.(tsx?|css)$/.test(e.name) || e.name === 'tokens.css') return
  fs.readFileSync(p, 'utf8').split('\n').forEach((l, i) => { if (!l.includes('@fontsource') && bad.some((r) => r.test(l))) { console.log(`${p}:${i + 1}: ${l.trim()}`); n++ } })
})
walk(root); console.log(n ? `${n} violation(s)` : 'tokens clean'); process.exit(n ? 1 : 0)
