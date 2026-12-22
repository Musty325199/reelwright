/** Contact sheet for a finished render: one row per scene (frame, sentence, visual, source + licence, why, weak flags). npx tsx scripts/contact.ts ../jobs/test20/out */
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { spawnSync } from 'node:child_process'
const out = resolve(process.argv[2] ?? ''); const ch = JSON.parse(readFileSync(join(out, 'choices.json'), 'utf8')) as any[]
const th = join(out, 'thumbs'); mkdirSync(th, { recursive: true })
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
const rows = ch.map((c, i) => {
  const t = ((c.start + c.end) / 2).toFixed(2); spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-ss', t, '-i', join(out, 'video.mp4'), '-frames:v', '1', '-vf', 'scale=270:-1', join(th, `s${i}.png`)])
  const a = c.asset; const weak = c.weak ? `<p class="weak">Weak: ${esc(c.weak)}</p>` : ''
  const src = a ? `${esc(a.id)} · ${esc(a.license)}${a.creator ? ' · ' + esc(a.creator) : ''}<br><small>file title/tags: ${esc(a.title)}${a.tags?.length ? ' [' + esc(a.tags.join(', ')) + ']' : ''}</small>` : '<i>none (card or your clip)</i>'
  const rej = c.rejected?.length ? `<small class="rej">Rejected before this: ${c.rejected.map((r: any) => `“${esc(r.title)}” (${esc(r.reason)})`).join('; ')}</small>` : ''
  return `<tr><td><img src="data:image/png;base64,${readFileSync(join(th, `s${i}.png`)).toString('base64')}" width="135"></td><td><b>${c.start}–${c.end}s</b><br>${esc(c.text)}</td><td><b>${esc(c.visual)}</b>${c.move ? `<br><small>move: ${c.move}</small>` : ''}</td><td>${src}</td><td>${esc(c.why)}${weak}${rej}</td></tr>`
}).join('\n')
writeFileSync(join(out, 'contact.html'), `<!doctype html><meta charset="utf-8"><style>body{font:14px system-ui;margin:16px;background:#fff;color:#111}table{border-collapse:collapse;width:1180px}td,th{border:1px solid #ccc;padding:6px;vertical-align:top;text-align:left}th{background:#eee}small{color:#444}.weak{color:#a40;margin:4px 0 0;font-weight:600}.rej{display:block;margin-top:4px;color:#666}</style><h2>Contact sheet of THIS render: ${esc(out.split(/[\\/]/).slice(-2)[0])}</h2><p>Built from this run's own choices.json and frames of its video.mp4.</p><table><tr><th>Frame</th><th>Sentence</th><th>Visual</th><th>Source and licence</th><th>Why</th></tr>${rows}</table>`)
rmSync(th, { recursive: true, force: true })
console.log('wrote', join(out, 'contact.html'))
