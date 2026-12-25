// One YouTube search per niche: are channels beating their own normal there right now? Uses no AI.
import { NICHES, findProof, youtube } from '../src'
const get = youtube(process.env.YOUTUBE_API_KEY, fetch)
const own = process.argv.slice(2); for (const n of own.length ? own.map((q) => ({ id: q, queries: [q] })) : NICHES) { let k = 0; const one = async (p: string, q: Record<string, string>) => (p === 'search' && k++ ? { items: [] } : get(p, q)); try { const r = await findProof(one, [n.queries[0]], 'short', new Date()), P = r.proof, small = P.filter((p) => (p.subs ?? 1e9) < 50_000 && p.views >= 100_000), M = P.map((p) => p.views).sort((a, b) => b - a)
  console.log(`NICHE ${n.id} | proven ${P.length} | small channels over 100K: ${small.length} | best ${M[0] ?? 0} | ${P.slice(0, 3).map((p) => `${p.title.slice(0, 60)} [${p.views}, ${p.times}x, ${p.subs} subs]`).join(' ;; ')}`) } catch (e) { console.log(`NICHE ${n.id} | error ${(e as Error).message}`) } }
