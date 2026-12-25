// Stickman 2.0: a dressed stick character with bent limbs, real hands, clothes, springy pose changes and lip movement.
// Local units: feet at y = 0, about 600 tall, facing right (+x). actor() places, scales and mirrors it.
import { ctx, clamp, lerp, rnd, TAU } from './lib.js'; import { reach } from './hands.js'; import { HANDS } from './modhands.js'; import { ACT as ACT0, settle } from './poses.js';
export const INK = '#1D1E29';
let SKIN = '#FFF3E2', SKIN2 = '#F1D9BC';
const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const fs = (fill, w = 6) => { ctx.fillStyle = fill; ctx.fill(); if (w) { ctx.strokeStyle = INK; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.stroke(); } };
const dot = (x, y, r, c, w = 0) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); fs(c, w); };

// ───────── poses: hands and feet are targets, elbows and knees are solved. [x, y, hand shape, elbow side]
const P0 = { lean: 0, hx: 0, hy: -206, head: [0, 0, 0, 0], R: [66, -218, 'rest', 84], L: [-66, -218, 'rest', 96], fR: [34, 0], fL: [-34, 0], turn: 0.35 };
/** hands-on-hips and pockets keep their hands tucked; everything else is shared with the other looks */
const ACT = { ...ACT0, hips: { ...ACT0.hips, R: [58, -246, 'hip', 140], L: [-58, -246, 'hip', 40] } };
export const POSES = ACT;
export const M0 = { bi: 0, bo: 0, by: 0, lid: 0.10, bot: 0, eye: 1, pup: 1, mc: 0.10, mo: 0, asym: 0, tears: 0 };
export const MOODS = {
  calm: {}, tired: { lid: 0.42, by: 2, mc: -0.05 }, worried: { bi: -11, bo: 5, mc: -0.45, pup: 0.85 },
  scared: { bi: -15, bo: 2, by: -12, eye: 1.25, pup: 0.55, mc: -0.5, mo: 0.30, lid: 0 }, shock: { bi: -8, by: -20, eye: 1.42, pup: 0.42, mo: 1, mc: -0.1, lid: 0 },
  determined: { bi: 11, bo: -4, by: 5, lid: 0.26, mc: -0.12 }, skeptic: { bi: 7, by: 0, lid: 0.32, mc: -0.25, asym: 1 },
  relief: { bi: -9, bo: 4, by: -2, lid: 1, mc: 0.75, mo: 0.24 }, happy: { by: -9, bot: 0.35, mc: 1, mo: 0.35, lid: 0 }, hopeful: { bi: -8, by: -12, eye: 1.16, pup: 1.25, mc: 0.9, lid: 0 },
  angry: { bi: 16, bo: -8, by: 8, lid: 0.22, mc: -0.7, mo: 0.8 }, sad: { bi: -14, bo: 7, by: 1, lid: 0.36, mc: -0.7 }, awkward: { bi: -9, bo: 0, by: -4, mc: 0.35, pup: 0.8, asym: 0.5 },
  excited: { by: -14, bot: 0.4, mc: 1, mo: 0.75, eye: 1.1, lid: 0 }, laughing: { by: -9, mc: 1, mo: 0.8, lid: 1 }, crying: { bi: -16, bo: 8, by: -2, lid: 0.3, mc: -0.9, mo: 0.4, tears: 1 }, confident: { bi: 8, bo: -5, by: 2, lid: 0.18, mc: 0.7 }, thinking: { bi: -4, by: -4, lid: 0.12, mc: -0.15, asym: 0.8 }, confused: { bi: -7, by: -6, mc: -0.35, mo: 0.14, asym: 1 }, neutral: { mc: 0.3 }, smirk: { bi: 5, lid: 0.24, mc: 0.5, asym: 0.5 },
};
const mixNum = (a, b, k) => a + (b - a) * k;
function mixPose(a, b, k) {
  const o = {}, A = { ...P0, ...a }, B = { ...P0, ...b };
  for (const q of ['lean', 'hx', 'hy', 'turn']) o[q] = mixNum(A[q], B[q], k);
  o.up = mixNum(A.up || 0, B.up || 0, k); o.now = clamp(k) > 0.45 ? B : A; o.was = A; o.now2 = B; for (const q of ['head', 'fR', 'fL']) o[q] = A[q].map((v, i) => mixNum(v || 0, B[q][i] || 0, k));
  for (const q of ['R', 'L']) o[q] = [mixNum(A[q][0], B[q][0], k), mixNum(A[q][1], B[q][1], k), k > 0.45 ? B[q][2] : A[q][2]];
  return o;
}
/** keys: [[t, pose, mood], ...] in shot time → a springy blend at lt */
export const spring = (x, d = 0.34) => { if (x <= 0) return 0; const u = x / d; return 1 - Math.exp(-5.2 * u) * Math.cos(6.2 * u); };
export function evalKeys(keys, lt) {
  let i = 0; while (i < keys.length - 1 && keys[i + 1][0] <= lt) i++;
  const cur = keys[i], prv = keys[Math.max(0, i - 1)], k = i ? spring(lt - cur[0], cur[3] || 0.34) : 1, km = i ? clamp((lt - cur[0]) / 0.16) : 1;
  const A = { ...M0, ...MOODS[prv[2]] }, B = { ...M0, ...MOODS[cur[2]] }, mood = {}; for (const q in M0) mood[q] = mixNum(A[q], B[q], km);
  return { pose: mixPose(POSES[prv[1]], POSES[cur[1]], k), mood, moodName: cur[2], since: lt - cur[0], prev: prv[1], cur: cur[1], k: clamp(k), kk: k, moved: i > 0 };
}

