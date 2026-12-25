// Objects: Microsoft Fluent Emoji (MIT) in objects.json, drawn as stickers with a white edge. load() is called once with every name a storyboard uses.
import { ctx } from './lib.js'; const RAW = {}, ST = {};
const S = 420, P = 26;
export async function loadObjects(J) {
  const names = new Set(); for (const s of J.scenes) { if (s.card?.type === 'object') names.add(s.card.name); for (const f of s.show || []) if (f.type === 'object') names.add(f.name); for (const p of s.people || []) if (p.hold) names.add(p.hold); for (const q of s.things || []) names.add(q.name); }
  for (const t of J.thumbs || []) for (const n of [t.object, t.object2, ...(t.objects || [])]) if (n) names.add(n);
  if (!names.size) return; const O = await (await fetch('objects.json')).json();
  for (const n of names) { if (!O[n]) continue; const im = new Image(); im.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${S}" height="${S}" viewBox="0 0 32 32">${O[n]}</svg>`); await im.decode(); const c = document.createElement('canvas'); c.width = c.height = S; c.getContext('2d').drawImage(im, 0, 0, S, S); RAW[n] = c;
    const m = document.createElement('canvas'); m.width = m.height = S; const g = m.getContext('2d'); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); const t = document.createElement('canvas'); t.width = t.height = S + 2 * P; const h = t.getContext('2d'); for (let k = 0; k < 24; k++) h.drawImage(m, P + Math.cos(k * Math.PI / 12) * 17, P + Math.sin(k * Math.PI / 12) * 17); h.drawImage(c, P, P); ST[n] = t; }
}
export const hasObject = (n) => !!RAW[n]; export const objectCanvas = (n) => RAW[n];
/** centred at x, y; size = height on screen */
export function sticker(n, x, y, size, k = 1, rot = 0) { const t = ST[n]; if (!t || k <= 0) return; ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(size * k / S, size * k / S); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 14; ctx.drawImage(t, -t.width / 2, -t.height / 2); ctx.restore(); }
/** in a hand, without the white edge: outlined in ink so it belongs to the drawing */
const INKED = {}; export function inked(n) { if (INKED[n]) return INKED[n]; const c = RAW[n], m = document.createElement('canvas'); m.width = m.height = S; const g = m.getContext('2d'); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#1D1E29'; g.fillRect(0, 0, S, S); const t = document.createElement('canvas'); t.width = t.height = S + 2 * P; const h = t.getContext('2d'); for (let k = 0; k < 24; k++) h.drawImage(m, P + Math.cos(k * Math.PI / 12) * 15, P + Math.sin(k * Math.PI / 12) * 15); h.drawImage(c, P, P); return (INKED[n] = t); }
export const heldObject = (n) => (x, y) => { const t = inked(n), z = 132; ctx.drawImage(t, x - z / 2 + 6, y - z + 34, z, z); };
