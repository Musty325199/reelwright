/** Renders one frame of every card kind (short format) for design review. npx tsx scripts/cards-demo.ts <outdir> [short|long] */
import { mkdirSync, writeFileSync, readdirSync, readFileSync, copyFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { buildCard, FORMATS, type CardSpec, type RenderFormat } from '../src'
const out = resolve(process.argv[2] ?? 'cards-out'); const fmt = (process.argv[3] ?? 'short') as RenderFormat; const { width: W, height: H } = FORMATS[fmt]
mkdirSync(join(out, 'fonts'), { recursive: true }); for (const f of readdirSync(resolve('../render/fonts'))) if (f.endsWith('.ttf')) copyFileSync(resolve('../render/fonts', f), join(out, 'fonts', f))
const specs: CardSpec[] = [
  { card: 'title', text: 'The Antwerp diamond heist', kicker: 'chapter one' },
  { card: 'document', text: 'Court judgment, Antwerp appeal', kicker: 'document', source: 'Source: example.org', no: 3 },
  { card: 'quote', text: 'The vault was never forced. Somebody simply walked in with a key.', source: '— example.org' },
  { card: 'counter', text: '$2.1 million', kicker: 'by the numbers', label: 'was the value reported for the stolen item' },
  { card: 'timeline', text: 'The theft was discovered on a Monday morning.', kicker: 'timeline', years: ['2001', '2003', '2005'] },
  { card: 'place', text: 'Antwerp, Belgium', kicker: 'location' },
  { card: 'drawn', text: 'harbour', label: 'harbour · pier', variant: 0 }, { card: 'drawn', text: 'decision', label: 'decision', variant: 1 }, { card: 'drawn', text: 'collapse', label: 'collapse', variant: 2 },
  { card: 'clip_slot', text: '' }, { card: 'photo_slot', text: '' },
]
specs.forEach((s, i) => { const art = buildCard(s, fmt, 3); writeFileSync(join(out, `c${i}.ass`), art.ass)
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `color=c=${art.bg === 'ink' ? '0x16140F' : '0xF3EFE6'}:s=${W}x${H}:r=30:d=3`, '-vf', `format=yuv420p,noise=alls=${art.grain}:allf=t,vignette=PI/6,subtitles=c${i}.ass:fontsdir=fonts`, '-ss', '1.6', '-frames:v', '1', `card_${i}_${s.card}${s.variant != null ? s.variant : ''}.png`], { cwd: out, encoding: 'utf-8' }); if (r.status !== 0) console.log(s.card, r.stderr.slice(-300)) })
void readFileSync; console.log('done', out)