// ───────── drawing parts
function solve(ax, ay, bx, by, L1, L2, side) {
  let dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy); const m = (L1 + L2) * 0.995; if (d > m) { bx = ax + dx * m / d; by = ay + dy * m / d; dx = bx - ax; dy = by - ay; d = m; }
  const a = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)) * side, b = Math.atan2(dy, dx) + a;
  return [ax + Math.cos(b) * L1, ay + Math.sin(b) * L1, bx, by];
}
function tube(p, w, col, ol = 6, taper = 1) {                                        // smooth bent limb with an ink outline
  const [ax, ay, ex, ey, bx, by] = p, q = 0.42, path = () => { ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(lerp(ex, ax, q), lerp(ey, ay, q)); ctx.quadraticCurveTo(ex, ey, lerp(ex, bx, q), lerp(ey, by, q)); ctx.lineTo(bx, by); };
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; path(); ctx.strokeStyle = INK; ctx.lineWidth = w + ol * 2; ctx.stroke(); path(); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
}
/** the middle line of an arm or a leg: one curve, never a corner */
const bone = (ax, ay, ex, ey, bx, by, n = 30) => { const len = Math.hypot(ex - ax, ey - ay) + Math.hypot(bx - ex, by - ey), q = lerp(0.72, 1.12, clamp((1 - Math.hypot(bx - ax, by - ay) / len) * 2.4)), P = []; for (let i = 0; i <= n; i++) { const u = i / n, v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u; P.push([a * ax + b * lerp(ax, ex, q) + c * lerp(bx, ex, q) + d * bx, a * ay + b * lerp(ay, ey, q) + c * lerp(by, ey, q) + d * by]); } return P; };
/** cloth round that line, as one soft outline. cuff: a band inside the end, so no ring sticks out at the wrist */
function sleeve(P, wide, col, shade, side, cuff) {
  const n = P.length - 1, A = [], B = []; for (let i = 0; i <= n; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = wide(i / n) / 2, nx = -(b[1] - a[1]) / d * w, ny = (b[0] - a[0]) / d * w; A.push([P[i][0] + nx, P[i][1] + ny]); B.push([P[i][0] - nx, P[i][1] - ny]); }
  const e = P[n], z = P[n - 2], an = Math.atan2(e[1] - z[1], e[0] - z[0]), h = wide(1) / 2, q = (u, v) => [e[0] + Math.cos(an) * u - Math.sin(an) * v, e[1] + Math.sin(an) * u + Math.cos(an) * v];
  const body = () => { ctx.beginPath(); A.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.quadraticCurveTo(...q(4, h), ...q(5, h * 0.8)); ctx.quadraticCurveTo(...q(6, 0), ...q(5, -h * 0.8)); ctx.quadraticCurveTo(...q(4, -h), ...B[n]); for (let i = n; i >= 0; i--) ctx.lineTo(B[i][0], B[i][1]); ctx.closePath(); }, top = () => { ctx.beginPath(); ctx.arc(P[0][0], P[0][1], wide(0) / 2, 0, TAU); }, mid = () => { for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.moveTo(...P[i]); ctx.lineTo(...P[i + 1]); ctx.lineWidth = Math.max(2, wide(i / n) - 2); ctx.lineCap = i > n - 6 ? 'butt' : 'round'; ctx.stroke(); } };
  ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 12; body(); ctx.stroke(); top(); ctx.stroke(); ctx.fillStyle = ctx.strokeStyle = col; body(); ctx.fill(); top(); ctx.fill(); mid();
  ctx.save(); body(); ctx.clip(); if (shade) { const E = side < 0 ? A : B; ctx.beginPath(); E.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.strokeStyle = shade; ctx.lineWidth = 11; ctx.lineCap = 'round'; ctx.stroke(); } if (cuff) { ctx.beginPath(); ctx.moveTo(...q(-11, -h - 6)); ctx.quadraticCurveTo(...q(-7, 0), ...q(-11, h + 6)); ctx.lineTo(...q(20, h + 6)); ctx.lineTo(...q(20, -h - 6)); ctx.closePath(); fs(cuff, 4); } ctx.restore();
}
const HN = { open: 'open', wave: 'wave', five: 'wave', stop: 'stop', explain: 'explain', palm: 'explain', point: 'point', fist: 'fist', grip: 'fist', thumbs: 'thumbs', think: 'fist', pinch: 'flat', flat: 'flat' };
/** the same hands as the other looks, in the person's own skin. Without a shape: a plain relaxed hand, back of the hand towards us */
function handAt(x, y, an, name, flip) {
  const H = HANDS[HN[name]]; ctx.save(); ctx.translate(x, y); ctx.rotate(an);
  if (!H) { ctx.beginPath(); ctx.moveTo(-8, -11); ctx.bezierCurveTo(4, -16, 30, -17, 37, -8); ctx.bezierCurveTo(42, 0, 38, 13, 27, 14); ctx.bezierCurveTo(14, 16, 2, 14, -8, 11); ctx.closePath(); fs(SKIN, 6); ctx.restore(); return; }
  ctx.scale(1.16, 1.16 * flip * (name === 'stop' ? -1 : 1)); H.forEach((P, i) => { const n = P.length; ctx.beginPath(); ctx.moveTo((P[0][0] + P[n - 1][0]) / 2, (P[0][1] + P[n - 1][1]) / 2); for (let k = 0; k < n; k++) { const a = P[k], b = P[(k + 1) % n]; ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); } ctx.closePath(); ctx.fillStyle = i ? SKIN : INK; ctx.fill(); }); ctx.restore();
}
function limb(p, w, col, shade) {                                                       // full width in the shade colour, then the light colour a little up and in: only a thin edge of shade is left
  const [ax, ay, ex, ey, bx, by] = p, q = 0.42, path = (o, v) => { ctx.beginPath(); ctx.moveTo(ax + o, ay + v); ctx.lineTo(lerp(ex, ax, q) + o, lerp(ey, ay, q) + v); ctx.quadraticCurveTo(ex + o, ey + v, lerp(ex, bx, q) + o, lerp(ey, by, q) + v); ctx.lineTo(bx + o, by + v); };
  tube(p, w, shade); ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; path(1.6, -2); ctx.strokeStyle = col; ctx.lineWidth = w - 5; ctx.stroke(); ctx.restore();
}
export function mouthShape(x, y, m, lip) {
  const open = Math.max(lip ? lip[0] : 0, m.mo), wide = lip && lip[0] > 0.08 ? lip[1] : 0.5, w = 21 + 13 * (wide - 0.35) + (m.mc > 0.5 ? 8 : 0) - (m.mo > 0.9 ? 5 : 0), c = m.mc * 13;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (open < 0.1) { ctx.beginPath(); ctx.moveTo(x - w, y - c * 0.45); ctx.quadraticCurveTo(x, y + c * 1.15, x + w, y - c * 0.45); ctx.strokeStyle = INK; ctx.lineWidth = 6.5; ctx.stroke(); return; }
  const h = 6 + open * 30, path = () => { ctx.beginPath(); ctx.moveTo(x - w, y - c * 0.4); ctx.quadraticCurveTo(x, y - (m.mo > 0.9 ? h * 0.75 : 5) - c * 0.2, x + w, y - c * 0.4); ctx.bezierCurveTo(x + w * 0.9, y + h, x - w * 0.9, y + h, x - w, y - c * 0.4); ctx.closePath(); };
  path(); ctx.fillStyle = '#6B1F2B'; ctx.fill(); ctx.save(); ctx.clip(); ctx.beginPath(); ctx.ellipse(x, y + h * 0.95, w * 0.72, h * 0.45, 0, 0, TAU); ctx.fillStyle = '#F0828A'; ctx.fill(); if (open > 0.22) { ctx.fillStyle = '#fff'; ctx.fillRect(x - w, y - 24 - (m.mo > 0.9 ? h * 0.3 : 0), w * 2, 26); } ctx.restore(); path(); ctx.strokeStyle = INK; ctx.lineWidth = 5.5; ctx.stroke();
}
const mixP = (F, D, k) => F.map((c, i) => c.map((v, j) => lerp(v, D[i][j], k)));
/** closed shape around (cx, cy) from a front drawing and a side drawing with the same number of curves */
function shape(cx, cy, F, D, k) { const P = mixP(F, D, k); ctx.beginPath(); ctx.moveTo(cx + P[0][0], cy + P[0][1]); for (const c of P.slice(1)) ctx.bezierCurveTo(cx + c[0], cy + c[1], cx + c[2], cy + c[3], cx + c[4], cy + c[5]); ctx.closePath(); }
const CAPF = [[-90, 8], [-100, -72, -54, -101, 0, -101], [54, -101, 100, -72, 90, 8], [82, -20, 78, -40, 58, -44], [28, -60, -28, -60, -58, -44], [-78, -40, -82, -20, -90, 8]], CAPS = [[-60, 66], [-116, 26, -104, -101, 4, -101], [60, -101, 92, -68, 84, -34], [66, -56, 40, -56, 24, -36], [22, 6, 2, -22, -44, -14], [-52, 6, -36, 44, -60, 66]];
const QF = [[-64, -58], [-76, -120, -14, -142, 32, -124], [80, -132, 98, -84, 66, -54], [30, -78, -28, -74, -64, -58]], QS = [[-34, -84], [-24, -128, 44, -144, 84, -118], [118, -100, 108, -58, 82, -40], [58, -70, 10, -74, -34, -84]];
const LF = [[-90, -20], [-116, 56, -110, 108, -90, 132], [-46, 146, 46, 146, 90, 132], [110, 108, 116, 56, 90, -20], [60, -96, -60, -96, -90, -20]], LS = [[-52, -66], [-124, -30, -122, 74, -112, 134], [-92, 150, -52, 148, -34, 130], [-22, 92, -14, 56, -4, 0], [-4, -62, -24, -82, -52, -66]];
const BF = [[-80, 10], [-62, 42, -40, 38, 0, 28], [40, 38, 62, 42, 80, 10], [78, 84, 48, 126, 0, 128], [-48, 126, -78, 84, -80, 10]], BS = [[-6, 6], [4, 40, 30, 40, 58, 28], [76, 30, 86, 34, 90, 30], [98, 84, 84, 126, 50, 128], [14, 122, -6, 70, -6, 6]];
const VF = [[-60, 0], [-30, -10, 30, -10, 60, 0], [74, 10, 66, 28, 52, 28], [24, 16, -24, 16, -52, 28], [-66, 28, -74, 10, -60, 0]], VS = [[14, -2], [50, -10, 84, -2, 104, 6], [136, 18, 128, 32, 116, 31], [84, 16, 50, 10, 14, 14], [8, 10, 8, 2, 14, -2]];
function head(cx, cy, o, S) {
  const r = 86, m = S.mood, tn = clamp(S.pose.turn, 0, 1), k = tn, th = tn * 1.2, sT = Math.sin(th), lk = o.look || [0.3, 0], C = o.outfit, fy = cy + 6 + lk[1] * 4, X = (p, q = 1) => cx + r * q * Math.sin(th + p), Wd = (p) => Math.max(0, Math.cos(th + p));
  const ear = (p) => { const x = X(p, 0.98); dot(x, cy + 10, 18, SKIN, 6); ctx.beginPath(); ctx.arc(x + 1, cy + 11, 8, -Math.PI * 0.9, Math.PI * 0.5); ctx.strokeStyle = SKIN2; ctx.lineWidth = 5; ctx.stroke(); };
  // behind the head
  if (C.hairStyle === 'bun') dot(cx + lerp(0, -70, k), cy + lerp(-112, -78, k), 33, C.hair, 6);
  if (th < 0.42) ear(1.62); if (th < 0.3) ear(-1.62);
  dot(cx, cy, r, SKIN, 7);
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r - 3, 0, TAU); ctx.clip(); ctx.beginPath(); ctx.arc(cx + lerp(8, 24, k), cy - 20, r * 1.1, 0, TAU); ctx.rect(cx + 200, cy - 200, -400, 400); ctx.fillStyle = SKIN2; ctx.fill('evenodd');
  ctx.globalAlpha = 0.55; ctx.fillStyle = '#F7A99A'; for (const s of [-1, 1]) { const w = Wd(s * 0.62); if (w > 0.1) { ctx.beginPath(); ctx.ellipse(X(s * 0.62, 0.94), fy + 27, 14 * w, 8, 0, 0, TAU); ctx.fill(); } } ctx.restore();
  // eyes: the far one narrows, then disappears round the side
  const bl = Math.max(o.blink || 0, m.lid >= 0.98 ? 1 : 0); ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r - 2, 0, TAU); ctx.clip();
  for (const s of [-1, 1]) {
    const q = clamp(Wd(s * 0.37) / 0.93); if (q < 0.16) continue; const ex = X(s * 0.37, 0.93), ey = fy - 10, w = 20 * (m.eye * 0.6 + 0.4) * (0.35 + 0.65 * q), h = 25 * m.eye;
    if (bl > 0.6) { ctx.beginPath(); ctx.ellipse(ex, ey - 4, 17 * q, 17, 0, 0.18 * Math.PI, 0.82 * Math.PI); ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.stroke(); }
    else {
      ctx.beginPath(); ctx.ellipse(ex, ey, w, h, 0, 0, TAU); fs('#fff', 4.5); ctx.save(); ctx.clip(); const px = ex + (lk[0] * (1 - 0.4 * k) + 0.25 * k) * w * 0.45, py = ey + lk[1] * h * 0.4;
      ctx.beginPath(); ctx.ellipse(px, py, 11.5 * m.pup * (0.6 + 0.4 * q), 11.5 * m.pup, 0, 0, TAU); ctx.fillStyle = INK; ctx.fill(); dot(px + 3.4 * m.pup, py - 4.4 * m.pup, 3.6 * m.pup, '#fff');
      const lid = clamp(m.lid + (m.asym && s > 0 ? -0.2 * m.asym : 0) + bl * 0.6); if (lid > 0.02) { ctx.beginPath(); ctx.rect(ex - 40, ey - h - 6, 80, 6 + h * 2 * lid); ctx.fillStyle = SKIN2; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(ex - 40, ey - h + h * 2 * lid); ctx.lineTo(ex + 40, ey - h + h * 2 * lid); ctx.stroke(); }
      if (m.bot > 0.02) { ctx.beginPath(); ctx.ellipse(ex, ey + h * 1.5, w * 1.7, h * (0.5 + m.bot * 1.3), 0, 0, TAU); fs(SKIN, 4); }
      ctx.restore(); ctx.beginPath(); ctx.ellipse(ex, ey, w, h, 0, 0, TAU); ctx.strokeStyle = INK; ctx.lineWidth = 4.5; ctx.stroke();
    }
    const by = ey - h - 9 + m.by * 0.6 + (m.asym && s > 0 ? -13 * m.asym : 0), bi = m.asym && s > 0 ? -4 : m.bi; ctx.beginPath(); ctx.moveTo(ex - s * 18 * q, by + bi * 0.8); ctx.quadraticCurveTo(ex + s * 2 * q, by - 5, ex + s * 20 * q, by + m.bo * 0.8 + 2); ctx.strokeStyle = C.hair === '#E9EAEE' ? '#A9ABB3' : C.hair || INK; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.stroke();
  }
  ctx.restore();
  if (C.mask) { ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r - 3, 0, TAU); ctx.clip(); ctx.beginPath(); ctx.moveTo(cx - 100, fy + 14); ctx.quadraticCurveTo(cx + r * 0.7 * sT, fy + 2, cx + 100, fy + 14); ctx.lineTo(cx + 100, cy + 100); ctx.lineTo(cx - 100, cy + 100); ctx.closePath(); fs('#23262F', 5); ctx.restore(); }
  // mouth
  const mx = X(0.02, 0.88), mw = Math.max(0.5, Math.cos(th * 0.8)), mouth = (y) => { ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r - 2, 0, TAU); ctx.clip(); ctx.translate(mx, 0); ctx.scale(mw, 1); mouthShape(0, y, m, S.lip); ctx.restore(); };
  if (C.beard) { shape(cx, cy, BF, BS, k); fs(C.hair, 6); mouth(fy + 50); } else if (!C.mask) mouth(fy + 43);
  if (C.moustache && !C.beard && !C.mask) { ctx.save(); ctx.translate(X(0, 0.94), fy); ctx.scale(Math.max(0.55, Math.cos(th)), 1); ctx.beginPath(); ctx.moveTo(0, 24); ctx.bezierCurveTo(28, 18, 44, 34, 48, 44); ctx.bezierCurveTo(28, 38, 12, 40, 0, 35); ctx.bezierCurveTo(-12, 40, -28, 38, -48, 44); ctx.bezierCurveTo(-44, 34, -28, 18, 0, 24); fs(C.moustache, 4); ctx.restore(); }
  // nose: a small mark from the front, a real bump past the face line from the side
  { const nx = X(0, 0.97) - 5 * sT; ctx.beginPath(); ctx.moveTo(nx - 3 * (1 - sT), fy + 2 - 12 * sT); ctx.bezierCurveTo(nx + 6 + 20 * sT, fy + 2, nx + 14 + 22 * sT, fy + 20, nx + 6 * sT - 5 * (1 - sT), fy + 21); if (C.mask) { ctx.fillStyle = '#23262F'; } else ctx.fillStyle = SKIN; if (sT > 0.3) ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = lerp(4.6, 6.5, k); ctx.lineCap = 'round'; ctx.stroke(); }
  if (C.glasses) { ctx.strokeStyle = '#23263A'; ctx.lineWidth = 6; const G = [-1, 1].map((s) => [X(s * 0.37, 0.96), clamp(Wd(s * 0.37) / 0.93)]); for (const [x, q] of G) if (q > 0.2) { ctx.beginPath(); ctx.roundRect(x - 26 * q, fy - 37, 52 * q, 52, 20 * q); ctx.fillStyle = 'rgba(170,220,255,.22)'; ctx.fill(); ctx.stroke(); } ctx.beginPath(); if (G[1][1] > 0.2) { ctx.moveTo(G[0][0] + 26 * G[0][1], fy - 14); ctx.lineTo(G[1][0] - 26 * G[1][1], fy - 14); } ctx.moveTo(G[0][0] - 26 * G[0][1], fy - 14); ctx.lineTo(X(-1.5, 0.98), fy - 6); if (k < 0.3) { ctx.moveTo(G[1][0] + 26, fy - 14); ctx.lineTo(X(1.5, 0.98), fy - 6); } ctx.stroke(); }
  // hair and hats
  const HS = C.hairStyle, hat = C.cap || C.hat === 'hardhat' || C.hat === 'helmet';
  if (HS && HS !== 'bald' && HS !== 'hood' || (hat && !HS)) { shape(cx, cy, CAPF, CAPS, k); fs(C.hair, 6); if (HS === 'quiff' && !hat) { shape(cx, cy, QF, QS, k); fs(C.hair, 6); } }
  if (HS === 'bald') { for (const p of [-1.42, 1.42]) if (Math.cos(th + p) > -0.35 && k < 0.45) { ctx.beginPath(); ctx.ellipse(X(p, 1), cy - 12, 13, 27, 0, 0, TAU); fs(C.hair, 5); } if (k >= 0.45) { ctx.beginPath(); ctx.moveTo(cx - 56, cy + 66); ctx.bezierCurveTo(cx - 108, cy + 36, cx - 104, cy - 30, cx - 74, cy - 46); ctx.bezierCurveTo(cx - 54, cy - 34, cx - 52, cy - 16, cx - 30, cy - 14); ctx.bezierCurveTo(cx - 50, cy + 6, cx - 40, cy + 40, cx - 56, cy + 66); fs(C.hair, 5); } }
  if (th >= 0.3) ear(-1.62);
  if (HS === 'hood') { const hx = cx + lerp(0, 42, k); ctx.save(); ctx.beginPath(); ctx.arc(cx, cy - 2, r + 13, 0, TAU); ctx.save(); ctx.clip(); ctx.beginPath(); ctx.rect(cx - 200, cy - 200, 400, 400); ctx.ellipse(hx, cy + 6, lerp(66, 64, k), 72, 0, 0, TAU, true); ctx.fillStyle = C.top; ctx.fill('evenodd'); ctx.restore(); ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(cx, cy - 2, r + 13, 0, TAU); if (k < 0.5) ctx.stroke(); else { ctx.beginPath(); ctx.arc(cx, cy - 2, r + 13, 0.36 * Math.PI, 1.68 * Math.PI); ctx.stroke(); } ctx.beginPath(); ctx.ellipse(hx, cy + 6, lerp(66, 64, k), 72, 0, k < 0.5 ? 0 : 0.36 * Math.PI, k < 0.5 ? TAU : 1.64 * Math.PI); ctx.stroke(); ctx.restore(); }
  if (C.hat === 'hardhat') { ctx.beginPath(); ctx.moveTo(cx - 93, cy - 26); ctx.bezierCurveTo(cx - 93, cy - 126, cx + 93, cy - 126, cx + 93, cy - 26); ctx.closePath(); fs('#F4C23C', 7); rr(cx + lerp(-13, 6, k), cy - 113, 26, 80, 11); fs('#FFD968', 5); rr(cx + lerp(-108, -96, k), cy - 38, lerp(216, 232, k), 23, 11); fs('#E0A92A', 6); }
  if (C.hat === 'helmet') { ctx.beginPath(); ctx.moveTo(cx - 100, cy - 8); ctx.bezierCurveTo(cx - 106, cy - 128, cx + 106, cy - 128, cx + 100, cy - 14); ctx.quadraticCurveTo(cx + 110, cy - 8, cx + 106, cy - 2); ctx.quadraticCurveTo(cx, cy - 34, cx - 106, cy - 2); ctx.closePath(); fs(C.top, 7); ctx.strokeStyle = '#4A3626'; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(X(-1.2, 0.95), cy + 2); ctx.quadraticCurveTo(X(-0.8, 0.95), cy + 74, X(-0.05, 0.7), cy + 84); if (k < 0.35) { ctx.moveTo(X(1.2, 0.95), cy + 2); ctx.quadraticCurveTo(X(0.8, 0.95), cy + 74, X(0.05, 0.7), cy + 84); } ctx.stroke(); }
  if (C.hat === 'crown') { ctx.beginPath(); ctx.moveTo(cx - 76, cy - 46); ctx.lineTo(cx - 88, cy - 124); ctx.lineTo(cx - 44, cy - 88); ctx.lineTo(cx, cy - 142); ctx.lineTo(cx + 44, cy - 88); ctx.lineTo(cx + 88, cy - 124); ctx.lineTo(cx + 76, cy - 46); ctx.quadraticCurveTo(cx, cy - 66, cx - 76, cy - 46); fs('#F4C23C', 7); for (const q of [-0.5, 0, 0.5]) if (Wd(q) > 0.3) dot(X(q, 0.86), cy - 70, 9, q ? '#3E8AD8' : '#D8362F', 4); }
  if (C.hat === 'space') { ctx.beginPath(); ctx.arc(cx, cy, r + 24, 0, TAU); ctx.fillStyle = 'rgba(170,220,255,.20)'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 16; ctx.stroke(); ctx.strokeStyle = '#EEF2F7'; ctx.lineWidth = 8; ctx.stroke(); ctx.beginPath(); ctx.arc(cx, cy, r + 8, Math.PI * 1.08, Math.PI * 1.36); ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.stroke(); }
  if (C.cap) { const K = C.cap; ctx.save(); ctx.translate(cx, cy - 44); if (K.big) ctx.scale(1.12, 1.1); shape(0, 0, [[-92, -12], [-132, -58, -84, -98, 0, -100], [84, -98, 132, -58, 92, -12], [40, -26, -40, -26, -92, -12]], [[-90, -12], [-138, -50, -100, -94, -30, -96], [40, -108, 128, -86, 92, -12], [40, -26, -40, -26, -90, -12]], k); fs(K.top, 7);
    ctx.beginPath(); ctx.moveTo(-90, -20); ctx.quadraticCurveTo(0, -36, 90, -20); ctx.lineTo(90, 8); ctx.quadraticCurveTo(0, -9, -90, 8); ctx.closePath(); fs(K.band, 6); shape(0, lerp(-9, 2, k), VF, VS, k); fs('#15161F', 5); const bx = r * 0.86 * sT; dot(bx, -30, 13, '#F4C23C', 4); dot(bx, -30, 5, '#D8362F'); ctx.restore(); }
  if (m.tears && bl < 0.6) for (const s of [-1, 1]) { const w = Wd(s * 0.37); if (w < 0.3) continue; for (const q of [0, 0.5]) { const u = ((o.t || 0) * 0.8 + q + (s > 0 ? 0.25 : 0)) % 1; ctx.save(); ctx.globalAlpha = Math.sin(Math.PI * u) * m.tears; ctx.beginPath(); ctx.ellipse(X(s * 0.4, 0.93), fy + 20 + u * 46, 6, 10, 0, 0, TAU); fs('#7CCBF5', 3); ctx.restore(); } }
  if (o.sweat) for (const [q, sx] of [[0, -66], [1, 74], [2, -48]]) { const u = (o.t * 0.9 + q * 0.37) % 1, y = cy - 36 + u * 84, a = Math.sin(Math.PI * u) * o.sweat; ctx.save(); ctx.globalAlpha = a; ctx.translate(cx + sx, y); ctx.beginPath(); ctx.moveTo(0, -16); ctx.bezierCurveTo(13, 2, 9, 14, 0, 14); ctx.bezierCurveTo(-9, 14, -13, 2, 0, -16); fs('#7CCBF5', 3.5); ctx.restore(); }
}
function torsoPath(C, shx, shy, hx, hy, w, h, down) { ctx.beginPath(); ctx.moveTo(shx - w, shy + 14); ctx.quadraticCurveTo(shx - w + 6, shy - 14, shx - 18, shy - 18); ctx.lineTo(shx + 18, shy - 18); ctx.quadraticCurveTo(shx + w - 6, shy - 14, shx + w, shy + 14);
  ctx.quadraticCurveTo(hx + h + 6, (shy + hy) / 2, hx + h + (C.robe ? 34 : C.coat ? 12 : 0), hy + down); ctx.quadraticCurveTo(hx, hy + down + 10, hx - h - (C.robe ? 34 : C.coat ? 12 : 0), hy + down); ctx.quadraticCurveTo(hx - h - 6, (shy + hy) / 2, shx - w, shy + 14); ctx.closePath(); }
