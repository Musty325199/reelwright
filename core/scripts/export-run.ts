// Exports a saved run for the app: facts table only, page text removed (the app never needs it). 0 provider calls.
//   npx tsx scripts/export-run.ts runs/moviepass7.json ../app/src/data/moviepass.json
import { readFileSync, writeFileSync } from 'node:fs'
const run = JSON.parse(readFileSync(process.argv[2], 'utf8')); const t = run.table
for (const s of t.sources) s.text = ''
writeFileSync(process.argv[3], JSON.stringify({ topic: run.topic, table: t, draft: null }))
console.log('exported', t.facts.length, 'facts,', t.sources.length, 'sources,', t.people.length, 'people')
