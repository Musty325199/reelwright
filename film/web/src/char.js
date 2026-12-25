// How blocky people move: poses, walking, sitting, looking. Their bodies and faces are in rbx.js.
import * as THREE from 'three'; export { THREE };
import { clamp, rnd } from './lib.js'; import { MOODS, M0, spring } from './rig.js';
/** everything in the place is made of the same soft plastic as the people */
export const M = (c, e) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.52, envMapIntensity: 0.6, ...(e ? { emissive: e } : {}) });
const GC = {};
export function rb(w, h, d, r = 0.12) { const key = [w, h, d, r].join(); if (GC[key]) return GC[key]; const g = new THREE.BoxGeometry(2, 2, 2, 5, 5, 5), p = g.attributes.position, nn = g.attributes.normal, H = [w / 2, h / 2, d / 2]; r = Math.min(r, ...H); const mp = (u, k) => { const a = Math.abs(u), s = Math.sign(u); return s * (a > 0.9 ? H[k] : a > 0.5 ? H[k] - r * 0.3 : H[k] - r); }, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { const q = [mp(p.getX(i), 0), mp(p.getY(i), 1), mp(p.getZ(i), 2)], c = q.map((x, k) => clamp(x, -H[k] + r, H[k] - r)); v.set(q[0] - c[0], q[1] - c[1], q[2] - c[2]); if (v.lengthSq() < 1e-9) v.set(nn.getX(i), nn.getY(i), nn.getZ(i)); v.normalize(); p.setXYZ(i, c[0] + v.x * r, c[1] + v.y * r, c[2] + v.z * r); nn.setXYZ(i, v.x, v.y, v.z); } return (GC[key] = g); }
export function add(par, geo, mat, x = 0, y = 0, z = 0, sh = 1) { const m = new THREE.Mesh(geo, mat.isMaterial ? mat : M(mat)); m.position.set(x, y, z); if (sh) m.castShadow = m.receiveShadow = true; par.add(m); return m; }
const A = (f = 0.05, o = 0.12, e = 0.2, h = 'rest', w = 1, i = 0) => ({ f, o, e, h, w, i });
const SKIN0 = 1; const P0 = { y: 0, tx: 0, hx: 0, hy: 0, hz: 0, R: A(), L: A(), lR: [0, 0], lL: [0, 0] };
export const POSES = {
  stand: {}, mug: { R: A(0.35, 0.1, 1.35, 'fist') }, sip: { R: A(0.95, -0.12, 1.75, 'fist'), hx: -0.12 },
  jump: { y: 1.5, R: A(0.2, 2.6, 0.35, 'open', 0), L: A(0.2, 2.6, 0.35, 'open', 0), lR: [0.55, 0.7], lL: [-0.15, 0.9], hx: -0.18 },
  recoil: { tx: -0.2, R: A(0.95, 0.55, 1.6, 'open', 2), L: A(0.95, 0.55, 1.6, 'open', 2), lR: [0.35, 0.1], lL: [-0.3, 0.1], hx: -0.08 },
  stare: { tx: 0.06, R: A(0.25, 0.1, 0.7, 'fist'), L: A(0.25, 0.1, 0.7, 'fist'), hx: -0.12 }, lookup: { tx: -0.04, hx: -0.38 },
  reach: { tx: 0.2, R: A(1.3, 0.1, 0.25, 'open', 2), L: A(-0.2, 0.15, 0.5, 'fist'), lR: [0.35, 0.12], lL: [-0.3, 0.05], hx: 0.12 }, pullback: { tx: -0.06, R: A(0.95, 0.1, 1.35, 'open', 2), L: A(0.6, 0.1, 1.5, 'fist'), hx: 0.02 },
  hips: { R: A(0.12, 0.82, 0.12, 'fist', 1, 1.62), L: A(0.12, 0.82, 0.12, 'fist', 1, 1.62) }, count5: { R: A(0.35, 2.35, 0.3, 'open', 0), L: A(-0.1, 0.3, 0.7, 'fist'), hz: 0.08 }, point: { R: A(0.35, 1.75, 0.05, 'point', 0), L: A(-0.1, 0.3, 0.7, 'fist'), hy: 0.35 },
  phone: { R: A(0.95, 0.42, 2.2, 'fist'), L: A(0.1, 0.2, 0.8, 'fist'), hz: -0.08 }, shrug: { R: A(0.35, 0.75, 1.35, 'open', 0), L: A(0.35, 0.75, 1.35, 'open', 0), hz: 0.18 }, hope: { R: A(0.62, 0.12, 1.5, 'fist', 1, 0.86), L: A(0.62, 0.12, 1.5, 'fist', 1, 0.86), hx: -0.28 },
  yell: { tx: 0.24, R: A(1.55, 0.1, 0.15, 'point'), L: A(-0.3, 0.3, 0.5, 'fist'), lR: [0.4, 0.15], lL: [-0.35, 0] }, showbook: { tx: 0.1, R: A(0.85, 0.12, 0.62, 'fist'), L: A(0.85, 0.12, 0.62, 'fist') }, cheer: { y: 0.5, R: A(0.1, 2.75, 0.2, 'open', 0), L: A(0.1, 2.75, 0.2, 'open', 0), hx: -0.1 },
  crossed: { R: A(0.95, -0.1, 1.35, 'fist', 1, 0.95), L: A(0.8, -0.1, 1.45, 'fist', 1, 0.95), hz: -0.04 }, think: { R: A(1.05, 0.0, 2.05, 'fist', 1, 0.45), L: A(0.75, 0.0, 1.3, 'fist', 1, 0.9), hx: 0.08, hz: 0.1 }, sag: { tx: 0.16, R: A(0, 0.1, 0.12), L: A(0, 0.1, 0.12), hx: 0.36 }, facepalm: { tx: 0.08, R: A(1.35, 0.05, 1.95, 'open', 1, 0.5), L: A(-0.1, 0.3, 0.7, 'fist'), hx: 0.3 },
  sit: { y: -1.38, R: A(0.5, 0.0, 0.65, 'rest', 2), L: A(0.5, 0.0, 0.65, 'rest', 2), lR: [1.5, 1.5], lL: [1.5, 1.5] }, sittense: { y: -1.38, tx: 0.3, R: A(0.62, 0.0, 0.62, 'rest', 2), L: A(0.62, 0.0, 0.62, 'rest', 2), lR: [1.5, 1.5], lL: [1.5, 1.5], hx: -0.25 }, slump: { y: -1.5, tx: -0.3, R: A(-0.1, 0.55, 0.1, 'rest'), L: A(-0.1, 0.55, 0.1, 'rest'), lR: [1.3, 0.85], lL: [1.3, 1.05], hx: -0.42, hz: 0.14 },
};
const mix = (a, b, k) => a + (b - a) * k;
function pose(a, b, k) { const X = { ...P0, ...POSES[a], ...BA[a] }, Y = { ...P0, ...POSES[b], ...BA[b] }, o = {}; for (const q of ['y', 'tx', 'hx', 'hy', 'hz']) o[q] = mix(X[q], Y[q], k); for (const q of ['R', 'L']) o[q] = { f: mix(X[q].f, Y[q].f, k), o: mix(X[q].o, Y[q].o, k), e: Math.max(0, mix(X[q].e, Y[q].e, k)), w: mix(X[q].w, Y[q].w, k), i: mix(X[q].i, Y[q].i, k), h: k > 0.4 ? Y[q].h : X[q].h }; for (const q of ['lR', 'lL']) o[q] = X[q].map((v, i) => mix(v, Y[q][i], k)); return o; }
/** block arms are wide and hang straight; bent ones come further in so the hands still meet the face or the chest */
const BA = { crossed: { R: A(0.62, -0.02, 1.5, 'fist', 0, 1.18), L: A(0.5, -0.02, 1.35, 'fist', 0, 1.2) }, think: { R: A(0.98, -0.05, 2.05, 'fist', 0, 0.62), L: A(0.5, 0, 1.45, 'fist', 0, 1.15) }, hope: { R: A(0.55, 0, 1.55, 'fist', 0, 0.86), L: A(0.55, 0, 1.55, 'fist', 0, 0.86) }, facepalm: { R: A(1.25, 0, 1.95, 'open', 0, 0.66) }, hips: { R: A(0.05, 0.62, 0.1, 'fist', 0, 1.35), L: A(0.05, 0.62, 0.1, 'fist', 0, 1.35) } };
/** sitting while gesturing: the arms of the pose, the seat of 'sit' */
for (const n of Object.keys(POSES)) if (!/^(sit|slump|stand|jump|recoil|sag|hips|stare)/.test(n)) { POSES[`sit_${n}`] = { ...POSES[n], y: -1.38, tx: (POSES[n].tx || 0) * 0.5, lR: [1.5, 1.5], lL: [1.5, 1.5] }; if (BA[n]) BA[`sit_${n}`] = BA[n]; }
const blockArm = (q) => (q.h === 'rest' && Math.abs(q.f) < 0.2 && q.o < 0.3 ? { ...q, o: 0.035, e: 0.06, w: 0 } : { ...q, w: 0 });
/** a = { keys: [[sec, pose, mood]], x, y, z, yaw, look, lip, tremble, walk } evaluated at shot time lt, film time t */
export function act(c, a, lt, t) {
  const K = a.keys; let i = 0; while (i < K.length - 1 && K[i + 1][0] <= lt) i++; const cur = K[i], prv = K[Math.max(0, i - 1)], since = lt - cur[0], k = i ? spring(since, cur[3] || 0.34) : 1, km = i ? clamp(since / 0.16) : 1, p = pose(prv[1], cur[1], k), X = { ...M0, ...MOODS[prv[2]] }, Y = { ...M0, ...MOODS[cur[2]] }, m = {}; for (const q in M0) m[q] = mix(X[q], Y[q], km);
  const sd = a.seed || 0, br = Math.sin(t * (a.breath || 2.1) + sd) * (a.breath ? 0.035 : 0.018), tr = a.tremble ? Math.sin(t * 63 + sd) * 0.022 : 0, sw = Math.sin(t * 0.9 + sd) * 0.02, lag = Math.exp(-since * 6) * Math.sin(since * 16) * 0.12;
  c.root.visible = true; c.root.position.set(a.x || 0, a.y || 0, a.z || 0); c.root.rotation.y = a.yaw || 0; c.body.position.set(tr, Math.max(p.y, -3) + 0, 0); c.tor.scale.y = 1 + br; c.tor.rotation.set(p.tx + sw * 0.5, sw, tr * 0.6);
  c.head.rotation.set(p.hx + lag * 0.5 + (a.lip && a.lip[0] > 0.1 ? Math.sin(t * 8) * 0.04 : 0), p.hy + (a.hy || 0) + Math.sin(t * 0.7 + sd) * 0.05, p.hz + sw + tr); for (const [n, ar] of [['R', c.aR], ['L', c.aL]]) { const q = blockArm(p[n]); ar.sh.rotation.set(-q.f + tr * 1.5 + lag * 0.4, 0, ar.s * q.o + sw); ar.el.rotation.set(-q.e - br * 2, 0, -ar.s * q.i); const H = c.hands[n]; for (const g in H.G) H.G[g].visible = g === q.h; H.hn.rotation.y = -ar.s * q.w * Math.PI / 2; }
  if (a.walk != null) { const w = Math.sin(a.walk), v = Math.cos(a.walk); c.body.position.y += Math.abs(v) * 0.12; c.lR.hp.rotation.x = -w * 0.62; c.lL.hp.rotation.x = w * 0.62; c.lR.kn.rotation.x = Math.max(0, -v) * 0.8; c.lL.kn.rotation.x = Math.max(0, v) * 0.8; if (!a.hold) c.aR.sh.rotation.x = w * 0.6; c.aL.sh.rotation.x = -w * 0.6; } else {
  const leg = a.jitter ? Math.abs(Math.sin(t * 17)) * 0.10 : 0; c.lR.hp.rotation.x = -p.lR[0] - leg; c.lR.kn.rotation.x = p.lR[1] + leg; c.lL.hp.rotation.x = -p.lL[0]; c.lL.kn.rotation.x = p.lL[1]; }
  const g = Math.floor(t * 0.8 + sd), bt = (t + 1.1 + sd * 1.7) % 3.3, blink = bt < 0.13 ? 1 : 0; c.now = t; c.face(c, m, a.look || [rnd(g) * 0.7 - 0.35, (rnd(g + 9) - 0.5) * 0.5], a.lip, blink);
}
