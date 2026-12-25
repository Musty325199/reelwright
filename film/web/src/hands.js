// One set of hands for every 2D look. A hand is a wrist, a palm, a thumb and four fingers with two joints each; every shape below is only angles.
// Units: wrist at (0, 0), fingers towards +x, thumb on -y, palm about 38 wide. hand() places it; settle() decides how a wrist may bend.
import { ctx, clamp, lerp, TAU } from './lib.js';
const B = [[31, -13], [35, -4.5], [33.5, 5], [28.5, 13.5]], LEN = [[18, 16], [20, 18], [18, 16], [15, 12]];
// f: four fingers [angle at the knuckle, angle after the joint, length share]; th: thumb [angle, angle, length share]; fold: fingers curled into the palm (index first)
export const SHAPES = {
  open: { f: [[-0.34, -0.3, 1], [-0.09, -0.07, 1], [0.15, 0.15, 1], [0.42, 0.42, 1]], th: [-1.0, -0.62, 1] },
  wave: { f: [[-0.42, -0.38, 1], [-0.12, -0.1, 1.02], [0.18, 0.2, 1], [0.5, 0.54, 1]], th: [-1.15, -0.78, 1.05] },
  stop: { f: [[-0.09, -0.07, 1], [-0.02, -0.02, 1.02], [0.05, 0.05, 1], [0.14, 0.13, 1]], th: [-0.95, -0.5, 1] },
  explain: { f: [[-0.16, 0.06, 1], [-0.05, 0.16, 1], [0.05, 0.26, 1], [0.17, 0.4, 0.95]], th: [-0.95, -0.72, 1], crease: 1 },
  rest: { f: [[-0.02, 0.5, 0.92], [0.04, 0.66, 0.92], [0.1, 0.8, 0.88], [0.18, 0.95, 0.85]], th: [-0.62, -0.08, 0.95] },
  relax: { f: [[0.1, 0.5, 0.55], [0.12, 0.55, 0.58], [0.14, 0.6, 0.55], [0.16, 0.7, 0.5]], th: [-0.45, 0.2, 0.8] },
  point: { f: [[-0.05, -0.03, 1.08]], fold: [1, 2, 3], th: [-0.42, 0.55, 0.95], over: 1 },
  fist: { f: [], fold: [0, 1, 2, 3], th: [-0.35, 0.95, 1.05], over: 1 },
  grip: { f: [], fold: [0, 1, 2, 3], th: [-0.62, 0.12, 1.05], over: 1 },
  thumbs: { f: [], fold: [0, 1, 2, 3], th: [-1.42, -1.62, 1.18] },
  think: { f: [[-0.62, -0.2, 0.86]], fold: [1, 2, 3], th: [-1.12, -0.86, 1.05] },
  pinch: { f: [[-0.3, 0.62, 0.95], [0.08, 0.5, 0.95], [0.2, 0.55, 0.92], [0.36, 0.6, 0.9]], th: [-0.72, 0.42, 1.12] },
  flat: { f: [[-0.05, 0.12, 0.95], [0, 0.16, 0.95], [0.05, 0.2, 0.92], [0.1, 0.26, 0.9]], th: [-0.5, -0.1, 0.9] },
};
SHAPES.five = SHAPES.wave; SHAPES.palm = SHAPES.explain;
const tip = (b, a1, l1, a2, l2) => { const m = [b[0] + Math.cos(a1) * l1, b[1] + Math.sin(a1) * l1]; return [b, m, [m[0] + Math.cos(a2) * l2, m[1] + Math.sin(a2) * l2]]; };
const line = (p, w, c) => { ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); if (p.length > 2) { const [a, m, b] = p; ctx.lineTo(lerp(m[0], a[0], 0.35), lerp(m[1], a[1], 0.35)); ctx.quadraticCurveTo(m[0], m[1], lerp(m[0], b[0], 0.35), lerp(m[1], b[1], 0.35)); ctx.lineTo(b[0], b[1]); } else ctx.lineTo(p[1][0], p[1][1]); ctx.lineWidth = w; ctx.strokeStyle = c; ctx.lineCap = ctx.lineJoin = 'round'; ctx.stroke(); };
const mix2 = (A, Z, k) => (A && Z ? A.map((v, i) => lerp(v, Z[i], k)) : k < 0.5 ? A : Z);
/** o = { x, y, ang, shape, flip (1 or -1: which side the thumb is on), skin, shade, ink, ol (outline), size, from, k (blend from another shape) } */
export function hand(o) {
  const S0 = SHAPES[o.shape] || SHAPES.rest, S1 = o.from && o.k < 1 ? SHAPES[o.from] : null, same = S1 && S1.f.length === S0.f.length && !S0.fold === !S1.fold, S = same ? { ...S0, f: S0.f.map((f, i) => mix2(S1.f[i], f, o.k)), th: mix2(S1.th, S0.th, o.k) } : S0;
  const ol = o.ol ?? 5, ink = o.ink || '#1D1E29', w = o.fw || 12.4, tw = w + 1.6, inner = Math.max(2.6, ol * 0.62);
  ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.ang); ctx.scale(o.size || 1, (o.size || 1) * (o.flip || 1));
  const F = S.f.map((f, i) => tip(B[i], f[0], LEN[i][0] * f[2], f[1], LEN[i][1] * f[2])).map((p, i) => [p, i === 3 ? w * 0.9 : w]), base = [[9, -10], [30, -4]];
  const TH = tip([S.over ? 7 : 8, -12], S.th[0], 17 * S.th[2], S.th[1], 15 * S.th[2]), fold = (S.fold || []).map((i) => [[20, B[i][1] * 0.92 + 0.6], [37 - (i === 3 ? 4 : i === 0 ? 1.5 : 0), B[i][1] * 0.98 + 0.6]]);
  const palm = (g) => { ctx.beginPath(); ctx.moveTo(-7, -11 - g); ctx.bezierCurveTo(4, -15 - g, 14, -21 - g, 30, -20 - g); ctx.bezierCurveTo(41 + g, -18 - g, 42 + g, 14 + g, 31, 20 + g); ctx.bezierCurveTo(18, 21 + g, 6, 17 + g, -7, 12 + g); ctx.closePath(); };
  // one dark outline round the whole hand
  for (const [p, q] of F) line(p, q + ol * 2, ink); for (const p of fold) line(p, w + ol * 2, ink); line(TH, tw + ol * 2, ink); palm(ol); ctx.fillStyle = ink; ctx.fill();
  // fingers from the little one up, each with a thin line of its own, then the palm over their roots
  const thumb = () => { line(TH, tw + inner * 2, ink); line(TH, tw, o.skin); };
  if (!S.over) thumb();
  for (let i = F.length - 1; i >= 0; i--) { const [p, q] = F[i]; line(p, q + inner * 2, ink); line(p, q, o.skin); }
  palm(0); ctx.fillStyle = o.skin; ctx.fill();
  if (o.shade) { ctx.save(); palm(0); ctx.clip(); ctx.beginPath(); ctx.ellipse(10, 24, 34, 13, 0.06, 0, TAU); ctx.fillStyle = o.shade; ctx.fill(); ctx.restore(); }
  for (const p of fold.reverse()) { line(p, w + inner * 2, ink); line(p, w, o.skin); }
  if (fold.length) { ctx.save(); palm(-1); ctx.clip(); ctx.beginPath(); ctx.rect(-10, -24, 31, 50); ctx.fillStyle = o.skin; ctx.fill(); if (o.shade) { ctx.beginPath(); ctx.ellipse(6, 24, 30, 12, 0.06, 0, TAU); ctx.fillStyle = o.shade; ctx.fill(); } ctx.restore(); }
  if (S.over) thumb(); else { ctx.save(); ctx.beginPath(); ctx.moveTo(TH[0][0] - 3, TH[0][1] + 3); ctx.quadraticCurveTo(17, -9, 21, -2); ctx.strokeStyle = ink; ctx.lineWidth = inner; ctx.lineCap = 'round'; ctx.stroke(); line([[TH[0][0] + 1, TH[0][1] + 1], [lerp(TH[0][0], TH[1][0], 0.7), lerp(TH[0][1], TH[1][1], 0.7)]], tw, o.skin); ctx.restore(); }
  if (S.crease) { ctx.beginPath(); ctx.moveTo(13, 9); ctx.quadraticCurveTo(24, 8, 30, 1); ctx.strokeStyle = o.shade || ink; ctx.lineWidth = inner; ctx.lineCap = 'round'; ctx.stroke(); }
  ctx.restore();
}
/** two bones from the shoulder to the wrist: the target is pulled in when it is out of reach, and never so close that the arm folds flat */
export function reach(ax, ay, bx, by, L1, L2, sign) {
  let dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1; const hi = (L1 + L2) * 0.985, lo = Math.abs(L1 - L2) + 46, dd = clamp(d, lo, hi); bx = ax + dx * dd / d; by = ay + dy * dd / d;
  const a = Math.acos(clamp((L1 * L1 + dd * dd - L2 * L2) / (2 * L1 * dd), -1, 1)) * sign, b = Math.atan2(by - ay, bx - ax) + a; return [ax + Math.cos(b) * L1, ay + Math.sin(b) * L1, bx, by];
}
/** which way the elbow goes: down and away from the body, and backwards when we see the side */
export function elbow(ax, ay, bx, by, L1, L2, side, turn) { const out = lerp(side, -1, clamp(turn)), up = clamp((ay - by) / 160); let best = 1, bs = -1e9; for (const s of [1, -1]) { const k = reach(ax, ay, bx, by, L1, L2, s), v = (k[0] - ax) * out * (1 + 0.5 * up) + (k[1] - ay) * 0.75; if (v > bs) { bs = v; best = s; } } return best; }
/** the angle a wrist can really take: near the forearm, up to about 65 degrees either way */
export const wrist = (fore, want) => { if (want == null) return fore; let d = ((want - fore + Math.PI) % TAU + TAU) % TAU - Math.PI; return fore + clamp(d, -1.15, 1.15); };
/** thumb towards the body or upwards; seen from the side it points forward */
export const thumbSide = (ang, side, turn) => { const wx = lerp(-side, 0.9, clamp(turn)) * 0.9, wy = -0.62, tx = Math.sin(ang), ty = -Math.cos(ang); return tx * wx + ty * wy >= 0 ? 1 : -1; };
