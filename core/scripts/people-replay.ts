// Offline: re-resolve the people of a saved run with the current rules. 0 provider calls.  npx tsx scripts/people-replay.ts runs/moviepass2.json
import { readFileSync } from 'node:fs'
import { resolvePeople } from '../src'
const r = JSON.parse(readFileSync(process.argv[2], 'utf8')); const t = r.table
const mentions = t.people.map((p: any) => ({ name: p.name, role: p.role, quote: p.quote, src: t.sources.find((s: any) => s.id === p.sourceId) })).filter((m: any) => m.src)
const out = resolvePeople(mentions, t.sources.filter((s: any) => !s.loose), t.facts)
console.log(`before: ${t.people.length} entries; after: ${out.people.length} people, ${out.excluded.length} excluded`)
for (const p of out.people) { console.log(`\n${p.name}${p.aliases?.length ? `  (also: ${p.aliases.join(', ')})` : ''}  |  ${p.role}\n  status: ${p.legalStatus} - ${p.statusText}\n  source: ${p.sourceId} ${p.sourceUrl}\n  quote: "${p.quote.slice(0, 200)}"`); for (const h of (p.history ?? []).slice(0, 4)) console.log(`   · ${h.kind} [${h.tier}] ${h.sourceId} ${h.date ?? 'no date'}: ${h.sentence.slice(0, 110)}`) }
console.log('\nexcluded:'); for (const e of out.excluded) console.log(` - ${e.name}: ${e.reason}`)
