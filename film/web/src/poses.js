// Every pose of the 2D people, and how arms settle in it. Used by all 2D looks, so a fix here is a fix everywhere.
import { clamp, lerp, TAU } from './lib.js'; import { reach, elbow, wrist, thumbSide } from './hands.js'; const PI = Math.PI, D = PI / 180;
// ───────── poses. [x, y, hand, wrist angle in degrees (optional)], measured like the classic poses; elbows are never written down, they are solved
export const P0 = { lean: 0, hx: 0, hy: -206, head: [0, 0, 0, 0], R: [66, -218, 'rest', 84], L: [-66, -218, 'rest', 96], fR: [32, 0], fL: [-32, 0] };
export const ACT = {
  stand: {},
  mug: { R: [96, -318, 'grip', -14], head: [3, 1, 2, 0] }, sip: { R: [84, -388, 'grip', -150], head: [0, -2, -5, 0.12] },
  jump: { hy: -250, fR: [58, -40], fL: [-62, -58], R: [122, -512, 'wave', -66], L: [-122, -512, 'wave', -114], head: [0, -10, 0, 0.16] },
  recoil: { lean: -10, hx: -12, R: [112, -404, 'stop', -72], L: [-108, -398, 'open', -112], head: [-9, -2, -5, 0.05], fR: [54, 0], fL: [-50, 0] },
  stare: { lean: 3, R: [64, -226, 'fist', 82], L: [-64, -226, 'fist', 98], head: [6, 2, 0, -0.05] },
  think: { R: [66, -384, 'think', -124], L: [36, -286, 'fist', -6], head: [4, 3, 5, 0.12], lean: 1, front: 1 },
  reach: { lean: 8, hx: 6, R: [152, -322, 'explain', -8], L: [-72, -240, 'rest', 100], head: [12, 3, 2, 0], fR: [60, 0], fL: [-46, 0] },
  pullback: { lean: -4, R: [120, -374, 'stop', -78], L: [-62, -240, 'rest', 100], head: [-5, -1, -2, 0] },
  count5: { R: [124, -470, 'wave', -82], L: [-64, -226, 'rest', 98], head: [3, 0, 4, 0.05], lean: 1 },
  point: { lean: 4, R: [146, -392, 'point', -6], L: [-64, -232, 'fist', 98], head: [7, 0, 1, 0] },
  hips: { R: [62, -240, 'fist', 128], L: [-62, -240, 'fist', 52], head: [0, -2, 0, 0.04] },
  crossed: { R: [-26, -292, 'flat', -168], L: [30, -282, 'fist', -8], head: [0, 0, -2, 0], cross: 1 },
  phone: { R: [98, -412, 'grip', -100], L: [-64, -230, 'rest', 98], head: [3, 1, 4, 0], lean: 1 },
  shrug: { R: [132, -334, 'explain', -24], L: [-132, -334, 'explain', -156], head: [0, 9, 7, 0.06], up: 8 },
  hope: { R: [24, -286, 'flat', -112], L: [-14, -284, 'flat', -68], head: [0, -5, -3, 0.24], front: 1 },
  yell: { lean: 11, hx: 14, R: [158, -384, 'point', -4], L: [-78, -262, 'fist', 112], head: [18, 2, 4, 0], fR: [64, 0], fL: [-54, 0] },
  showbook: { lean: 6, hx: 6, R: [138, -326, 'grip', -10], L: [84, -312, 'grip', -6], head: [10, 1, 2, -0.1], fR: [54, 0] },
  sag: { lean: 7, hy: -198, R: [62, -206, 'rest', 88], L: [-48, -206, 'rest', 94], head: [13, 13, 9, -0.34] },
  sit: { hy: -138, hx: -8, fR: [112, 0], fL: [70, 0], R: [78, -196, 'flat', 14], L: [52, -192, 'flat', 14], head: [4, 0, 1, 0] },
  sittense: { hy: -138, hx: -8, lean: 9, fR: [112, 0], fL: [70, 0], R: [96, -204, 'fist', 26], L: [66, -204, 'fist', 26], head: [14, 5, 3, -0.14] },
  slump: { hy: -132, hx: 4, lean: -14, fR: [146, 0], fL: [92, 0], R: [46, -168, 'rest', 60], L: [-104, -196, 'rest', 110], head: [-18, 6, -14, 0.2] },
  facepalm: { R: [86, -430, 'flat', -158], L: [-62, -232, 'rest', 98], head: [8, 10, 8, -0.3], lean: 4 },
  cheer: { hy: -222, R: [98, -530, 'fist', -78], L: [-98, -530, 'fist', -102], head: [0, -8, 2, 0.2] },
  explain: { R: [128, -326, 'explain', -18], L: [-62, -236, 'rest', 98], head: [5, 0, 2, 0], lean: 2 },
  present: { R: [140, -420, 'explain', -46], L: [-118, -306, 'explain', -168], head: [2, -4, -3, 0.1] },
  thumbs: { R: [116, -350, 'thumbs', -8], L: [-64, -228, 'rest', 98], head: [4, 0, 3, 0.05] },
  pockets: { R: [52, -214, 'pocket', 88], L: [-52, -214, 'pocket', 92], head: [0, 0, 0, 0], hide: 1 },
  cover: { R: [70, -412, 'flat', -152], L: [-60, -236, 'rest', 98], head: [0, 2, 0, 0] },
  heart: { R: [58, -318, 'flat', -160], L: [-64, -230, 'rest', 98], head: [0, -2, -3, 0.08] },
};
/** the same gestures while sitting: 'sit_think', 'sit_heart' and so on. Only the hips and feet change, the arms stay as they are. */
export const seatAll = (A) => { for (const n of Object.keys(ACT)) if (!/^(sit|slump|stand|jump|recoil|sag|pockets|hips|stare)/.test(n)) A[`sit_${n}`] = { ...A[n], hy: -138, hx: -8, lean: (A[n].lean || 0) * 0.5, fR: [112, 0], fL: [70, 0], head: A[n].head || [4, 0, 1, 0] }; return A; };
seatAll(ACT);
/** where the wrists, elbows and thumbs settle in a pose; found once per pose so nothing flips while it moves */
const SET = new Map();
export function settle(name, turn, side, sh = 42, own = null) { const key = `${name}|${Math.round(turn * 8)}|${side}|${sh}|${own ? 'own' : ''}`; if (SET.has(key)) return SET.get(key); const p = { ...P0, ...(ACT[name] || {}) }, T = own || (side > 0 ? p.R : p.L), ln = p.lean * D, shx = p.hx + Math.sin(ln) * 170, shy = p.hy - Math.cos(ln) * 170 - (p.up || 0), ax = shx + side * lerp(sh, 5, clamp(turn)), ay = shy + 14, tx = T[0] + shx, ty = T[1] + shy + 376, low = own && Math.abs(T[0]) > 90 && ty > ay + 24 && turn < 0.5, el = low ? (reach(ax, ay, tx, ty, 86, 84, 1)[1] > reach(ax, ay, tx, ty, 86, 84, -1)[1] ? 1 : -1) : elbow(ax, ay, tx, ty, 86, 84, side, turn), k = reach(ax, ay, tx, ty, 86, 84, el), fore = Math.atan2(k[3] - k[1], k[2] - k[0]), an = wrist(fore, T[3] == null ? null : T[3] * D); const v = { el, bend: ((an - fore + PI) % TAU + TAU) % TAU - PI, flip: thumbSide(an, side, turn) }; SET.set(key, v); return v; }
export const reachOf = (name) => { const p = { ...P0, ...(ACT[name] || {}) }; return [Math.min(p.L[0], p.R[0]) - 70, Math.max(p.L[0], p.R[0]) + 70 + p.lean * 3, -Math.min(p.R[1], p.L[1], -600) + 60]; };