function torso(S, C, shx, shy, hx, hy, o) {
  const k = clamp(S.pose.turn, 0, 1), sT = Math.sin(k * 1.2), cf = Math.max(0.42, Math.cos(k * 1.2)), w = lerp(51, 35, k), h = lerp(37, 30, k), down = C.robe ? 168 : C.coat ? (C.uniform ? 40 : 118) : 18; torsoPath(C, shx, shy, hx, hy, w, h, down); fs(C.top, 7);
  ctx.save(); ctx.clip(); ctx.fillStyle = C.topShade; ctx.beginPath(); ctx.moveTo(shx - w - 20, shy - 30); ctx.lineTo(shx - w + 13, shy - 30); ctx.quadraticCurveTo(shx - w + 9, (shy + hy) / 2, hx - h + (C.robe ? -8 : 12), hy + down); ctx.lineTo(hx - h - 70, hy + down); ctx.closePath(); ctx.fill();
  const ax = shx + w * 0.72 * sT, bx = hx + h * 0.8 * sT, ln = (p, c, lw) => { ctx.beginPath(); p.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.stroke(); };
  ctx.save(); ctx.translate(ax, 0); ctx.scale(cf, 1); ctx.translate(-ax, 0);
  if (C.uniform) {
    ln([[ax, shy], [bx, hy + 60]], INK, 4); for (let k = 0; k < 4; k++) { const u = 0.24 + k * 0.2; dot(lerp(ax, bx, u) + 11, lerp(shy, hy + 20, u), 5.5, '#F4C23C', 2.5); }
    for (const s of [-1, 1]) { ctx.save(); ctx.translate(lerp(ax, bx, 0.36) + s * 29, lerp(shy, hy, 0.36)); rr(-15, -2, 30, 30, 4); fs(C.topShade, 3.5); rr(-17, -9, 34, 13, 4); fs(C.top, 3.5); ctx.restore(); }
    ctx.beginPath(); ctx.moveTo(ax - 26, shy - 22); ctx.lineTo(ax - 2, shy + 14); ctx.lineTo(ax - 32, shy + 10); ctx.closePath(); fs(C.trim, 4); ctx.beginPath(); ctx.moveTo(ax + 26, shy - 22); ctx.lineTo(ax + 2, shy + 14); ctx.lineTo(ax + 32, shy + 10); ctx.closePath(); fs(C.trim, 4);
    if (C.medals) for (let k = 0; k < 6; k++) { const mx = ax + 14 + (k % 3) * 15, my = shy + 34 + Math.floor(k / 3) * 26; ctx.fillStyle = ['#D8362F', '#3E7BD6', '#F4C23C'][k % 3]; ctx.fillRect(mx - 6, my - 8, 12, 9); dot(mx, my + 7, 6.5, '#F4C23C', 2.5); }
  } else {
    if (C.suit || (C.coat && !C.robe)) { ctx.beginPath(); ctx.moveTo(ax - 26, shy - 24); ctx.lineTo(ax, lerp(shy, hy, 0.62)); ctx.lineTo(ax + 26, shy - 24); ctx.closePath(); fs(C.suit ? '#fff' : '#A9D4E8', 4); }
    if (C.collar || C.tie || C.vest) { ctx.beginPath(); ctx.moveTo(ax - 24, shy - 24); ctx.lineTo(ax, shy + 18); ctx.lineTo(ax + 24, shy - 24); ctx.closePath(); fs('#fff', 4); }
    if (C.robe) { ln([[ax, shy + 14], [bx, hy + 160]], INK, 4); ctx.beginPath(); ctx.moveTo(ax - 30, shy - 22); ctx.quadraticCurveTo(ax, shy + 30, ax + 30, shy - 22); ctx.strokeStyle = C.trim || C.topShade; ctx.lineWidth = 11; ctx.stroke(); }
    if (C.coat && !C.robe) ln([[ax, lerp(shy, hy, 0.62)], [bx, hy + 118]], INK, 4);
    if (C.badge) { rr(lerp(ax, bx, 0.4) + 14, lerp(shy, hy, 0.36), 24, 30, 4); fs('#3E8AD8', 3.5); }
    if (C.number) { ctx.font = '900 62px Inter'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.save(); ctx.translate(lerp(ax, bx, 0.5), lerp(shy, hy, 0.48)); ctx.scale(o.dir < 0 ? -1 : 1, 1); ctx.fillText(C.number, 0, 0); ctx.restore(); }
    if (C.tie) { ctx.beginPath(); ctx.moveTo(ax - 8, shy - 2); ctx.lineTo(ax + 8, shy - 2); ctx.lineTo(lerp(ax, bx, 0.6) + 15, lerp(shy, hy, 0.62)); ctx.lineTo(lerp(ax, bx, 0.6), lerp(shy, hy, 0.8)); ctx.lineTo(lerp(ax, bx, 0.6) - 13, lerp(shy, hy, 0.62)); ctx.closePath(); fs(C.tie, 4); }
    if (C.vest) { ctx.beginPath(); ctx.moveTo(ax - 40, shy - 24); ctx.lineTo(ax, lerp(shy, hy, 0.45)); ctx.lineTo(ax + 40, shy - 24); ctx.lineTo(ax + 260, shy); ctx.lineTo(ax + 260, hy + 70); ctx.lineTo(ax - 260, hy + 70); ctx.lineTo(ax - 260, shy); ctx.closePath(); ctx.globalAlpha = 0.92; fs(C.vest, 4); ctx.globalAlpha = 1; }
  }
  ctx.restore();
  const by = hy - (C.coat ? 6 : 0); if (!((C.coat && !C.uniform) || (C.robe && !C.belt))) { ctx.beginPath(); ctx.moveTo(hx - 90, by - 12); ctx.lineTo(hx + 90, by - 12); ctx.lineTo(hx + 90, by + 12); ctx.lineTo(hx - 90, by + 12); ctx.closePath(); fs(C.belt || '#2B2320', 4); rr(bx - 15, by - 14, 30, 28, 5); fs('#F4C23C', 4); }
  ctx.restore();
  if (C.uniform) for (const s of [-1, 1]) { ctx.save(); if (s > 0 && k > 0.6) { ctx.restore(); continue; } ctx.translate(shx + s * lerp(39, 6, k), shy - 5); ctx.rotate(s * lerp(0.24, 0, k)); rr(-23, -9, 46, 17, 7); fs(C.trim, 4.5); ctx.fillStyle = '#F4C23C'; ctx.fillRect(-4, -4, 8, 8); ctx.restore(); }
}
/** o = { x, y, s (scale), dir, keys, lt, t, outfit, look, sweat, tremble, walk, hold:{R:fn,L:fn}, lip:[open, wide], breath, front:fn, back:fn } */
export function actor(o) {
  SKIN = o.outfit.skin || '#FFF3E2'; SKIN2 = o.outfit.skin2 || '#F1D9BC'; const S = evalKeys(o.keys, o.lt), C = o.outfit, q = S.pose; if (o.turn != null) q.turn = o.turn; const kT = clamp(q.turn, 0, 1), t = o.t, sd = o.seed || 0; S.lip = o.lip;
  const br = Math.sin(t * (o.breath || 2.1) + sd) * (o.breath ? 3.4 : 2), tr = (o.tremble || 0) * Math.sin(t * 61 + sd) * 2.6;
  // little living movements: weight shift, head follow, glances, blinks
  const sway = Math.sin(t * 0.9 + sd) * 2.2, lag = Math.exp(-S.since * 6) * Math.sin(S.since * 16) * 7, bt = (t + 1.1 + sd * 1.7) % 3.3;
  if (o.blink == null) o = { ...o, blink: bt < 0.07 ? bt / 0.07 : bt < 0.15 ? 1 - (bt - 0.07) / 0.08 : 0 };
  if (!o.look) { const g = Math.floor(t * 0.8 + sd); o = { ...o, look: [0.15 + rnd(g) * 0.5, (rnd(g + 9) - 0.5) * 0.5] }; }
  const walk = o.walk != null, wk = o.walk || 0, run = walk && !!o.run, stp = Math.sin(wk), hy = q.hy + br * 0.35 + (walk ? -Math.abs(stp) * (run ? 24 : 9) + 4 : 0), hx = q.hx + sway * 0.3 + tr * 0.4, ln = (q.lean + (run ? 15 : walk ? 4 : 0)) * Math.PI / 180, SPN = 170;
  const shx = hx + Math.sin(ln) * SPN + sway * 0.4 + tr * 0.6, shy = hy - Math.cos(ln) * SPN - br - (q.up || 0), off = [shx - 0, shy + 376];
  ctx.save(); ctx.translate(o.x, o.y);
  if (o.shadow !== 0) { ctx.save(); ctx.globalAlpha = 0.30; ctx.beginPath(); ctx.ellipse(6, 8, 118 * o.s, 17 * o.s, 0, 0, TAU); ctx.fillStyle = '#05070F'; ctx.fill(); ctx.restore(); }
  ctx.scale(o.s * (o.dir || 1), o.s); if (o.dy) ctx.translate(0, o.dy);
  if (o.back) o.back(hx, hy);
  const fR = run ? [stp * 104 + 8, -Math.max(0, Math.cos(wk)) * 74 - Math.max(0, -stp) * 34] : walk ? [Math.sin(wk) * 66, -Math.max(0, Math.cos(wk)) * 26] : q.fR, fL = run ? [-stp * 104 + 8, -Math.max(0, -Math.cos(wk)) * 74 - Math.max(0, stp) * 34] : walk ? [-Math.sin(wk) * 66, -Math.max(0, -Math.cos(wk)) * 26] : q.fL;
  const leg = (sx0, f0) => { const LL = (d) => Math.min(91, d / 2 * 1.012), sx = sx0 * lerp(1.05, 0.3, kT), small = Math.abs(f0[0]) < 40 && !walk, f = small ? [f0[0] * lerp(1, 0.42, kT) + hx * 0, f0[1]] : f0, fd = kT < 0.3 && sx0 < 0 && f0[0] < 0 ? -1 : 1, fl = lerp(0.78, 1.05, clamp(kT * 1.6)), ll = small && !o.sit ? LL(Math.hypot(f[0] - hx - sx, f[1] - 34 - hy)) : 91, k = solve(hx + sx, hy + 8, f[0], f[1] - 26, ll, ll, fd < 0 ? 1 : -1), p = [hx + sx, hy + 8, ...k]; if (small && !o.sit) { p[2] = (p[0] + p[4]) / 2; p[3] = (p[1] + p[5]) / 2; } sleeve(bone(...p), (u) => lerp(37, 34, u), C.legs, C.legsShade, -1); if (C.stripe) { ctx.save(); ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.moveTo(p[0] + 8, p[1]); ctx.quadraticCurveTo(p[2] + 10, p[3], p[4] + 7, p[5]); ctx.strokeStyle = C.stripe; ctx.lineWidth = 5; ctx.stroke(); ctx.restore(); }
    const lift = walk ? clamp(-f[1] / 26) : 0, tilt = lift * clamp(Math.atan2(p[5] - p[3], p[4] - p[2]) - Math.PI / 2, -0.35, 1.5); ctx.save(); ctx.translate(walk ? p[4] : f[0], walk ? p[5] : f[1] - 26); ctx.rotate(tilt); ctx.translate(0, 26); ctx.scale(fd * fl, 1); const bh = C.boots ? 62 : 26; ctx.beginPath(); ctx.moveTo(-22, -bh); ctx.lineTo(20, -bh); ctx.lineTo(22, -26); ctx.quadraticCurveTo(58, -24, 58, 0); ctx.lineTo(-24, 0); ctx.closePath(); fs(C.shoes, 6); ctx.beginPath(); ctx.moveTo(-24, 0); ctx.lineTo(58, 0); ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.stroke(); ctx.beginPath(); ctx.moveTo(26, -17); ctx.quadraticCurveTo(42, -17, 47, -9); ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 4; ctx.stroke(); ctx.restore(); };
  // hands that only hang are drawn first and sit half behind the trousers: no open palms, nothing turned the wrong way
  const REST = (T) => !walk && T[2] !== 'pocket' && T[2] !== 'flat' && T[2] !== 'hip' && Math.abs(T[0]) < 82 && T[1] > -266 && q.hy < -190, restAt = (side) => side > 0 ? [shx + lerp(66, 12, kT), shy + 130, shx + lerp(64, 0, kT), shy + 66] : [shx - lerp(66, 26, kT * kT), shy + 130, shx - lerp(64, 30, kT * kT), shy + 66];
  const armOf = (side, T, wv) => { const ax = shx + side * lerp(41, side > 0 ? 6 : 10, side > 0 ? kT : kT * kT), ay = shy + 13, A = q.was[side > 0 ? 'R' : 'L'], B = q.now2[side > 0 ? 'R' : 'L'], sA = settle(S.prev, kT, side), sB = settle(S.cur, kT, side);
    if (walk) { const g = side > 0 ? -Math.sin(wk) : Math.sin(wk), w = run ? [ax + g * 84 + 26, ay + 92 - Math.abs(g) * 24 - g * 30] : [ax + g * 58 + 6, ay + 138 - Math.abs(g) * 14], a = reach(ax, ay, w[0], w[1], 74, 72, 1), b = reach(ax, ay, w[0], w[1], 74, 72, -1), k = a[0] < b[0] ? a : b; return { ax, ay, k, an: Math.atan2(k[3] - k[1], k[2] - k[0]), shape: 'mitt', flip: -1 }; }
    const one = (P, st) => { if (REST(P)) { const r = restAt(side); return { k: [r[2], r[3], r[0], r[1]], an: Math.atan2(r[1] - r[3], r[0] - r[2]), tuck: 1 }; } const up = P[1] < -440 && Math.abs(P[0]) > 85 ? 1.24 : 1, k = reach(ax, ay, P[0] * up + shx + tr * 1.6, P[1] + shy + 376 + br * 0.4, 87, 85, st.el), fore = Math.atan2(k[3] - k[1], k[2] - k[0]); return { k, an: fore + st.bend }; };
    const a = one(A, sA), b = one(B, sB), u = S.moved ? S.kk : 1, d = ((b.an - a.an + Math.PI) % TAU + TAU) % TAU - Math.PI, k = a.k.map((x, i) => lerp(x, b.k[i], u)); k[2] += wv[0]; k[3] += wv[1]; const late = !S.moved || S.k > 0.45; return { ax, ay, k, an: a.an + d * u, shape: (late ? B : A)[2], flip: (late ? sB : sA).flip, tuck: (late ? b : a).tuck, T: late ? B : A }; };
  const handOf = (side, a) => { const c = Math.cos(a.an), n = Math.sin(a.an), H = o.hold && o.hold[side > 0 ? 'R' : 'L'], gx = a.k[2] + c * 24, gy = a.k[3] + n * 24; if (H && H.behind) H.fn(gx, gy, a.an); if (a.shape !== 'pocket') handAt(a.k[2] - c * 2, a.k[3] - n * 2, a.tuck ? (side < 0 ? 1.28 : Math.PI - 1.28) : a.an, a.tuck ? 'mitt' : a.shape, a.flip); if (H && !H.behind) H.fn(gx, gy, a.an); };
  const arm = (side, T, wv, noHand) => { const a = side > 0 ? AR : AL, { ax, ay, k } = a; if (!a.tuck && !noHand) handOf(side, a); sleeve(bone(ax, ay, ...k), (u) => (u < 0.7 ? lerp(32, 34, u / 0.7) : lerp(34, 30, (u - 0.7) / 0.3)), C.top, a.tuck || walk && !run ? C.topShade : null, side < 0 || kT > 0.5 ? -1 : 1, C.cuff || C.trim || '#fff');
    if (!C.uniform && !C.vest) { ctx.save(); torsoPath(C, shx, shy, hx, hy, lerp(51, 35, kT) - 2, lerp(37, 30, kT), 18); ctx.clip(); ctx.beginPath(); ctx.arc(ax - side * 2 * (1 - kT), ay - 3, Math.abs((a.T || [99])[0]) < 72 && !a.tuck ? 15 : 21, 0, TAU); ctx.fillStyle = C.top; ctx.fill(); ctx.restore(); } };
  const wa = walk ? Math.sin(wk) * 46 : 0, wl = [-wa * -1, Math.abs(wa) * -0.3], wr = [-wa, Math.abs(wa) * -0.3];
  const h = q.head, hxx = shx + 6 * kT + h[0] + tr, hyy = shy - 100 + h[1] + lag * 0.35 - br * 0.4, hrot = (h[2] + lag * 0.35 + (o.lip && o.lip[0] > 0.1 ? Math.sin(t * 7) * 2.2 : 0) + Math.sin(t * 1.1 + sd) * 0.9) * Math.PI / 180;
  if (C.hairStyle === 'long' && !(C.hat === 'space')) { ctx.save(); ctx.translate(hxx, hyy + 80); ctx.rotate(hrot * 0.6); shape(0, -80, LF, LS, kT); fs(C.hair, 6); ctx.restore(); }
  const LA = [wl[0] + lag * -0.5, wl[1] + lag], RA = [wr[0] + lag * 0.5, wr[1] + lag], both = kT < 0.42 || q.now.front || q.now.cross, AL = armOf(-1, q.L, LA), AR = armOf(1, q.R, RA), above = (a) => !walk && a.T[1] < -440 && Math.abs(a.T[0]) > 85, high = (T) => T[1] < -372; if (!both) { if (AL.tuck) handOf(-1, AL); arm(-1, q.L, LA); } else if (AL.tuck) handOf(-1, AL); if (AR.tuck && kT < 0.42) handOf(1, AR); if (both && above(AL)) arm(-1, q.L, LA); if (above(AR)) arm(1, q.R, RA); leg(-18, fL); leg(18, fR); if (AR.tuck && kT >= 0.42) handOf(1, AR); torso(S, C, shx, shy, hx, hy, o);
  // neck + head
  const nx = shx + 2, ny = shy - 10; ctx.beginPath(); ctx.moveTo(nx, ny); ctx.lineTo(nx + 2, ny - 22); ctx.strokeStyle = INK; ctx.lineWidth = 34; ctx.lineCap = 'butt'; ctx.stroke(); ctx.strokeStyle = SKIN2; ctx.lineWidth = 22; ctx.stroke();
  if (both && !high(q.L) && !above(AL)) arm(-1, q.L, LA); if (!high(q.R) && !q.now.cross && !above(AR)) arm(1, q.R, RA);
  ctx.save(); ctx.translate(hxx, hyy + 80); ctx.rotate(hrot); head(0, -80, o, S); ctx.restore();
  if (o.frontMid) o.frontMid(hx, hy);
  if (q.now.cross) arm(1, q.R, RA); if (both && high(q.L) && !above(AL)) arm(-1, q.L, LA); if (high(q.R) && !q.now.cross && !above(AR)) arm(1, q.R, RA);
  if (o.front) o.front(hx, hy);
  ctx.restore();
}
