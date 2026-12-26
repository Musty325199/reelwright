// Caption designs. J.captions = { style, color, place, size } comes from the choice on the phone; 'auto' is the studio's own look for that kind of video.
import { ctx, W, H, WIDE, clamp, lerp, eob, eo, rr } from './lib.js'; import { T } from './timing.js'; import { txt } from './sets.js'; import { captions as classic } from './cards.js';
const CX = W / 2, INK = '#1D1E29';
const COL = { yellow: '#FFD93B', green: '#3DF07A', red: '#FF4438', blue: '#38A8FF', pink: '#FF5FB0', orange: '#FF9A2E', white: '#FFFFFF' };
// mixed colours: a new colour for every phrase, and a few words that always carry their own meaning
const WHEEL = ['yellow', 'green', 'orange', 'pink', 'yellow', 'blue'], MEAN = [[/^(dead|death|dies?|died|dying|kill(s|ed|er|ers|ing)?|murder\w*|blood\w*|danger\w*|scared|scary|afraid|fear|terrif\w*|horror|never|stop|stopped|wrong|worst|lies?|lied|liar|lost|lose|losing|fail\w*|broke|bankrupt\w*|collapse[ds]?|destroy\w*|crash\w*|trap\w*|gone|hate[ds]?|angry|warning|mistakes?|scream\w*)$/, 'red'], [/^([$£€₦][\d.,]+\w*|[\d.,]+(k|m|bn)|money|cash|rich|wealth\w*|millions?|billions?|profit\w*|dollars?|naira|paid|win|wins|won|winner|success\w*|free|safe|saved)$/, 'green'], [/^(love[ds]?|loving|heart\w*|kiss\w*|marry|married|marriage|wedding|girlfriend|boyfriend|crush)$/, 'pink']];
export const mixHue = (word, k) => { const w = String(word).toLowerCase().replace(/^[^\w$£€₦]+|[^\w]+$/g, '').replace(/['’]s$/, ''); return COL[(MEAN.find(([re]) => re.test(w)) || [0, WHEEL[k % WHEEL.length]])[1]]; };
const dark = (c) => { const n = parseInt(c.slice(1), 16); return `rgb(${(n >> 16) * 0.55 | 0},${(n >> 8 & 255) * 0.55 | 0},${(n & 255) * 0.55 | 0})`; };
const light = (c) => { const n = parseInt(c.slice(1), 16); return (n >> 16) * 0.3 + (n >> 8 & 255) * 0.59 + (n & 255) * 0.11 > 150; };
const D = {
  pop: { n: 3, f: 'Anton', size: 118, up: 1 }, box: { n: 3, f: 'Anton', size: 116, up: 1 }, clean: { n: 5, f: 'Montserrat', w: 800, size: 68 }, fill: { n: 5, f: 'Montserrat', w: 800, size: 74, up: 1 },
  one: { n: 1, f: 'Anton', size: 210, up: 1 }, comic: { n: 3, f: 'Bangers', w: 400, size: 128, up: 1 }, type: { n: 6, f: 'Elite', w: 400, size: 64 }, glow: { n: 3, f: 'Bebas', w: 400, size: 136, up: 1 }, marker: { n: 4, f: 'Marker', w: 400, size: 84 }, plate: { n: 5, f: 'Montserrat', w: 800, size: 60 },
};
function split(n) { const O = []; let c = []; const push = () => { if (c.length) O.push(c); c = []; }; const words = T.words; words.forEach((w, i) => { const p = c[c.length - 1]; if (p && (p.line !== w.line || w.s - p.e > 0.45 || c.length >= n || c.map((q) => q.w).join(' ').length + w.w.length > n * 7.5)) push(); c.push(w); if (/[.!?;:]["')]*$/.test(w.w) || (/,$/.test(w.w) && c.length >= Math.max(2, n - 2))) push(); }); push(); return O; }
export function makeCaptions(J, CH, who, look) {
  const o = J.captions || {}, style = o.style || 'auto'; if (style === 'none') return () => {}; if (style === 'auto') return (t) => classic(CH, t, who, look);
  const docu = WIDE && J.style === 'real' && style === 'box', d = docu ? { n: 5, f: 'Montserrat', w: 800, size: 76 } : D[style] || D.pop, C = split(d.n), mix = !docu && o.color === 'mix', one = docu && (o.color === 'mix' || !COL[o.color]) ? '#EE2B34' : COL[o.color] || COL.yellow, S = d.size * (WIDE ? 0.66 : 1) * (o.size === 'big' ? 1.18 : o.size === 'small' ? 0.84 : 1), Y = o.place === 'middle' ? H * (WIDE ? 0.62 : 0.6) : WIDE ? H - 104 : 1540, max = WIDE ? W * 0.8 : 910;
  const font = (z) => `${d.w || 900} ${z}px ${d.f}`; const clean = (w) => { const s = docu || style === 'clean' || style === 'plate' || style === 'type' ? w : w.replace(/["“”]/g, '').replace(/[.,;:]+'?$/, '').replace(/^'/, '').replace(/([?!])'$/, '$1'); return d.up ? s.toUpperCase() : s; };
  return (t) => {
    let k = -1; for (let i = 0; i < C.length; i++) if (C[i][0].s - 0.05 <= t) k = i; if (k < 0) return; const c = C[k], nx = C[k + 1], end = Math.min(nx ? nx[0].s - 0.05 : 1e9, c[c.length - 1].e + 0.32); if (t > end) return;
    const lt = t - c[0].s + 0.05, w0 = c.map((w) => w.w), ws = w0.map(clean); ctx.save(); ctx.font = font(S); ctx.letterSpacing = '0px'; const gap = S * (d.f === 'Anton' || d.f === 'Bebas' ? 0.27 : 0.3), wd = ws.map((s) => ctx.measureText(s).width);
    // two lines when one would be tiny
    const tot = (a, b) => wd.slice(a, b).reduce((x, y) => x + y, 0) + gap * (b - a - 1); let rows = [[0, ws.length]]; if (tot(0, ws.length) > max && ws.length > 1) { let best = 1, m = 1e9; for (let q = 1; q < ws.length; q++) { const z = Math.max(tot(0, q), tot(q, ws.length)); if (z < m) { m = z; best = q; } } rows = [[0, best], [best, ws.length]]; }
    const wide = Math.max(...rows.map(([a, b]) => tot(a, b))), f = Math.min(1, max / wide), lh = S * 1.22, hgt = lh * rows.length; ctx.translate(CX - (WIDE ? 0 : 6), Y - (rows.length - 1) * lh * f * 0.5);
    const inn = style === 'type' || style === 'clean' || style === 'fill' || style === 'plate' ? 1 : lerp(style === 'one' ? 0.6 : 0.78, 1, eob(clamp(lt / 0.15))); ctx.scale(f * inn, f * inn); if (style === 'comic') ctx.rotate(k % 2 ? 0.022 : -0.022); if (style === 'clean' || style === 'plate') ctx.globalAlpha = clamp(lt / 0.09);
    if (style === 'plate') { rr(-wide / 2 - S * 0.5, -lh * 0.62 - (rows.length - 1) * 0, wide + S, hgt + S * 0.22, S * 0.28); ctx.fillStyle = 'rgba(10,12,18,.82)'; ctx.fill(); }
    if (style === 'type') { rr(-wide / 2 - S * 0.4, -lh * 0.6, wide + S * 0.8, hgt + S * 0.12, 6); ctx.fillStyle = '#F4EBD6'; ctx.fill(); }
    rows.forEach(([a, b], r) => {
      let x = -tot(a, b) / 2; const y = r * lh;
      for (let i = a; i < b; i++) {
        const on = t >= c[i].s - 0.04 && (i === c.length - 1 || t < c[i + 1].s - 0.04), said = t >= c[i].s - 0.04, p = on ? 1 + 0.1 * (1 - clamp((t - c[i].s) / 0.16)) : 1, cx = x + wd[i] / 2, s = ws[i], w = wd[i]; const hi = mix ? mixHue(w0[i], k) : one; x += wd[i] + gap; ctx.save(); ctx.translate(cx, y); const O = { f: d.f, w: d.w || 900 };
        if (style === 'pop') { ctx.scale(p, p); txt(s, 0, 7, S, '#000', { ...O, st: S * 0.2 }); txt(s, 0, 0, S, on ? hi : '#fff', { ...O, st: S * 0.2, sc: INK }); }
        else if (docu) { if (on) { const bw = w + S * 0.3; rr(-bw / 2, -S * 0.66, bw, S * 1.3, 9); ctx.fillStyle = hi; ctx.fill(); txt(s, 0, 0, S, light(hi) ? INK : '#fff', O); } else { ctx.shadowColor = 'rgba(0,0,0,.9)'; ctx.shadowBlur = S * 0.28; ctx.shadowOffsetY = 3; txt(s, 0, 0, S, '#fff', { ...O, st: S * 0.06, sc: 'rgba(0,0,0,.5)' }); } }
        else if (style === 'box') { if (on) { ctx.scale(p, p); ctx.rotate(-0.018); const bw = w + S * 0.34; rr(-bw / 2, -S * 0.62 + 13, bw, S * 1.26, 18); ctx.fillStyle = dark(hi); ctx.fill(); rr(-bw / 2, -S * 0.62, bw, S * 1.26, 18); ctx.fillStyle = hi; ctx.fill(); txt(s, 0, S * 0.06, S, light(hi) ? INK : '#fff', O); } else txt(s, 0, 0, S, '#fff', { ...O, st: S * 0.2, sc: INK }); }
        else if (style === 'clean') { ctx.shadowColor = 'rgba(0,0,0,.85)'; ctx.shadowBlur = S * 0.3; ctx.shadowOffsetY = 3; txt(s, 0, 0, S, '#fff', { ...O, st: S * 0.07, sc: 'rgba(0,0,0,.55)' }); }
        else if (style === 'fill') { txt(s, 0, 0, S, '#fff', { ...O, st: S * 0.2, sc: INK }); const q = said ? clamp((t - c[i].s + 0.04) / Math.max(0.08, (c[i].e - c[i].s) * 0.9)) : 0; if (q > 0) { ctx.save(); ctx.beginPath(); ctx.rect(-w / 2 - 6, -S, (w + 12) * q, S * 2); ctx.clip(); txt(s, 0, 0, S, hi, O); ctx.restore(); } }
        else if (style === 'one') { for (let q = 16; q > 0; q -= 2) txt(s, 0, q, S, dark(hi), { ...O, st: S * 0.13, sc: INK }); txt(s, 0, 0, S, !mix && k % 3 === 1 ? '#fff' : hi, { ...O, st: S * 0.13, sc: INK }); }
        else if (style === 'comic') { ctx.scale(p, p); txt(s, 7, 9, S, INK, { ...O, st: S * 0.2 }); txt(s, 0, 0, S, on ? hi : '#fff', { ...O, st: S * 0.18, sc: INK }); }
        else if (style === 'type') { const n = Math.floor(clamp((t - c[i].s + 0.05) / Math.max(0.1, Math.min(0.3, c[i].e - c[i].s))) * s.length + 0.01); if (said) txt(s.slice(0, Math.max(1, n)), -w / 2, 0, S, '#1b1712', { ...O, al: 'left' }); }
        else if (style === 'glow') { ctx.shadowColor = hi; ctx.shadowBlur = on ? 46 : 20; txt(s, 0, 0, S, '#fff', { ...O, st: S * 0.07, sc: on ? hi : dark(hi) }); if (on) txt(s, 0, 0, S, '#fff', O); }
        else if (style === 'marker') { if (on) { const q = eo(clamp((t - c[i].s + 0.04) / 0.14)); ctx.fillStyle = hi; ctx.beginPath(); ctx.moveTo(-w / 2 - 14, -S * 0.46); ctx.lineTo(-w / 2 - 14 + (w + 30) * q, -S * 0.54); ctx.lineTo(-w / 2 - 10 + (w + 22) * q, S * 0.5); ctx.lineTo(-w / 2 - 20, S * 0.56); ctx.fill(); txt(s, 0, 0, S, light(hi) ? INK : '#fff', O); } else txt(s, 0, 0, S, '#fff', { ...O, st: S * 0.2, sc: INK }); }
        else if (style === 'plate') txt(s, 0, 0, S, on ? hi : '#fff', O);
        ctx.restore();
      }
    }); ctx.restore();
  };
}
