// what the thumbnail planner makes of a script without any AI: tsx scripts/try-thumbs.ts <script.txt> [idea] [title]
import { readFileSync } from 'node:fs'
import { parseEdited, planBoard, normalisePack, type FilmInput } from '../src'
const [src, idea, title] = process.argv.slice(2), lines = parseEdited(readFileSync(src, 'utf8'), [], true), input = { idea: idea ?? lines[0].text, format: 'long', style: 'real', truth: 'true' } as FilmInput, story = { titles: title ? [title] : [], hooks: [], cast: [], lines }
const { board } = await planBoard(async () => { throw new Error('no AI here') }, story, input), pack = normalisePack({ titles: title ? [title] : [] }, story, input, board.scenes)
for (const t of pack.thumbs) console.log(JSON.stringify(t))
