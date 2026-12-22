// Offline: near-duplicate merge on a saved run. 0 provider calls.  npx tsx scripts/merge-replay.ts runs/moviepass2.json
import { readFileSync } from 'node:fs'
import { mergeNearDuplicates, nearDuplicate } from '../src'
const t = JSON.parse(readFileSync(process.argv[2], 'utf8')).table
const stat = (fs: any[]) => { const c: Record<string, number> = {}; for (const f of fs) c[f.status] = (c[f.status] ?? 0) + 1; return JSON.stringify(c) }
const status = (f: any) => { if (f.status === 'unverified' && f.support.every((s: any) => !s.counts)) return 'unverified'; const g = new Set(f.support.filter((s: any) => s.counts).map((s: any) => s.group)); return g.size >= 2 ? 'confirmed' : g.size === 1 ? 'single_source' : 'unverified' }
const before = t.facts.map((f: any) => ({ ...f, support: f.support.map((s: any) => ({ ...s })) }))
const facts = t.facts.map((f: any) => ({ ...f, support: f.support.map((s: any) => ({ ...s })) }))
console.log('before:', before.length, 'facts', stat(before))
const { merged } = mergeNearDuplicates(facts); for (const f of facts) if (f.mergedFrom && f.status !== 'disputed') f.status = status(f) // only merged facts are re-judged; disputes and every other status stay as recorded
console.log('after: ', facts.length, 'facts', stat(facts), `(${merged.length} merged)  disputed stays ${facts.filter((f: any) => f.status === 'disputed').length}`)
console.log('\nMERGED PAIRS'); for (const m of merged.slice(0, 12)) console.log(`+ ${m.survivor.slice(0, 120)}\n  ${m.absorbed.slice(0, 120)}\n  -> ${m.why}`)
console.log('\nCLOSE BUT NOT MERGED (share a name and wording, still different facts)'); const out: string[] = []; const used = new Set<number>()
const words = (x: string) => new Set(x.toLowerCase().match(/[a-z]{5,}/g))
for (let i = 0; i < before.length && out.length < 6; i++) for (let j = i + 1; j < before.length && out.length < 6; j++) { if (used.has(i) || used.has(j)) continue; const r = nearDuplicate(before[i].claim, before[j].claim); const A = words(before[i].claim), B = words(before[j].claim); const sh = [...A].filter((x) => B.has(x)).length; if (!r.merge && sh >= 3) { used.add(i); used.add(j); out.push(`- ${before[i].claim.slice(0, 120)}\n  ${before[j].claim.slice(0, 120)}\n  -> kept apart: ${r.why}`) } }
console.log(out.join('\n'))
