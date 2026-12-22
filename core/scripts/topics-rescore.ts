// Re-scores a saved topics batch from its saved search hits: 0 searches, 0 model calls.  npx tsx scripts/topics-rescore.ts runs/topics-<n>.json [--out ../app/src/data/topics-wentdark.json]
import { readFileSync, writeFileSync } from 'node:fs'
import { strengthOf, scoreOf } from '../src'
const saved = JSON.parse(readFileSync(process.argv[2], 'utf8')); const outI = process.argv.indexOf('--out')
const byTitle = new Map(saved.hitsByTopic.map((x: any) => [x.title, x.hits ?? []]))
const cands = saved.run.candidates.map((c: any) => ({ ...c, strength: strengthOf(c.title, byTitle.get(c.title) as any) }))
cands.sort((a: any, b: any) => scoreOf(b.strength) - scoreOf(a.strength)); cands.forEach((c: any, i: number) => { c.id = `T${i + 1}`; c.rank = i + 1 })
saved.run.candidates = cands; delete saved.hitsByTopic; delete saved.raw
for (const c of cands) console.log(c.rank, c.title, `[${c.strength.verdict}]`, c.strength.basis.slice(0, 120))
if (outI > 0) writeFileSync(process.argv[outI + 1], JSON.stringify(saved)); console.log('searches used by this re-score: 0; model calls: 0')
