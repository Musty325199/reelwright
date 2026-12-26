// Puts the video engine beside the app, so a phone or laptop can make a video itself. Not stored offline: it is loaded when a video is made.
import { cpSync, mkdirSync, rmSync } from 'node:fs'; import { fileURLToPath } from 'node:url'
const R = fileURLToPath(new URL('..', import.meta.url)), to = `${R}app/dist/film`; rmSync(to, { recursive: true, force: true }); mkdirSync(to, { recursive: true })
for (const f of ['maker.html', 'src', 'vendor', 'fonts', 'body', 'land.json', 'objects.json']) cpSync(`${R}film/web/${f}`, `${to}/${f}`, { recursive: true }); rmSync(`${R}app/dist/sounds`, { recursive: true, force: true }); cpSync(`${R}film/sounds`, `${R}app/dist/sounds`, { recursive: true }); console.log('video engine copied')
