// Fails if app code uses browser-default form controls outside components/controls.tsx.
// Allowed there: restyled <input>/<textarea> (real elements for iOS keyboard, paste, autofill) and a hidden file input.
import fs from 'node:fs'; import path from 'node:path'
const root = new URL('../app/src/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const bad = [
  [/<select\b/i, 'native <select>: use <Picker>'], [/<datalist\b/i, 'native <datalist>'], [/<option\b/i, 'native <option>'],
  [/type\s*=\s*["'{`]*(checkbox|radio|range|date|datetime-local|time|month|week|color)\b/i, 'native checkbox/radio/range/date/color: use Checkbox, RadioCards, Segmented, Toggle'],
  [/type\s*=\s*["'{`]*file\b/i, 'raw file input: use <FileButton>'], [/<input\b(?![^>]*\bclassName=)/i, '<input> without a className (must use .field via <TextField>)'],
]
let n = 0
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
  const p = path.join(d, e.name); if (e.isDirectory()) return walk(p)
  if (!/\.tsx?$/.test(e.name) || e.name === 'controls.tsx') return
  fs.readFileSync(p, 'utf8').split('\n').forEach((l, i) => { for (const [r, why] of bad) if (r.test(l)) { console.log(`${p}:${i + 1}: ${why}\n    ${l.trim()}`); n++ } })
})
walk(root); console.log(n ? `${n} native control(s) found` : 'controls clean'); process.exit(n ? 1 : 0)
