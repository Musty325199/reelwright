// Offline: why were claims rejected for "quote does not appear"? Classifies each rejected quote from the saved raw model answers. 0 provider calls.
import { readFileSync } from 'node:fs'
import { includesLiteral, norm } from '../src'
const run = JSON.parse(readFileSync(process.argv[2], 'utf8')); const t = run.table
const pages: Record<string, string> = Object.fromEntries(t.sources.map((s: any) => [s.url, s.text]))
const cls: Record<string, number> = {}; const ex: Record<string, string[]> = {}
const flat = (s: string) => norm(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
for (const r of run.raw ?? []) { if (!r.ok) continue; const url = String(r.key).replace(/^claims:/, ''); const text = pages[url]; if (!text) continue
  let out: any; try { out = JSON.parse(String(r.text).replace(/^```(?:json)?\s*|\s*```$/g, '')) } catch { continue }
  for (const c of out?.claims ?? []) { if (includesLiteral(text, c.quote)) continue
    const q = String(c.quote); let k: string
    const frags = q.split(/\s*(?:\.\.\.|…|\[\.\.\.\]|\[…\])\s*/).filter((f) => f.trim().length > 12)
    if (frags.length > 1 && frags.every((f) => includesLiteral(text, f))) k = 'ellipsis: every fragment IS literal (model joined two pieces)'
    else if (flat(text).includes(flat(q))) k = 'punctuation/markup only differs (letters and numbers identical in order)'
    else if (text.length > 30000 && !text.includes(q.slice(0, 25))) k = 'quote starts outside the part of the page sent to the model or not on the page'
    else { const w = flat(q).split(' '); const ft = flat(text); let best = 0; for (let i = 0; i + 4 <= w.length; i++) if (ft.includes(w.slice(i, i + 4).join(' '))) best++; k = best / Math.max(1, w.length - 3) > 0.5 ? 'paraphrase: most 4-word runs are on the page, wording rearranged' : 'not on the page (invented or from a different page)' }
    cls[k] = (cls[k] ?? 0) + 1; (ex[k] ??= []).push(`${url.slice(8, 50)} | ${q.slice(0, 110)}`) } }
console.log(cls); for (const k of Object.keys(ex)) { console.log('\n' + k); for (const e of ex[k].slice(0, 3)) console.log('  ' + e) }
