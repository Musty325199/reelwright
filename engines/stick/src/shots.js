// Generic scene-list player for the stickman style: reads scenes.json (written by an AI or by hand). No per-video code.
import { ctx, W, H, clamp, lerp, seg, eo, eio, eob, rr, circle, ell, line } from './core/lib.js';
import { L, Wd, T } from './core/timing.js';
import * as K from './core/kit.js';
const { P, GROUND, FLOOR } = K;
const font = (s, w = 900) => { ctx.font = `${w} ${s}px Inter`; };
const text = (s, x, y, size, fill, al = 'center') => { font(size); ctx.textAlign = al; ctx.textBaseline = 'middle'; ctx.fillStyle = fill; ctx.fillText(s, x, y); };
function pop(x, y, s, fn) { if (s <= 0) return; ctx.save(); ctx.translate(x, y); ctx.scale(s, s); fn(); ctx.restore(); }
// ---- two rooms seen in cross-section with a doorway between them
function twoRooms(o) {
  const g = (x, w, wall, shade, floor, fd) => { ctx.fillStyle = wall; ctx.fillRect(x, -300, w, FLOOR + 300); ctx.fillStyle = shade; ctx.fillRect(x, FLOOR - 70, w, 70); ctx.fillStyle = P.base; ctx.fillRect(x, FLOOR - 20, w, 20); ctx.fillStyle = floor; ctx.fillRect(x, FLOOR, w, H); ctx.strokeStyle = fd; ctx.lineWidth = 6; for (let y = FLOOR + 90; y < H + 300; y += 110) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke(); } };
  g(-300, 840, '#F6D9A8', '#EBC78A', '#C99F7A', '#B48A66'); g(540, 840, '#A9D7D0', '#8FC4BC', '#8FA3B8', '#7B90A6');
  K.windowPane(70, 470, 250, 270); ctx.save(); ctx.translate(-60, 0); K.counter(-60, FLOOR + 10, 330); ctx.restore(); K.can(70, 1040, 0.9); K.bottle(160, 1040, 0.9);
  K.frameArt(760, 470, 240, 180); ctx.save(); ctx.beginPath(); ctx.rect(545, 0, 900, H); ctx.clip(); K.couch(930, FLOOR + 60, 0.72); ctx.restore(); K.plant(690, FLOOR + 10);
  if (o.glow) { const gr = ctx.createRadialGradient(540, 960, 40, 540, 960, 620); gr.addColorStop(0, `rgba(255,214,90,${0.75 * o.glow})`); gr.addColorStop(1, 'rgba(255,214,90,0)'); ctx.fillStyle = gr; ctx.fillRect(-300, -300, W + 600, H + 600); }
  // wall edge + frame of the doorway
  ctx.fillStyle = '#FFF8EA'; ctx.fillRect(505, -300, 70, 900); ctx.fillStyle = P.wood; rr(480, 585, 120, 46, 10); ctx.fill(); ctx.fillStyle = '#7A5236'; ctx.fillRect(492, 600, 26, FLOOR - 590); ctx.fillRect(562, 600, 26, FLOOR - 590); ctx.fillStyle = '#5E3F2A'; ctx.fillRect(470, FLOOR - 6, 140, 22);
}
const SETS = { kitchen: () => K.kitchen({}), living: () => K.livingRoom({}), doorway: (o) => twoRooms(o), plain: () => { ctx.fillStyle = '#F6D9A8'; ctx.fillRect(-300, -300, W + 600, H + 600); ctx.fillStyle = '#EBC78A'; ctx.fillRect(-300, 1430, W + 600, 900); } };
const POSES = {
  headscratch: (t) => ({ arms: { L: [-8, 12], R: [140 + Math.sin(t * 14) * 5, 95] } }), shrug: () => ({ arms: { L: [-48, -75], R: [48, 75] } }),
  point: () => ({ arms: { L: [-8, 12], R: [86, 4] } }), cheer: (t) => ({ arms: { L: [-150 - Math.sin(t * 12) * 8, 10], R: [150 + Math.sin(t * 12) * 8, 10] } }), hold: () => ({ arms: { L: [-8, 12], R: [50, 70] } }),
};
const CAMS = { wide: { cam: [540, 1050], zoom: 0.05 }, face: { cam: [540, 800], zoom: 0.1 }, door: { cam: [500, 1000], zoom: 0.12 } };
function keys(x, y) { ctx.save(); ctx.translate(x, y); ctx.lineWidth = 12; ctx.strokeStyle = P.gold; ctx.beginPath(); ctx.arc(0, -10, 26, 0, 7); ctx.stroke(); line([[0, 16], [0, 90]], P.gold, 14); line([[0, 60], [24, 60]], P.gold, 12); line([[0, 84], [24, 84]], P.gold, 12); ctx.restore(); }
function scientist(x, t) { K.person({ x, y: GROUND + 40, h: 700, dir: -1, mood: 'calm', look: [-1, 0.2], blink: t % 3 < 0.12 ? 1 : 0, arms: { L: [-6, 12], R: [55, 70] }, hold: (hx, hy) => { rr(hx - 70, hy - 90, 110, 140, 10); ctx.fillStyle = P.wood; ctx.fill(); rr(hx - 60, hy - 74, 90, 114, 4); ctx.fillStyle = P.white; ctx.fill(); for (let k = 0; k < 4; k++) { ctx.fillStyle = '#B9C2CC'; ctx.fillRect(hx - 50, hy - 58 + k * 24, 68, 8); } } });
  ctx.save(); ctx.globalAlpha = 1; ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.moveTo(x - 44, 1040 + 40); ctx.lineTo(x + 44, 1040 + 40); ctx.lineTo(x + 74, 1330 + 40); ctx.lineTo(x - 74, 1330 + 40); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#C9D2DA'; ctx.lineWidth = 6; ctx.stroke(); line([[x, 1090], [x, 1365]], '#C9D2DA', 5); ctx.restore(); }
function folder(x, y, s, label, open) { pop(x, y, s, () => { rr(-170, -150, 150, 60, 16); ctx.fillStyle = P.goldDark; ctx.fill(); rr(-170, -115, 340, 240, 20); ctx.fillStyle = P.goldDark; ctx.fill(); if (open) { rr(-140, -160, 270, 220, 10); ctx.fillStyle = P.white; ctx.fill(); } ctx.save(); if (open) ctx.transform(1, 0, -0.28, 0.86, 14, 18); rr(-170, -85, 340, 210, 20); ctx.fillStyle = P.gold; ctx.fill(); ctx.restore(); text(label, 0, 34, 46, P.navy); }); }
function label(s, x, y, sc, bg = P.navy, fg = P.white, size = 84) { pop(x, y, sc, () => { font(size); const w = ctx.measureText(s).width + 90; rr(-w / 2, -size * 0.85 + 10, w, size * 1.7, 28); ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fill(); rr(-w / 2, -size * 0.85, w, size * 1.7, 28); ctx.fillStyle = bg; ctx.fill(); text(s, 0, 4, size, fg); }); }
const FX = {
  title: (f, lt) => { const s = f.text.split(' '), m = Math.ceil(s.length / 2), a = 1 - clamp((lt - 2.0) / 0.2); if (a <= 0) return; ctx.save(); ctx.globalAlpha = a; [s.slice(0, m).join(' '), s.slice(m).join(' ')].forEach((q, i) => { font(116); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = 26; ctx.strokeStyle = P.ink; ctx.strokeText(q, 540, 215 + i * 128); text(q, 540, 215 + i * 128, 116, i ? P.gold : P.white); }); ctx.restore(); },
  thought: (f, lt, t0, A) => { const s = eob(seg(lt, t0, t0 + 0.25)); if (lt > t0) K.thought(800, 480, 1.15 * s, null, 640, 700); if (lt > t0 + 0.1) { text('. . .', 800, 470 + Math.sin(lt * 8) * 6, 110, '#9AA6B2'); } },
  question: (f, lt, t0) => { [[210, 420, 210, -0.25], [860, 370, 260, 0.2], [880, 1240, 170, 0.35], [180, 1200, 150, -0.3]].forEach(([x, y, s, r], i) => { const q = eob(seg(lt, i * 0.12, i * 0.12 + 0.25)); if (q > 0) { ctx.save(); ctx.translate(x, y + Math.sin(lt * 5 + i) * 10); ctx.rotate(r); ctx.scale(q, q); text('?', 0, 0, s, i % 2 ? P.red : P.goldDark); ctx.restore(); } }); },
  brain: (f, lt, t0) => { pop(800, 560, eob(seg(lt, t0, t0 + 0.25)), () => { for (const [x, y, r] of [[-70, 0, 80], [-20, -60, 80], [50, -40, 85], [80, 30, 70], [0, 40, 85]]) circle(x, y, r, '#F08FA0'); ctx.strokeStyle = '#C9606F'; ctx.lineWidth = 10; ctx.lineCap = 'round'; for (const [x, y, r, a, b] of [[-40, -30, 40, 2.6, 5], [40, -30, 38, 3, 6], [-20, 40, 40, 0, 2.4], [60, 40, 34, 5, 8]]) { ctx.beginPath(); ctx.arc(x, y, r, a, b); ctx.stroke(); } }); K.check(910, 690, eob(seg(lt, t0 + 0.2, t0 + 0.45)) * 0.9); },
  label: (f, lt, t0) => label(f.text, 540, f.y || 300, eob(seg(lt, t0, t0 + 0.22)), f.y ? P.navy : P.red, P.white, f.y ? 76 : 100),
  glowdoor: () => {},
  bars: (f, lt, t0) => { text('PEOPLE FORGOT', 540, 330, 92, P.navy); text('(illustration, not to scale)', 540, 420, 36, '#8A6B3C'); const t1 = Math.max(Wd('walking', 3) - L(3) - (Wd('forgot', 3) - 0.1 - L(3)), 0.5), a = eo(seg(lt, 0.1, 0.6)), b = eo(seg(lt, t1, t1 + 0.6));
    rr(190, 1370 - 330 * a, 260, 330 * a + 60, 22); ctx.fillStyle = '#7FA3C7'; ctx.fill(); rr(630, 1370 - 600 * b, 260, 600 * b + 60, 22); ctx.fillStyle = P.red; ctx.fill(); ctx.fillStyle = '#EBC78A'; ctx.fillRect(0, 1430, W, 500); text(f.a, 320, 1485, 44, P.navy); if (b > 0) { text(f.b, 760, 1485, 44, P.navy); text('MORE', 760, 1370 - 600 * b + 80, 74, P.white); }
    K.person({ x: 320, y: 1370 - 330 * a, h: 330, mood: 'happy' }); if (b > 0) K.person({ x: 760, y: 1370 - 600 * b, h: 330, mood: 'worried', ...POSES.headscratch(lt) }); },
  folder: (f, lt, t0) => folder(f.side === 'left' ? 250 : 830, 330, eob(seg(lt, t0, t0 + 0.25)) * 1.1, f.label, f.side === 'right'),
  speech: (f, lt, t0) => pop(545, 430, eob(seg(lt, t0, t0 + 0.22)), () => { rr(-350, -110, 700, 220, 60); ctx.fillStyle = P.white; ctx.fill(); ctx.beginPath(); ctx.moveTo(-190, 90); ctx.lineTo(-250, 210); ctx.lineTo(-90, 95); ctx.fill(); text(f.text, 0, 4, 82, P.ink); }),
  check: (f, lt) => K.check(840, 620, eob(seg(lt, 0.05, 0.3)) * 1.5),
};
export function buildShots() {
  const J = window.OP.scenes, S = [], C = [];
  const start = J.scenes.map((s, i) => i === 0 ? 0 : (s.at[1] ? Wd(s.at[1], s.at[0]) : L(s.at[0])) - (s.lead ?? 0.08));
  J.scenes.forEach((s, i) => {
    const st = start[i], tw = (w) => w ? Wd(w[0], w[1]) - st : 0, c = CAMS[s.camera] || CAMS.wide;
    S.push({ id: 'S' + (i + 1), at: st, cam: c.cam, zoom: c.zoom, note: s.set, draw(lt, d, t) {
      const glow = (s.fx || []).some((f) => f.type === 'glowdoor') ? 0.5 + 0.3 * Math.sin(lt * 7) : 0;
      SETS[s.set]({ glow });
      let hero = null; const first = (s.actors || [])[0], A = (s.actors || []).filter((a) => !a.after || lt >= tw(a.after));
      const a = A[A.length - 1];
      if (s.camera === 'face' && a) { ctx.fillStyle = '#F6D9A8'; ctx.fillRect(-300, -300, W + 600, H + 600); K.bigHead(540, 860, 330, { mood: a.mood, look: [Math.sin(lt * 6), -0.2] }); }
      else if (a) {
        const mv = a.from != null ? a : null, end = mv ? (a.until || d) : 0;
        const one = (x, walk, extra = {}) => K.person({ x, y: GROUND + (extra.dy || 0), h: 840, dir: 1, mood: a.mood, look: a.look || [0.6, 0], blink: t % 3.1 < 0.12 ? 1 : 0, ...(walk ? { walk: x / 62 } : a.pose ? POSES[a.pose](t) : {}), ...(a.hold ? { hold: keys } : {}), ...extra });
        if (mv && a.loop) for (let k = 0; k < a.loop; k++) { const x = a.from + (a.to - a.from) * ((lt / d) * 1.35 - k * 0.36); if (x > -150) one(x, true, { h: 760, cap: ['#E2574C', '#4A90E2', '#6DB36A'][k] }); }
        else { const x = mv ? lerp(a.from, a.to, a.until ? eo(seg(lt, 0, end)) : seg(lt, 0, end)) : (a.x ?? first.to ?? 520); if (s.dim === 'left') { ctx.fillStyle = `rgba(18,20,34,${0.72 * seg(x, 480, 600)})`; ctx.fillRect(-300, -300, 805, H + 600); } one(x, mv && lt < end); hero = x; }
      }
      if ((s.extras || []).includes('scientist')) scientist(960, t);
      for (const f of s.fx || []) FX[f.type](f, lt, f.word ? tw(f.word) : (f.t || 0));
    } });
    if (i) C.push({ t: +st.toFixed(3), type: 'whoosh', gain: 0.6 });
    for (const [w, l, type] of s.sfx || []) C.push({ t: +(Wd(w, l)).toFixed(3), type });
  });
  return { shots: S, cues: C };
}
