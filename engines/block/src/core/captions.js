// Captions v2 (signature style): bold condensed caps, 1-3 word chunks, the word being spoken lights up and pops,
// *emphasis* words (script line "emph": ["word"]) glow hot red and punch bigger. Pop-in with overshoot + tiny tilt.
// Safe area for 1080x1920: centred at x=490 (right rail clear), y=1290 (65%), well above the bottom UI zone.
import { ctx, clamp, lerp, seg, eob, W, H } from './lib.js';
import { T, lineWords } from './timing.js';

const VERT = H >= W;   // vertical Shorts: right rail kept clear; landscape: lower-third
export const CAP = VERT ? { x: W * 0.49, y: H * 0.752, size: H * 0.0646, maxW: W * 0.74, accent: '#FFD400', hot: '#FF3B3B' } : { x: W / 2, y: H * 0.80, size: H * 0.105, maxW: W * 0.72, accent: '#FFD400', hot: '#FF3B3B' };
let caps = [];
const nm = (w) => String(w).toLowerCase().replace(/[^a-z0-9']+/g, '');

export function buildCaptions(script) {
  if (script.accent) CAP.accent = script.accent; if (script.hot) CAP.hot = script.hot;
  caps = [];
  script.lines.forEach((ln, i) => {
    const ws = lineWords(i); if (!ws.length) return;
    const emph = new Set((ln.emph || []).map(nm));
    const toks = ws.map((w) => ({ txt: w.w.replace(/[“”"]/g, '').replace(/[.,;:!?]+$/g, '').toUpperCase(), punct: /[,.;:!?]$/.test(w.w), s: w.s, e: w.e, emph: emph.has(nm(w.w)) }));
    let cur = [];
    const flush = () => { if (cur.length) { caps.push({ line: i, s: cur[0].s - 0.03, words: cur, idx: caps.length }); cur = []; } };
    for (const t of toks) {
      const len = cur.reduce((a, b) => a + b.txt.length + 1, 0) + t.txt.length;
      if (cur.length && (cur.length >= 3 || len > 17)) flush();
      cur.push(t); if (t.punct) flush();
    }
    flush();
  });
  caps.forEach((c, k) => { const next = caps[k + 1], lineEnd = T.lines[c.line].end; c.e = next ? (next.s - lineEnd > 0.5 && next.line !== c.line ? lineEnd + 0.25 : next.s) : T.dur; });
  return caps;
}
export const captionList = () => caps.map((c) => ({ s: c.s, e: c.e, text: c.words.map((w) => (w.emph ? '*' : '') + w.txt).join(' ') }));

export function drawCaption(t) {
  const c = caps.find((c) => t >= c.s && t < c.e); if (!c) return;
  const lt = t - c.s, size = CAP.size;
  ctx.save(); ctx.font = `${size}px Anton`; ctx.letterSpacing = '2px'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.lineJoin = 'round';
  const sp = size * 0.36, ws = c.words.map((w) => ({ w, wd: ctx.measureText(w.txt).width * (w.emph ? 1.14 : 1) }));
  const total = ws.reduce((a, b) => a + b.wd, 0) + sp * (ws.length - 1);
  const fit = Math.min(1, CAP.maxW / total), pop = lt < 0.14 ? lerp(0.78, 1, eob(clamp(lt / 0.14))) : 1;
  ctx.translate(CAP.x, CAP.y); ctx.rotate((c.idx % 2 ? 1 : -1) * 0.025 * (1 - clamp(lt / 0.25))); ctx.scale(fit * pop, fit * pop);
  let x = -total / 2;
  for (const { w, wd } of ws) {
    const active = t >= w.s - 0.02 && t < w.e + 0.14, big = w.emph ? 1.12 : (active ? 1.05 : 1);
    ctx.save(); ctx.translate(x + wd / 2, 0); ctx.scale(big, big); if (w.emph) ctx.translate(Math.sin(t * 60) * 1.2, 0);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillText(w.txt, 0, 12);                       // hard drop shadow
    ctx.lineWidth = 20; ctx.strokeStyle = '#0a0a0f'; ctx.strokeText(w.txt, 0, 0);          // outline
    ctx.fillStyle = w.emph ? CAP.hot : active ? CAP.accent : '#FFFFFF'; ctx.fillText(w.txt, 0, 0);
    ctx.restore(); x += wd + sp;
  }
  ctx.restore();
}
