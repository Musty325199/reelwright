// Stickman 2.0: a dressed stick character with bent limbs, real hands, clothes, springy pose changes and lip movement.
// Local units: feet at y = 0, about 600 tall, facing right (+x). actor() places, scales and mirrors it.
import { ctx, clamp, lerp, rnd, TAU } from './lib.js';
export const INK = '#1D1E29';
let SKIN = '#FFF3E2', SKIN2 = '#F1D9BC';
const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
const fs = (fill, w = 6) => { ctx.fillStyle = fill; ctx.fill(); if (w) { ctx.strokeStyle = INK; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.stroke(); } };
const dot = (x, y, r, c, w = 0) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); fs(c, w); };

// ───────── poses: hands and feet are targets, elbows and knees are solved. [x, y, hand shape, elbow side]
const P0 = { lean: 0, hx: 0, hy: -206, head: [0, 0, 0], R: [70, -206, 'rest', -1], L: [-70, -206, 'rest', 1], fR: [34, 0], fL: [-34, 0], turn: 0.35 };
export const POSES = {
  stand: {},
  mug: { R: [92, -318, 'grip', 1], head: [4, 2, 2] },
  sip: { R: [58, -402, 'grip', 1], head: [2, -4, -7] },
  jump: { hy: -250, fR: [62, -34], fL: [-66, -52], R: [132, -520, 'open', 1], L: [-132, -520, 'open', -1], head: [0, -14, -4], turn: 0.1 },
  recoil: { lean: -11, hx: -14, R: [118, -404, 'open', 1], L: [-112, -398, 'open', -1], head: [-10, -4, -6], fR: [58, 0], fL: [-52, 0] },
  stare: { lean: 4, R: [58, -286, 'fist', 1], L: [-70, -240, 'fist', 1], head: [8, 2, 2] },
  think: { R: [38, -398, 'fist', 1], L: [34, -292, 'fist', 1], head: [6, 4, 6], lean: 2 },
  reach: { lean: 9, hx: 8, R: [168, -286, 'open', 1], L: [-86, -250, 'fist', 1], head: [16, 4, 4], fR: [64, 0], fL: [-48, 0] },
  pullback: { lean: -5, R: [104, -356, 'open', 1], L: [-24, -330, 'open', -1], head: [-6, -2, -4] },
  count5: { R: [172, -470, 'five', 1], L: [-52, -244, 'fist', 1], head: [4, 0, 5], lean: 2 },
  point: { lean: 5, R: [172, -416, 'point', 1], L: [-66, -238, 'fist', 1], head: [8, 0, 2] },
  hips: { R: [44, -234, 'fist', -1], L: [-44, -234, 'fist', 1], head: [0, -2, 0] },
  crossed: { R: [-34, -304, 'fist', 1], L: [40, -292, 'fist', -1], head: [0, 0, -3] },
  phone: { turn: -0.12, R: [122, -444, 'grip', 1], L: [-58, -236, 'fist', 1], head: [4, 2, 6], lean: 2 },
  shrug: { R: [146, -352, 'palm', 1], L: [-146, -352, 'palm', -1], head: [0, 8, 9], turn: 0.1 },
  hope: { R: [30, -330, 'fist', 1], L: [6, -326, 'fist', -1], head: [0, -8, -6], hy: -214 },
  yell: { lean: 13, hx: 16, R: [176, -398, 'point', 1], L: [-92, -272, 'fist', 1], head: [20, 2, 6], fR: [66, 0], fL: [-56, 0] },
  showbook: { lean: 8, hx: 8, R: [150, -330, 'grip', 1], L: [92, -318, 'grip', 1], head: [12, 0, 3], fR: [56, 0] },
  sag: { lean: 7, hy: -196, R: [66, -200, 'rest', -1], L: [-56, -200, 'rest', 1], head: [14, 16, 13] },
  sit: { hy: -138, hx: -8, fR: [112, 0], fL: [70, 0], R: [84, -186, 'fist', 1], L: [58, -180, 'fist', 1], head: [4, 0, 2] },
  sittense: { hy: -138, hx: -8, lean: 9, fR: [112, 0], fL: [70, 0], R: [104, -196, 'fist', 1], L: [70, -196, 'fist', 1], head: [16, 6, 5] },
  slump: { hy: -132, hx: 4, lean: -15, fR: [146, 0], fL: [92, 0], R: [40, -146, 'rest', 1], L: [-126, -190, 'rest', -1], head: [-22, 6, -20] },
  facepalm: { R: [34, -462, 'open', 1], L: [-52, -238, 'fist', 1], head: [10, 12, 12], lean: 4 },
};
export const M0 = { bi: 0, bo: 0, by: 0, lid: 0.10, bot: 0, eye: 1, pup: 1, mc: 0.10, mo: 0, asym: 0 };
export const MOODS = {
  calm: {}, tired: { lid: 0.42, by: 2, mc: -0.05 }, worried: { bi: -11, bo: 5, mc: -0.45, pup: 0.85 },
  scared: { bi: -15, bo: 2, by: -12, eye: 1.25, pup: 0.55, mc: -0.5, mo: 0.30, lid: 0 }, shock: { bi: -8, by: -20, eye: 1.42, pup: 0.42, mo: 1, mc: -0.1, lid: 0 },
  determined: { bi: 11, bo: -4, by: 5, lid: 0.26, mc: -0.12 }, skeptic: { bi: 7, by: 0, lid: 0.32, mc: -0.25, asym: 1 },
  relief: { bi: -9, bo: 4, by: -2, lid: 1, mc: 0.75, mo: 0.24 }, happy: { by: -9, bot: 0.35, mc: 1, mo: 0.35, lid: 0 }, hopeful: { bi: -8, by: -12, eye: 1.16, pup: 1.25, mc: 0.9, lid: 0 },
  angry: { bi: 16, bo: -8, by: 8, lid: 0.22, mc: -0.7, mo: 0.8 }, sad: { bi: -14, bo: 7, by: 1, lid: 0.36, mc: -0.7 }, awkward: { bi: -9, bo: 0, by: -4, mc: 0.35, pup: 0.8, asym: 0.5 },
};
const mixNum = (a, b, k) => a + (b - a) * k;
function mixPose(a, b, k) {
  const o = {}, A = { ...P0, ...a }, B = { ...P0, ...b };
  for (const q of ['lean', 'hx', 'hy', 'turn']) o[q] = mixNum(A[q], B[q], k);
  for (const q of ['head', 'fR', 'fL']) o[q] = A[q].map((v, i) => mixNum(v, B[q][i], k));
  for (const q of ['R', 'L']) o[q] = [mixNum(A[q][0], B[q][0], k), mixNum(A[q][1], B[q][1], k), k > 0.45 ? B[q][2] : A[q][2], mixNum(A[q][3], B[q][3], clamp(k))];
  return o;
}
/** keys: [[t, pose, mood], ...] in shot time → a springy blend at lt */
export const spring = (x, d = 0.34) => { if (x <= 0) return 0; const u = x / d; return 1 - Math.exp(-5.2 * u) * Math.cos(6.2 * u); };
export function evalKeys(keys, lt) {
  let i = 0; while (i < keys.length - 1 && keys[i + 1][0] <= lt) i++;
  const cur = keys[i], prv = keys[Math.max(0, i - 1)], k = i ? spring(lt - cur[0], cur[3] || 0.34) : 1, km = i ? clamp((lt - cur[0]) / 0.16) : 1;
  const A = { ...M0, ...MOODS[prv[2]] }, B = { ...M0, ...MOODS[cur[2]] }, mood = {}; for (const q in M0) mood[q] = mixNum(A[q], B[q], km);
  return { pose: mixPose(POSES[prv[1]], POSES[cur[1]], k), mood, moodName: cur[2], since: lt - cur[0] };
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
function shadeTube(p, w, col) { const [ax, ay, ex, ey, bx, by] = p, q = 0.42, o = w * 0.27; ctx.save(); ctx.translate(-o * 0.6, o * 0.35); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(lerp(ex, ax, q), lerp(ey, ay, q)); ctx.quadraticCurveTo(ex, ey, lerp(ex, bx, q), lerp(ey, by, q)); ctx.lineTo(bx, by); ctx.strokeStyle = col; ctx.lineWidth = w * 0.42; ctx.lineCap = 'butt'; ctx.stroke(); ctx.restore(); }
function hand(x, y, ang, shape, side) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);                                         // +x = away from the wrist, thumb on -y
  const sn = Math.sin(ang), cs = Math.cos(ang), inward = -side; if (sn * inward * Math.abs(sn) + cs * Math.abs(cs) * (shape === 'palm' ? 0.2 : 1) < 0) ctx.scale(1, -1);
  const F = shape === 'open' || shape === 'palm' ? [[-0.62, 27], [-0.2, 33], [0.2, 32], [0.58, 26]] : shape === 'five' ? [[-0.72, 34], [-0.24, 40], [0.2, 40], [0.62, 34]] : shape === 'point' ? [[-0.08, 42]] : shape === 'rest' ? [[-0.16, 27], [0.08, 29], [0.30, 26]] : [];
  const th = shape === 'five' || shape === 'open' || shape === 'palm' ? [-1.45, 27] : shape === 'rest' ? [-0.95, 19] : [-1.12, 19];
  const finger = (a, l, w) => { ctx.beginPath(); ctx.moveTo(Math.cos(a) * 8 + 8, Math.sin(a) * 10); ctx.lineTo(8 + Math.cos(a) * l, Math.sin(a) * l); ctx.lineCap = 'round'; ctx.lineWidth = w; ctx.stroke(); };
  for (const [col, dw] of [[INK, 10], [SKIN, 0]]) { ctx.strokeStyle = col; for (const [a, l] of F) finger(a, l, 11 + dw); finger(th[0], th[1], 11 + dw); ctx.beginPath(); ctx.arc(9, 0, 15 + dw / 2, 0, TAU); ctx.fillStyle = col; ctx.fill(); }
  if (shape === 'fist' || shape === 'grip' || shape === 'point') { ctx.strokeStyle = INK; ctx.lineWidth = 3.4; for (const k of [-5, 2, 9]) { ctx.beginPath(); ctx.moveTo(13, k); ctx.lineTo(22, k); ctx.stroke(); } }
  ctx.restore();
}
export function mouthShape(x, y, m, lip) {
  const open = Math.max(lip ? lip[0] : 0, m.mo), wide = lip && lip[0] > 0.08 ? lip[1] : 0.5, w = 21 + 13 * (wide - 0.35) + (m.mc > 0.5 ? 8 : 0) - (m.mo > 0.9 ? 5 : 0), c = m.mc * 13;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (open < 0.1) { ctx.beginPath(); ctx.moveTo(x - w, y - c * 0.45); ctx.quadraticCurveTo(x, y + c * 1.15, x + w, y - c * 0.45); ctx.strokeStyle = INK; ctx.lineWidth = 6.5; ctx.stroke(); return; }
  const h = 6 + open * 30, path = () => { ctx.beginPath(); ctx.moveTo(x - w, y - c * 0.4); ctx.quadraticCurveTo(x, y - (m.mo > 0.9 ? h * 0.75 : 5) - c * 0.2, x + w, y - c * 0.4); ctx.bezierCurveTo(x + w * 0.9, y + h, x - w * 0.9, y + h, x - w, y - c * 0.4); ctx.closePath(); };
  path(); ctx.fillStyle = '#6B1F2B'; ctx.fill(); ctx.save(); ctx.clip(); ctx.beginPath(); ctx.ellipse(x, y + h * 0.95, w * 0.72, h * 0.45, 0, 0, TAU); ctx.fillStyle = '#F0828A'; ctx.fill(); if (open > 0.22) { ctx.fillStyle = '#fff'; ctx.fillRect(x - w, y - 24 - (m.mo > 0.9 ? h * 0.3 : 0), w * 2, 26); } ctx.restore(); path(); ctx.strokeStyle = INK; ctx.lineWidth = 5.5; ctx.stroke();
}
function head(cx, cy, o, S) {
  const r = 86, m = S.mood, tn = S.pose.turn, lk = o.look || [0.3, 0]; const fx = cx + r * tn * 0.72, fy = cy + 6 + lk[1] * 4, C = o.outfit;
  if (C.hairBack) { ctx.beginPath(); ctx.ellipse(cx - 34, cy + 14, 78, 84, 0, 0, TAU); fs(C.hair, 6); }
  // ear, skull, soft shade and cheek
  dot(cx - r * 0.72, cy + 10, 17, SKIN, 6); dot(cx, cy, r, SKIN, 7);
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r - 3, 0, TAU); ctx.clip(); ctx.beginPath(); ctx.arc(cx + 26, cy - 22, r * 1.12, 0, TAU); ctx.rect(cx + 200, cy - 200, -400, 400); ctx.fillStyle = SKIN2; ctx.fill('evenodd');
  ctx.globalAlpha = 0.55; ctx.fillStyle = '#F7A99A'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(fx + s * 47, fy + 26, 13, 8, 0, 0, TAU); ctx.fill(); } ctx.restore();
  // eyes
  const bl = Math.max(o.blink || 0, m.lid >= 0.98 ? 1 : 0);
  for (const s of [-1, 1]) {
    const ex = fx + s * 29 * (1 - Math.abs(tn) * 0.12), ey = fy - 10, w = 19 * (m.eye * 0.6 + 0.4), h = 25 * m.eye;
    if (bl > 0.6) { ctx.beginPath(); ctx.arc(ex, ey - 4, 17, 0.18 * Math.PI, 0.82 * Math.PI); ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.stroke(); }
    else {
      ctx.beginPath(); ctx.ellipse(ex, ey, w, h, 0, 0, TAU); fs('#fff', 4.5); ctx.save(); ctx.clip();
      const px = ex + lk[0] * w * 0.42, py = ey + lk[1] * h * 0.4; dot(px, py, 11.5 * m.pup, INK); dot(px + 3.6 * m.pup, py - 4.4 * m.pup, 3.6 * m.pup, '#fff');
      const lid = clamp(m.lid + (m.asym && s > 0 ? -0.2 * m.asym : 0) + bl * 0.6); if (lid > 0.02) { ctx.beginPath(); ctx.rect(ex - 40, ey - h - 6, 80, 6 + h * 2 * lid); ctx.fillStyle = SKIN2; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(ex - 40, ey - h + h * 2 * lid); ctx.lineTo(ex + 40, ey - h + h * 2 * lid); ctx.stroke(); }
      if (m.bot > 0.02) { ctx.beginPath(); ctx.ellipse(ex, ey + h * 1.5, w * 1.7, h * (0.5 + m.bot * 1.3), 0, 0, TAU); fs(SKIN, 4); }
      ctx.restore(); ctx.beginPath(); ctx.ellipse(ex, ey, w, h, 0, 0, TAU); ctx.strokeStyle = INK; ctx.lineWidth = 4.5; ctx.stroke();
    }
    const by = ey - h - 9 + m.by * 0.6 + (m.asym && s > 0 ? -13 * m.asym : 0), bi = m.asym && s > 0 ? -4 : m.bi; ctx.beginPath(); ctx.moveTo(ex - s * 18, by + bi * 0.8); ctx.quadraticCurveTo(ex + s * 2, by - 5, ex + s * 20, by + m.bo * 0.8 + 2); ctx.strokeStyle = C.hair === '#E9EAEE' ? '#A9ABB3' : C.hair || INK; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.stroke();
  }
  if (C.glasses) { ctx.strokeStyle = '#23263A'; ctx.lineWidth = 6; for (const s of [-1, 1]) { ctx.beginPath(); ctx.roundRect(fx + s * 29 - 25, fy - 37, 50, 52, 20); ctx.fillStyle = 'rgba(170,220,255,.22)'; ctx.fill(); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(fx - 5, fy - 14); ctx.lineTo(fx + 5, fy - 14); ctx.moveTo(fx - 54, fy - 14); ctx.lineTo(cx - r + 10, fy - 4); ctx.stroke(); }
  // nose, moustache, mouth
  ctx.beginPath(); ctx.moveTo(fx + 1, fy + 6); ctx.quadraticCurveTo(fx + 13, fy + 17, fx + 2, fy + 20); ctx.strokeStyle = INK; ctx.lineWidth = 4.6; ctx.stroke();
  if (!C.mask && !C.beard) mouthShape(fx + 2, fy + 43, m, S.lip);
  if (C.moustache && !C.beard && !C.mask) { ctx.beginPath(); ctx.moveTo(fx + 2, fy + 24); ctx.bezierCurveTo(fx + 30, fy + 18, fx + 46, fy + 34, fx + 50, fy + 44); ctx.bezierCurveTo(fx + 30, fy + 38, fx + 14, fy + 40, fx + 2, fy + 35); ctx.bezierCurveTo(fx - 10, fy + 40, fx - 26, fy + 38, fx - 46, fy + 44); ctx.bezierCurveTo(fx - 42, fy + 34, fx - 26, fy + 18, fx + 2, fy + 24); fs(C.moustache, 4); }
  // hair / hat
  if (C.hairStyle === 'crop') { ctx.beginPath(); ctx.arc(cx, cy, r + 3, Math.PI * 0.93, Math.PI * 1.93); ctx.quadraticCurveTo(cx + 58, cy - 40, cx + 20, cy - 44); ctx.quadraticCurveTo(cx - 30, cy - 50, cx - 48, cy - 18); ctx.quadraticCurveTo(cx - 62, cy - 4, cx - 66, cy + 24); ctx.closePath(); fs(C.hair, 6); }
  if (C.hairStyle === 'quiff') { ctx.beginPath(); ctx.moveTo(cx - 84, cy + 8); ctx.bezierCurveTo(cx - 108, cy - 84, cx - 36, cy - 128, cx + 26, cy - 112); ctx.bezierCurveTo(cx + 84, cy - 122, cx + 100, cy - 70, cx + 72, cy - 46); ctx.bezierCurveTo(cx + 40, cy - 66, cx - 10, cy - 38, cx - 50, cy - 44); ctx.bezierCurveTo(cx - 62, cy - 24, cx - 62, cy - 4, cx - 84, cy + 8); fs(C.hair, 6); }
  if (C.hairStyle === 'bun') { dot(cx - 50, cy - 86, 34, C.hair, 6); ctx.beginPath(); ctx.arc(cx, cy, r + 4, Math.PI * 0.86, Math.PI * 1.97); ctx.bezierCurveTo(cx + 60, cy - 50, cx + 30, cy - 62, cx - 6, cy - 58); ctx.bezierCurveTo(cx - 44, cy - 50, cx - 62, cy - 14, cx - 64, cy + 30); ctx.closePath(); fs(C.hair, 6); }
  if (C.hairStyle === 'long') { ctx.beginPath(); ctx.arc(cx, cy, r + 5, Math.PI * 0.80, Math.PI * 1.98); ctx.bezierCurveTo(cx + 62, cy - 52, cx + 26, cy - 60, cx - 8, cy - 54); ctx.bezierCurveTo(cx - 48, cy - 44, cx - 62, cy - 10, cx - 60, cy + 40); ctx.bezierCurveTo(cx - 56, cy + 80, cx - 70, cy + 112, cx - 98, cy + 108); ctx.bezierCurveTo(cx - 112, cy + 84, cx - 98, cy + 60, cx - 74, cy + 50); ctx.closePath(); fs(C.hair, 6); }
  if (C.hairStyle === 'bald') { ctx.beginPath(); ctx.arc(cx, cy, r + 2, Math.PI * 0.90, Math.PI * 1.14); ctx.quadraticCurveTo(cx - 60, cy - 10, cx - 62, cy + 26); ctx.closePath(); fs(C.hair, 5); }
  if (C.hairStyle === 'hood') { ctx.beginPath(); ctx.arc(cx, cy - 2, r + 9, Math.PI * 0.72, Math.PI * 2.02); ctx.bezierCurveTo(cx + 66, cy - 58, cx + 20, cy - 62, cx - 20, cy - 52); ctx.bezierCurveTo(cx - 58, cy - 34, cx - 60, cy + 20, cx - 40, cy + 74); ctx.closePath(); fs(C.top, 6); }
  if (C.mask) { ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r - 3, 0, TAU); ctx.clip(); ctx.beginPath(); ctx.moveTo(cx - 90, fy + 14); ctx.quadraticCurveTo(fx, fy + 2, cx + 100, fy + 14); ctx.lineTo(cx + 100, cy + 100); ctx.lineTo(cx - 90, cy + 100); ctx.closePath(); fs('#23262F', 5); ctx.restore(); }
  if (C.beard) { ctx.save(); ctx.beginPath(); ctx.moveTo(cx - 70, cy + 18); ctx.quadraticCurveTo(cx - 40, cy + 40, fx - 34, fy + 36); ctx.quadraticCurveTo(fx, fy + 22, fx + 36, fy + 34); ctx.quadraticCurveTo(cx + 78, cy + 30, cx + 80, cy + 20); ctx.quadraticCurveTo(cx + 66, cy + 118, cx + 8, cy + 128); ctx.quadraticCurveTo(cx - 58, cy + 112, cx - 70, cy + 18); fs(C.hair, 6); ctx.restore(); mouthShape(fx + 2, fy + 50, m, S.lip); }
  if (C.hat === 'hardhat') { ctx.beginPath(); ctx.moveTo(cx - 92, cy - 26); ctx.bezierCurveTo(cx - 92, cy - 124, cx + 92, cy - 124, cx + 92, cy - 26); ctx.closePath(); fs('#F4C23C', 7); rr(cx - 104, cy - 36, 224, 22, 11); fs('#E0A92A', 6); rr(cx - 12, cy - 112, 26, 78, 10); fs('#FFD968', 5); }
  if (C.hat === 'helmet') { ctx.beginPath(); ctx.moveTo(cx - 98, cy - 10); ctx.bezierCurveTo(cx - 104, cy - 126, cx + 98, cy - 130, cx + 98, cy - 24); ctx.quadraticCurveTo(cx + 108, cy - 14, cx + 106, cy - 8); ctx.quadraticCurveTo(cx, cy - 40, cx - 104, cy - 2); ctx.closePath(); fs(C.top, 7); ctx.beginPath(); ctx.moveTo(cx - 74, cy); ctx.quadraticCurveTo(cx - 60, cy + 70, cx + 10, cy + 86); ctx.strokeStyle = '#4A3626'; ctx.lineWidth = 8; ctx.stroke(); }
  if (C.hat === 'crown') { ctx.beginPath(); ctx.moveTo(cx - 76, cy - 46); ctx.lineTo(cx - 88, cy - 124); ctx.lineTo(cx - 44, cy - 88); ctx.lineTo(cx, cy - 142); ctx.lineTo(cx + 44, cy - 88); ctx.lineTo(cx + 90, cy - 124); ctx.lineTo(cx + 78, cy - 46); ctx.quadraticCurveTo(cx, cy - 66, cx - 76, cy - 46); fs('#F4C23C', 7); for (const k of [-40, 0, 42]) dot(cx + k, cy - 70, 9, k ? '#3E8AD8' : '#D8362F', 4); }
  if (C.hat === 'space') { ctx.beginPath(); ctx.arc(cx, cy, r + 24, 0, TAU); ctx.fillStyle = 'rgba(170,220,255,.20)'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 16; ctx.stroke(); ctx.strokeStyle = '#EEF2F7'; ctx.lineWidth = 8; ctx.stroke(); ctx.beginPath(); ctx.arc(cx, cy, r + 8, Math.PI * 1.08, Math.PI * 1.36); ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.stroke(); }
  if (C.cap) { const K = C.cap;
    ctx.beginPath(); ctx.arc(cx, cy, r + 2, Math.PI * 0.90, Math.PI * 1.16); ctx.lineTo(cx - 60, cy - 26); ctx.lineTo(cx - 64, cy + 24); ctx.closePath(); fs(C.hair, 5);
    ctx.save(); ctx.translate(cx + 2, cy - 44); ctx.rotate(-0.05); if (K.big) ctx.scale(1.14, 1.12);
    ctx.beginPath(); ctx.moveTo(-86, -14); ctx.bezierCurveTo(-140, -52, -108, -90, -40, -92); ctx.bezierCurveTo(10, -112, 74, -108, 116, -74); ctx.bezierCurveTo(132, -46, 110, -26, 88, -14); ctx.closePath(); fs(K.top, 7);
    ctx.save(); ctx.clip(); ctx.beginPath(); ctx.ellipse(-60, -20, 96, 40, -0.2, 0, TAU); ctx.fillStyle = K.shade; ctx.fill(); ctx.restore();
    ctx.beginPath(); ctx.moveTo(-88, -20); ctx.quadraticCurveTo(0, -38, 90, -20); ctx.lineTo(90, 8); ctx.quadraticCurveTo(0, -10, -88, 8); ctx.closePath(); fs(K.band, 6);
    ctx.beginPath(); ctx.moveTo(-34, -1); ctx.quadraticCurveTo(36, -12, 92, 4); ctx.quadraticCurveTo(128, 18, 118, 30); ctx.quadraticCurveTo(50, 8, -34, 14); ctx.closePath(); fs('#15161F', 5); ctx.beginPath(); ctx.moveTo(30, 0); ctx.quadraticCurveTo(80, 4, 104, 19); ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 4; ctx.stroke();
    dot(30, -26, 13, '#F4C23C', 4); dot(30, -26, 5, '#D8362F'); ctx.restore(); }
  if (C.headset) { ctx.beginPath(); ctx.arc(cx, cy - 4, r + 11, Math.PI * 1.02, Math.PI * 1.8); ctx.strokeStyle = INK; ctx.lineWidth = 17; ctx.lineCap = 'round'; ctx.stroke(); ctx.strokeStyle = '#5A6478'; ctx.lineWidth = 8; ctx.stroke(); rr(cx - 84, cy - 18, 38, 58, 17); fs('#39435A', 6); ctx.beginPath(); ctx.moveTo(cx - 64, cy + 38); ctx.quadraticCurveTo(cx - 34, cy + 82, fx - 26, fy + 58); ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.stroke(); dot(fx - 26, fy + 58, 9, INK); }
  // sweat drops that slide down
  if (o.sweat) for (const [k, sx] of [[0, -66], [1, 74], [2, -48]]) { const u = (o.t * 0.9 + k * 0.37) % 1, y = cy - 36 + u * 84, a = Math.sin(Math.PI * u) * o.sweat; ctx.save(); ctx.globalAlpha = a; ctx.translate(cx + sx + (k === 2 ? 0 : 0), y); ctx.beginPath(); ctx.moveTo(0, -16); ctx.bezierCurveTo(13, 2, 9, 14, 0, 14); ctx.bezierCurveTo(-9, 14, -13, 2, 0, -16); fs('#7CCBF5', 3.5); ctx.restore(); }
}
function torso(S, C, shx, shy, hx, hy) {
  const w = 50, h = 37, down = C.robe ? 168 : C.coat ? (C.uniform ? 40 : 118) : 18; ctx.beginPath(); ctx.moveTo(shx - w, shy + 14); ctx.quadraticCurveTo(shx - w + 6, shy - 14, shx - 18, shy - 18); ctx.lineTo(shx + 18, shy - 18); ctx.quadraticCurveTo(shx + w - 6, shy - 14, shx + w, shy + 14);
  ctx.quadraticCurveTo(hx + h + 6, (shy + hy) / 2, hx + h + (C.robe ? 34 : C.coat ? 12 : 0), hy + down); ctx.quadraticCurveTo(hx, hy + down + 10, hx - h - (C.robe ? 34 : C.coat ? 12 : 0), hy + down); ctx.quadraticCurveTo(hx - h - 6, (shy + hy) / 2, shx - w, shy + 14); ctx.closePath(); fs(C.top, 7);
  ctx.save(); ctx.clip(); ctx.fillStyle = C.topShade; ctx.beginPath(); ctx.moveTo(shx - w - 20, shy - 30); ctx.lineTo(shx - 26, shy - 30); ctx.quadraticCurveTo(shx - 34, (shy + hy) / 2, hx - 18, hy + 60); ctx.lineTo(hx - h - 40, hy + 60); ctx.closePath(); ctx.fill();
  const tx = 15 * S.pose.turn * 2, ax = shx + tx, bx = hx + tx * 0.8, ln = (p, c, lw) => { ctx.beginPath(); p.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.stroke(); };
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
    if (C.number) { ctx.font = '900 62px Inter'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.fillText(C.number, lerp(ax, bx, 0.5), lerp(shy, hy, 0.48)); }
    if (C.tie) { ctx.beginPath(); ctx.moveTo(ax - 8, shy - 2); ctx.lineTo(ax + 8, shy - 2); ctx.lineTo(lerp(ax, bx, 0.6) + 15, lerp(shy, hy, 0.62)); ctx.lineTo(lerp(ax, bx, 0.6), lerp(shy, hy, 0.8)); ctx.lineTo(lerp(ax, bx, 0.6) - 13, lerp(shy, hy, 0.62)); ctx.closePath(); fs(C.tie, 4); }
    if (C.vest) { ctx.beginPath(); ctx.moveTo(ax - 40, shy - 24); ctx.lineTo(ax, lerp(shy, hy, 0.45)); ctx.lineTo(ax + 40, shy - 24); ctx.lineTo(ax + 120, shy); ctx.lineTo(ax + 120, hy + 70); ctx.lineTo(ax - 120, hy + 70); ctx.lineTo(ax - 120, shy); ctx.closePath(); ctx.globalAlpha = 0.92; fs(C.vest, 4); ctx.globalAlpha = 1; }
  }
  const by = hy - (C.coat ? 6 : 0); if (!((C.coat && !C.uniform) || (C.robe && !C.belt))) { ctx.beginPath(); ctx.moveTo(hx - 90, by - 12); ctx.lineTo(hx + 90, by - 12); ctx.lineTo(hx + 90, by + 12); ctx.lineTo(hx - 90, by + 12); ctx.closePath(); fs(C.belt || '#2B2320', 4); rr(bx - 15, by - 14, 30, 28, 5); fs('#F4C23C', 4); }
  ctx.restore();
  if (C.uniform) for (const s of [-1, 1]) { ctx.save(); ctx.translate(shx + s * 38, shy - 5); ctx.rotate(s * 0.24); rr(-23, -9, 46, 17, 7); fs(C.trim, 4.5); ctx.fillStyle = '#F4C23C'; ctx.fillRect(-4, -4, 8, 8); ctx.restore(); }
}
/** o = { x, y, s (scale), dir, keys, lt, t, outfit, look, sweat, tremble, walk, hold:{R:fn,L:fn}, lip:[open, wide], breath, front:fn, back:fn } */
export function actor(o) {
  SKIN = o.outfit.skin || '#FFF3E2'; SKIN2 = o.outfit.skin2 || '#F1D9BC'; const S = evalKeys(o.keys, o.lt), C = o.outfit, q = S.pose, t = o.t, sd = o.seed || 0; S.lip = o.lip;
  const br = Math.sin(t * (o.breath || 2.1) + sd) * (o.breath ? 3.4 : 2), tr = (o.tremble || 0) * Math.sin(t * 61 + sd) * 2.6;
  // little living movements: weight shift, head follow, glances, blinks
  const sway = Math.sin(t * 0.9 + sd) * 2.2, lag = Math.exp(-S.since * 6) * Math.sin(S.since * 16) * 7, bt = (t + 1.1 + sd * 1.7) % 3.3;
  if (o.blink == null) o = { ...o, blink: bt < 0.07 ? bt / 0.07 : bt < 0.15 ? 1 - (bt - 0.07) / 0.08 : 0 };
  if (!o.look) { const g = Math.floor(t * 0.8 + sd); o = { ...o, look: [0.15 + rnd(g) * 0.5, (rnd(g + 9) - 0.5) * 0.5] }; }
  const walk = o.walk != null, wk = o.walk || 0, hy = q.hy + br * 0.35 + (walk ? -Math.abs(Math.sin(wk)) * 9 + 4 : 0), hx = q.hx + sway * 0.3 + tr * 0.4, ln = (q.lean + (walk ? 4 : 0)) * Math.PI / 180, SPN = 170;
  const shx = hx + Math.sin(ln) * SPN + sway * 0.4 + tr * 0.6, shy = hy - Math.cos(ln) * SPN - br, off = [shx - 0, shy + 376];
  ctx.save(); ctx.translate(o.x, o.y);
  if (o.shadow !== 0) { ctx.save(); ctx.globalAlpha = 0.30; ctx.beginPath(); ctx.ellipse(6, 8, 118 * o.s, 17 * o.s, 0, 0, TAU); ctx.fillStyle = '#05070F'; ctx.fill(); ctx.restore(); }
  ctx.scale(o.s * (o.dir || 1), o.s); if (o.dy) ctx.translate(0, o.dy);
  if (o.back) o.back(hx, hy);
  const fR = walk ? [Math.sin(wk) * 66, -Math.max(0, Math.cos(wk)) * 26] : q.fR, fL = walk ? [-Math.sin(wk) * 66, -Math.max(0, -Math.cos(wk)) * 26] : q.fL;
  const leg = (sx, f) => { const k = solve(hx + sx, hy + 8, f[0], f[1] - 26, 91, 91, -1), p = [hx + sx, hy + 8, ...k]; tube(p, 30, C.legs); shadeTube(p, 30, C.legsShade); if (C.stripe) { ctx.save(); ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.moveTo(p[0] + 8, p[1]); ctx.quadraticCurveTo(p[2] + 10, p[3], p[4] + 7, p[5]); ctx.strokeStyle = C.stripe; ctx.lineWidth = 5; ctx.stroke(); ctx.restore(); }
    ctx.save(); ctx.translate(f[0], f[1]); const bh = C.boots ? 62 : 26; ctx.beginPath(); ctx.moveTo(-22, -bh); ctx.lineTo(20, -bh); ctx.lineTo(22, -26); ctx.quadraticCurveTo(58, -24, 58, 0); ctx.lineTo(-24, 0); ctx.closePath(); fs(C.shoes, 6); ctx.beginPath(); ctx.moveTo(-24, 0); ctx.lineTo(58, 0); ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.stroke(); ctx.beginPath(); ctx.moveTo(26, -17); ctx.quadraticCurveTo(42, -17, 47, -9); ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 4; ctx.stroke(); ctx.restore(); };
  const arm = (side, T, wv) => { const ax = shx + side * 42, ay = shy + 13, tx = T[0] + off[0] + wv[0] + tr * 1.6, ty = T[1] + off[1] + 0 + wv[1] + br * 0.4, k = solve(ax, ay, tx, ty, 88, 86, side > 0 ? (T[3] >= 0 ? 1 : -1) * (tx > ax ? 1 : 1) : (T[3] >= 0 ? 1 : -1));
    const p = [ax, ay, ...k], an = Math.atan2(p[5] - p[3], p[4] - p[2]), wx = p[4] - Math.cos(an) * 4, wy = p[5] - Math.sin(an) * 4; tube([p[0], p[1], p[2], p[3], wx, wy], 25, C.top); shadeTube(p, 25, C.topShade);
    const drawHold = o.hold && o.hold[side > 0 ? 'R' : 'L']; if (drawHold && drawHold.behind) drawHold.fn(p[4] + Math.cos(an) * 14, p[5] + Math.sin(an) * 14, an);
    ctx.save(); ctx.translate(p[4], p[5]); ctx.rotate(an); rr(-14, -17, 14, 34, 5); fs(C.cuff || C.trim || '#fff', 5); ctx.restore(); if (drawHold && !drawHold.behind) drawHold.fn(p[4] + Math.cos(an) * 14, p[5] + Math.sin(an) * 14, an); hand(p[4], p[5], T[2] === 'palm' ? an - side * 0.5 : an, T[2], side); };
  const wa = walk ? Math.sin(wk) * 46 : 0, wl = [-wa * -1, Math.abs(wa) * -0.3], wr = [-wa, Math.abs(wa) * -0.3];
  arm(-1, q.L, [wl[0] + lag * -0.5, wl[1] + lag]); leg(-18, fL); leg(18, fR); torso(S, C, shx, shy, hx, hy);
  // neck + head
  const nx = shx + 4, ny = shy - 10; ctx.beginPath(); ctx.moveTo(nx, ny); ctx.lineTo(nx + 2, ny - 22); ctx.strokeStyle = INK; ctx.lineWidth = 34; ctx.lineCap = 'butt'; ctx.stroke(); ctx.strokeStyle = SKIN2; ctx.lineWidth = 22; ctx.stroke();
  const h = q.head, hxx = shx + 6 + h[0] + tr, hyy = shy - 100 + h[1] + lag * 0.35 - br * 0.4; ctx.save(); ctx.translate(hxx, hyy + 80); ctx.rotate((h[2] + lag * 0.35 + (o.lip && o.lip[0] > 0.1 ? Math.sin(t * 7) * 2.2 : 0) + Math.sin(t * 1.1 + sd) * 0.9) * Math.PI / 180); head(0, -80, o, S); ctx.restore();
  if (o.frontMid) o.frontMid(hx, hy);
  arm(1, q.R, [wr[0] + lag * 0.5, wr[1] + lag]);
  if (o.front) o.front(hx, hy);
  ctx.restore();
}
