// a script with its pictures turned into the folder py/assets.py works on, without any AI: tsx scripts/pictures-only.ts <script.txt> <folder>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { parseEdited, planBoard, spokenOnly, type FilmInput } from '../src'
const [src, out] = process.argv.slice(2), lines = parseEdited(readFileSync(src, 'utf8'), [], true), input = { idea: lines[0].text, format: 'long', style: 'real', truth: 'true' } as FilmInput
const { board } = await planBoard(async () => { throw new Error('no AI here') }, { titles: [], hooks: [], cast: [], lines }, input), at: { i: number; who: string; text: string; start: number; end: number }[] = []; let t = 0
for (const [i, l] of lines.entries()) { const d = spokenOnly(l.text).split(/\s+/).length / 2.7; at.push({ i, who: 'N', text: l.text, start: t, end: t + d }); t += d + 0.12 }
mkdirSync(out, { recursive: true }); const w = (f: string, x: unknown) => writeFileSync(`${out}/${f}.json`, JSON.stringify(x))
w('storyboard', board); w('script', { lines: lines.map((l) => ({ who: 'N', text: l.text })) }); w('lines', { duration: t, lines: at }); w('words', at.flatMap((l) => l.text.split(' ').map((q, k, a) => ({ w: q, line: l.i, s: l.start + (l.end - l.start) * k / a.length, e: l.start + (l.end - l.start) * (k + 1) / a.length })))); console.log(board.scenes.filter((s) => s.image).length, 'pictures wanted')
