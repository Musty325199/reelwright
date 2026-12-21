// Run manually: verifies manifest, icons and service worker from the /reelwright/ subpath, incl. offline reload.
import { webkit } from '@playwright/test'
const base = 'http://localhost:4174/reelwright/'
const b = await webkit.launch(); const ctx = await b.newContext(); const p = await ctx.newPage()
const bad = []; p.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()) })
await p.goto(base); await p.waitForSelector('h1')
const m = await (await p.request.get(base + 'manifest.webmanifest')).json()
for (const i of m.icons) { const r = await p.request.get(new URL(i.src, base + 'manifest.webmanifest').href); console.log('icon', i.src, r.status()) }
const sw = await p.evaluate(async () => { try { const r = await navigator.serviceWorker.ready; return r.scope } catch (e) { return 'no-sw: ' + e } })
console.log('sw scope:', sw, '| manifest scope/start:', m.scope, m.start_url)
await ctx.setOffline(true); await p.reload(); await p.waitForSelector('h1', { timeout: 8000 })
console.log('offline reload OK, title:', await p.textContent('h1'))
console.log('bad responses:', bad.length ? bad : 'none'); await b.close()
