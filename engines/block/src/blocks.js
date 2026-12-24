// Block-people engine v2: rounded blocky characters with expressive faces (blink, talk, emotions), soft blob shadows,
// many animations, moods (day / sunset / night / room), sets (town, room). Original designs, not Roblox assets.
import * as THREE from 'three';
export { THREE };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
export const eio = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ---------- moods
export const MOODS = {
  day:    { sky: ['#5fb4f5', '#b9e4ff', '#ffeccf'], fog: 0xcfeaff, fn: 90, ff: 260, hemi: [0xffffff, 0xd8cdb8, 2.35], sun: [0xfff2d6, 1.9, [18, 40, 60]], emis: 0, grade: null },
  sunset: { sky: ['#3a2c6b', '#f2765a', '#ffd08a'], fog: 0xf0a98a, fn: 60, ff: 230, hemi: [0xffd2a8, 0x7a5a6a, 1.15], sun: [0xffa564, 1.7, [-60, 22, 30]], emis: 0.55, grade: 'rgba(255,130,50,0.20)' },
  night:  { sky: ['#03061a', '#0d1a45', '#27386f'], fog: 0x0b1330, fn: 35, ff: 170, hemi: [0x8fa8ff, 0x161c3a, 0.8], sun: [0x8fa8ff, 0.55, [-30, 50, 30]], emis: 1, grade: 'rgba(30,60,170,0.26)' },
  room:   { sky: ['#1d1726', '#2a2230', '#3a2d3b'], fog: 0x241c2c, fn: 60, ff: 200, hemi: [0xffe6c4, 0x4a3a3a, 1.25], sun: [0xffd9a8, 0.9, [20, 40, 30]], emis: 0.2, grade: 'rgba(255,170,90,0.12)' },
  dawn:   { sky: ['#6b8fd6', '#ffb88a', '#ffe9b8'], fog: 0xffd9b0, fn: 60, ff: 230, hemi: [0xffe6c8, 0x8a7a6a, 1.3], sun: [0xffc58a, 1.5, [-50, 30, 40]], emis: 0.3, grade: 'rgba(255,170,100,0.14)' },
};
export function makeStage(canvas, { w, h, aa = 1 }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !!aa, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(w, h, false);
  const scene = new THREE.Scene();
  const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1.4); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.4); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(50, w / h, 0.5, 700);
  const skyCache = {}, windowMats = [], lampGlows = [];
  const gt = document.createElement('canvas'); gt.width = gt.height = 128; const gg = gt.getContext('2d'); const grd = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,0.45)'); grd.addColorStop(1, 'rgba(255,255,255,0)'); gg.fillStyle = grd; gg.fillRect(0, 0, 128, 128);
  const glowTex = new THREE.CanvasTexture(gt);
  const glow = (color, size, pos, op = 1) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: op })); sp.scale.set(size, size, 1); sp.position.set(...pos); scene.add(sp); return sp; };
  const sky = new THREE.Group(); scene.add(sky);
  const sp = []; for (let i = 0; i < 220; i++) { const a = hash(i) * 6.283, e = 0.12 + hash(i + 500) * 1.2, r = 480; sp.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.6, sizeAttenuation: false, fog: false })); sky.add(stars);
  const moon = new THREE.Mesh(new THREE.CircleGeometry(20, 32), new THREE.MeshBasicMaterial({ color: 0xf6f2dc, fog: false })); moon.position.set(-90, 150, -440); sky.add(moon);
  const moonGlow = glow(0xbcd0ff, 190, [-90, 150, -441], 0.55); const sunGlow = glow(0xffa860, 420, [70, 38, -445], 0.9); const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(24, 32), new THREE.MeshBasicMaterial({ color: 0xffe6b0, fog: false })); sunDisc.position.set(70, 38, -444); sky.add(sunDisc);
  const stage = { renderer, scene, camera, w, h, hemi, sun, windowMats, lampGlows, glow, mood: null };
  stage.setMood = (name) => {
    if (stage.mood === name) return; stage.mood = name; const m = MOODS[name];
    if (!skyCache[name]) {
      const g = document.createElement('canvas'); g.width = 4; g.height = 256; const c = g.getContext('2d');
      const gr = c.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, m.sky[0]); gr.addColorStop(0.6, m.sky[1]); gr.addColorStop(1, m.sky[2]);
      c.fillStyle = gr; c.fillRect(0, 0, 4, 256); skyCache[name] = new THREE.CanvasTexture(g);
    }
    scene.background = skyCache[name]; scene.fog = new THREE.Fog(m.fog, m.fn, m.ff);
    hemi.color.set(m.hemi[0]); hemi.groundColor.set(m.hemi[1]); hemi.intensity = m.hemi[2];
    sun.color.set(m.sun[0]); sun.intensity = m.sun[1]; sun.position.set(...m.sun[2]);
    for (const wm of windowMats) wm.emissiveIntensity = m.emis;
    const night = name === 'night', dawn = name === 'dawn' || name === 'sunset';
    stars.visible = night; moon.visible = night; moonGlow.visible = night; sunGlow.visible = dawn; sunDisc.visible = dawn;
    for (const g of lampGlows) g.material.opacity = night ? 0.95 : dawn ? 0.35 : name === 'room' ? 0 : 0.08;
  };
  stage.setMood('day');
  return stage;
}

const M = (color) => new THREE.MeshLambertMaterial({ color });
// rounded box: a segmented box with its corners pulled onto a sphere of radius r
function rbox(w, h, d, r = 0.14) {
  const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3), p = g.attributes.position, v = new THREE.Vector3(), inner = new THREE.Vector3();
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); inner.set(clamp(v.x, -hx, hx), clamp(v.y, -hy, hy), clamp(v.z, -hz, hz));
    const dv = v.clone().sub(inner); if (dv.lengthSq() > 1e-9) dv.normalize().multiplyScalar(r); p.setXYZ(i, inner.x + dv.x, inner.y + dv.y, inner.z + dv.z);
  }
  g.computeVertexNormals(); return g;
}
const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
export { M, rbox };

// ---------- faces: drawn on a canvas per character, redrawn only when its state changes
const EMO = ['happy', 'sad', 'shock', 'angry', 'scared', 'smug', 'neutral', 'cry'];
function drawFace(ctx, skin, emo, blink, mouth) {
  ctx.fillStyle = skin; ctx.fillRect(0, 0, 128, 128);
  const ink = '#1b1b22'; ctx.fillStyle = ink; ctx.strokeStyle = ink; ctx.lineCap = 'round'; ctx.lineWidth = 7;
  const eye = (x, h) => { if (blink) { ctx.fillRect(x - 9, 62, 18, 4); } else { ctx.fillRect(x - 7, 62 - h / 2, 14, h); ctx.fillStyle = '#fff'; ctx.fillRect(x - 2, 62 - h / 2 + 2, 4, 4); ctx.fillStyle = ink; } };
  const brow = (x1, y1, x2, y2) => { ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); };
  let eh = 22;
  if (emo === 'shock' || emo === 'scared') eh = 30; if (emo === 'smug') eh = 14; if (emo === 'sad' || emo === 'cry') eh = 20; if (emo === 'angry') eh = 18;
  eye(40, eh); eye(88, eh);
  if (emo === 'happy') { brow(30, 40, 50, 38); brow(78, 38, 98, 40); }
  else if (emo === 'sad' || emo === 'cry') { brow(30, 44, 50, 36); brow(78, 36, 98, 44); }
  else if (emo === 'angry') { brow(30, 34, 52, 46); brow(76, 46, 98, 34); }
  else if (emo === 'shock' || emo === 'scared') { brow(30, 32, 50, 30); brow(78, 30, 98, 32); }
  else if (emo === 'smug') { brow(30, 42, 50, 40); brow(78, 34, 98, 40); }
  else { brow(32, 42, 50, 42); brow(78, 42, 96, 42); }
  if (emo === 'cry') { ctx.fillStyle = '#6bc4ff'; ctx.fillRect(34, 76, 7, 18); ctx.fillRect(87, 76, 7, 18); ctx.fillStyle = ink; }
  // mouth
  const mo = mouth;   // 0 closed .. 1 wide open
  ctx.lineWidth = 6;
  if (mo > 0.15) { ctx.fillStyle = '#4a1018'; const hh = 8 + mo * 26; ctx.beginPath(); ctx.ellipse(64, 96, 16 + mo * 6, hh / 2 + 2, 0, 0, 7); ctx.fill(); ctx.fillStyle = ink; }
  else if (emo === 'happy') { ctx.beginPath(); ctx.arc(64, 86, 18, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
  else if (emo === 'sad' || emo === 'cry') { ctx.beginPath(); ctx.arc(64, 112, 16, 1.15 * Math.PI, 1.85 * Math.PI); ctx.stroke(); }
  else if (emo === 'shock' || emo === 'scared') { ctx.fillStyle = '#4a1018'; ctx.beginPath(); ctx.ellipse(64, 98, 10, 14, 0, 0, 7); ctx.fill(); ctx.fillStyle = ink; }
  else if (emo === 'angry') { ctx.beginPath(); ctx.moveTo(44, 98); ctx.lineTo(84, 98); ctx.stroke(); }
  else if (emo === 'smug') { ctx.beginPath(); ctx.moveTo(46, 96); ctx.quadraticCurveTo(70, 100, 88, 86); ctx.stroke(); }
  else { ctx.beginPath(); ctx.moveTo(48, 96); ctx.lineTo(80, 96); ctx.stroke(); }
}

let STONE = null, SHADOW = null;
export function makeChar(o) {
  const { skin = '#f2c9a0', shirt = '#3a7bd5', pants = '#2a3550', hair = '#3b2a20', scale = 1, hairStyle = 'short', glasses = false, shoes = '#1d1d24', lightsOn = false } = o;
  STONE = STONE || M(0x9a9aa4);
  SHADOW = SHADOW || new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false });
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const sh = new THREE.Mesh(new THREE.CircleGeometry(1.9, 24), SHADOW); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.09; sh.scale.set(1, 0.7, 1); root.add(sh);
  const parts = []; const hairMats = [];
  const mk = (geo, mat, pos, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(...pos); parent.add(m); parts.push(m); m.userData.base = mat; return m; };
  const hairM = () => { const m = M(hair); m.emissive = new THREE.Color(hair); m.emissiveIntensity = 0.22; hairMats.push(m); return m; };
  mk(rbox(2, 2, 1, 0.16), M(shirt), [0, 3, 0], body);
  const fc = document.createElement('canvas'); fc.width = fc.height = 128; const fctx = fc.getContext('2d'); const ftex = new THREE.CanvasTexture(fc); ftex.colorSpace = THREE.SRGBColorSpace;
  const sm = M(skin); const faceMat = new THREE.MeshLambertMaterial({ map: ftex });
  const headMats = [sm, sm, sm, sm, faceMat, sm];
  const head = new THREE.Group(); head.position.set(0, 4.03, 0); body.add(head);
  mk(rbox(1.35, 1.35, 1.35, 0.3), headMats, [0, 0.62, 0], head);
  // hair
  if (hairStyle === 'short') mk(rbox(1.45, 0.5, 1.45, 0.2), hairM(), [0, 1.2, -0.03], head);
  if (hairStyle === 'tall') { mk(rbox(1.45, 0.45, 1.45, 0.2), hairM(), [0, 1.2, -0.03], head); mk(rbox(1.2, 0.55, 0.9, 0.2), hairM(), [0, 1.62, 0.15], head); }
  if (hairStyle === 'long') { mk(rbox(1.45, 0.5, 1.45, 0.2), hairM(), [0, 1.2, -0.03], head); mk(rbox(1.5, 1.6, 0.5, 0.2), hairM(), [0, 0.5, -0.55], head); mk(rbox(0.35, 1.2, 1.2, 0.15), hairM(), [-0.78, 0.5, -0.1], head); mk(rbox(0.35, 1.2, 1.2, 0.15), hairM(), [0.78, 0.5, -0.1], head); }
  if (hairStyle === 'cap') { mk(rbox(1.5, 0.45, 1.5, 0.2), M('#c0392b'), [0, 1.2, -0.03], head); mk(rbox(1.3, 0.12, 0.8, 0.05), M('#a93226'), [0, 1.05, 0.95], head); }
  if (hairStyle === 'bald') { /* none */ }
  if (hairStyle === 'hat') { mk(rbox(1.9, 0.14, 1.9, 0.05), M('#2b2b33'), [0, 1.2, 0], head); mk(rbox(1.2, 0.8, 1.2, 0.1), M('#2b2b33'), [0, 1.62, 0], head); }
  if (glasses) { const gm = M(0x111118); mk(new THREE.BoxGeometry(0.5, 0.36, 0.06), gm, [-0.3, 0.7, 0.7], head); mk(new THREE.BoxGeometry(0.5, 0.36, 0.06), gm, [0.3, 0.7, 0.7], head); }
  const limb = (x, y, w2, h2, mat) => { const p = new THREE.Group(); p.position.set(x, y, 0); body.add(p); mk(rbox(w2, h2, 1, 0.14), mat, [0, -h2 / 2, 0], p); return p; };
  const arm = (x) => {
    const sh = new THREE.Group(); sh.position.set(x, 4, 0); body.add(sh);
    mk(rbox(1, 1.1, 1, 0.14), M(skin), [0, -0.5, 0], sh); mk(rbox(1.05, 0.95, 1.05, 0.14), M(shirt), [0, -0.45, 0], sh);
    const el = new THREE.Group(); el.position.set(0, -1.0, 0); sh.add(el); mk(rbox(0.96, 1.1, 0.96, 0.14), M(skin), [0, -0.5, 0], el);
    return { sh, el };
  };
  const aL = arm(-1.5), aR = arm(1.5), armL = aL.sh, armR = aR.sh, elL = aL.el, elR = aR.el;
  const legL = limb(-0.5, 2, 1, 2, M(pants)), legR = limb(0.5, 2, 1, 2, M(pants));
  mk(rbox(1.04, 0.5, 1.2, 0.12), M(shoes), [0, -1.78, 0.1], legL); mk(rbox(1.04, 0.5, 1.2, 0.12), M(shoes), [0, -1.78, 0.1], legR);
  root.scale.setScalar(scale);
  const c = { root, body, head, armL, armR, elL, elR, legL, legR, parts, hairMats, hair, fctx, ftex, skin, faceKey: '', emo: 'happy', stone: false, segs: [], scale, name: o.name || '', seed: hash(o.name ? o.name.length * 7 + (o.name.charCodeAt(0) || 1) : 3) * 10 };
  setFace(c, 'happy', 0, 0, true); return c;
}
export function setStone(c, on) {
  if (c.stone === on) return; c.stone = on;
  for (const m of c.parts) m.material = on ? (Array.isArray(m.userData.base) ? m.userData.base.map(() => STONE) : STONE) : m.userData.base;
}
export function setHair(c, col) { for (const m of c.hairMats) { m.color.set(col); m.emissive.set(col); m.emissiveIntensity = col.toLowerCase() === '#ffffff' ? 0.55 : 0.22; } }
export function setFace(c, emo, blink, mouth, force) {
  const mq = Math.round(mouth * 3) / 3, key = emo + blink + mq;
  if (!force && key === c.faceKey) return; c.faceKey = key; drawFace(c.fctx, c.skin, emo, blink, mq); c.ftex.needsUpdate = true;
}

// ---------- animations (joint angles from local time lt)
function applyAnim(c, a, lt) {
  const { body, armL, armR, elL, elR, legL, legR, head } = c;
  body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); head.rotation.set(0, 0, 0);
  armL.rotation.set(0, 0, 0.06); armR.rotation.set(0, 0, -0.06); legL.rotation.set(0, 0, 0); legR.rotation.set(0, 0, 0); elL.rotation.set(-0.14, 0, 0); elR.rotation.set(-0.14, 0, 0);
  const s = Math.sin, k = a.speed || 1, cl = clamp;
  switch (a.n) {
    case 'run': { const p = lt * 13 * k, sw = 1.05; legL.rotation.x = s(p) * sw; legR.rotation.x = -s(p) * sw; armL.rotation.x = -s(p) * 1.2; armR.rotation.x = s(p) * 1.2; elL.rotation.x = -(0.8 + 0.6 * Math.max(0, -s(p))); elR.rotation.x = -(0.8 + 0.6 * Math.max(0, s(p))); body.rotation.x = 0.22; body.rotation.y = s(p) * 0.12; body.position.y = Math.abs(s(p)) * 0.45; head.rotation.x = -0.12; break; }
    case 'walk': { const p = lt * 7 * k, sw = 0.6; legL.rotation.x = s(p) * sw; legR.rotation.x = -s(p) * sw; armL.rotation.x = -s(p) * 0.5; armR.rotation.x = s(p) * 0.5; elL.rotation.x = -(0.15 + 0.35 * Math.max(0, -s(p))); elR.rotation.x = -(0.15 + 0.35 * Math.max(0, s(p))); body.rotation.y = s(p) * 0.06; body.position.y = Math.abs(s(p)) * 0.12; break; }
    case 'tired': { const p = lt * 4.5, sw = 0.35; legL.rotation.x = s(p) * sw; legR.rotation.x = -s(p) * sw; armL.rotation.x = 0.15; armR.rotation.x = -0.1; body.rotation.x = 0.28; head.rotation.x = 0.25; body.position.y = Math.abs(s(p)) * 0.05; break; }
    case 'wave': { armR.rotation.z = -2.5; elR.rotation.x = 0; elR.rotation.z = -0.5 + s(lt * 9) * 0.55; armL.rotation.x = 0.05; body.position.y = s(lt * 2.2) * 0.05; break; }
    case 'cheer': { const p = lt * 8; elL.rotation.x = -0.4; elR.rotation.x = -0.4; armL.rotation.z = 2.7 + s(p) * 0.2; armR.rotation.z = -2.7 - s(p) * 0.2; body.position.y = Math.abs(s(p)) * 1.1; legL.rotation.x = s(p) * 0.3; legR.rotation.x = -s(p) * 0.3; break; }
    case 'cower': { elL.rotation.x = -2.1; elR.rotation.x = -2.1; armL.rotation.x = -2.5; armR.rotation.x = -2.5; armL.rotation.z = 0.5; armR.rotation.z = -0.5; body.rotation.x = 0.3; body.position.y = -0.5 + s(lt * 30) * 0.06; legL.rotation.x = -0.5; legR.rotation.x = -0.5; break; }
    case 'shout': { armL.rotation.z = 2.4; armR.rotation.z = -2.4; body.position.y = Math.abs(s(lt * 10)) * 0.4; head.rotation.x = -0.2; break; }
    case 'hug': { elL.rotation.x = -0.7; elR.rotation.x = -0.7; armL.rotation.x = -1.45; armR.rotation.x = -1.45; armL.rotation.z = 0.35; armR.rotation.z = -0.35; body.rotation.x = 0.06 + s(lt * 3) * 0.02; break; }
    case 'slump': { body.rotation.x = 0.35; head.rotation.x = 0.4; armL.rotation.x = 0.2; armR.rotation.x = 0.2; elL.rotation.x = -0.4; elR.rotation.x = -0.4; legL.rotation.x = -0.1; legR.rotation.x = 0.1; body.position.y = -0.15; break; }
    case 'stone': { armL.rotation.z = 0.15; armR.rotation.z = -0.15; armL.rotation.x = -0.3; armR.rotation.x = 0.4; legL.rotation.x = 0.5; legR.rotation.x = -0.4; body.rotation.x = 0.05; break; }
    case 'stoneRun': { armL.rotation.x = -1.2; armR.rotation.x = 1.2; legL.rotation.x = 0.9; legR.rotation.x = -0.9; body.rotation.x = 0.2; break; }
    case 'point': { elR.rotation.x = 0; armR.rotation.x = -1.55; armL.rotation.x = 0.1; body.position.y = s(lt * 2) * 0.04; break; }
    case 'sit': { legL.rotation.x = -1.5; legR.rotation.x = -1.5; body.position.y = -0.55; armL.rotation.x = -0.6; armR.rotation.x = -0.6; elL.rotation.x = -1.2; elR.rotation.x = -1.2; armL.rotation.z = 0.2; armR.rotation.z = -0.2; head.rotation.x = s(lt * 1.5) * 0.03; break; }
    case 'sitTalk': { legL.rotation.x = -1.5; legR.rotation.x = -1.5; body.position.y = -0.55; armL.rotation.x = -0.9 + s(lt * 5) * 0.25; elL.rotation.x = -1.0 + s(lt * 4.2) * 0.4; armR.rotation.x = -0.6; elR.rotation.x = -1.2; head.rotation.y = s(lt * 1.3) * 0.15; break; }
    case 'jump': { const ph = (lt * 1.4 * k) % 1; body.position.y = Math.sin(ph * Math.PI) * 2.6; armL.rotation.z = 2.2 * Math.sin(ph * Math.PI); armR.rotation.z = -2.2 * Math.sin(ph * Math.PI); legL.rotation.x = -0.5 * Math.sin(ph * Math.PI); legR.rotation.x = 0.5 * Math.sin(ph * Math.PI); break; }
    case 'push': { elL.rotation.x = -0.2; elR.rotation.x = -0.2; const p = lt * 7; legL.rotation.x = s(p) * 0.5; legR.rotation.x = -s(p) * 0.5; armL.rotation.x = -1.5; armR.rotation.x = -1.5; body.rotation.x = 0.32; break; }
    case 'fall': { const p = cl(lt / 0.5), e = p * p; body.rotation.x = -1.45 * e; body.position.y = 0.4 * e; armL.rotation.z = 1.4 * e; armR.rotation.z = -1.4 * e; legL.rotation.x = 0.3 * e; legR.rotation.x = -0.2 * e; head.rotation.x = 0.3 * e; break; }
    case 'lie': { body.rotation.x = -Math.PI / 2; body.position.y = 0.55; body.position.z = 0; armL.rotation.x = -0.3; armR.rotation.x = -0.3; elL.rotation.x = -0.9; elR.rotation.x = -0.9; armL.rotation.z = 0.35; armR.rotation.z = -0.35; head.rotation.y = s(lt * 1.2) * 0.05; break; }
    case 'think': { armR.rotation.x = -0.9; armR.rotation.z = -0.15; elR.rotation.x = -2.1; armL.rotation.x = -0.3; elL.rotation.x = -1.4; head.rotation.x = 0.15; head.rotation.y = 0.15; body.position.y = s(lt * 1.8) * 0.04; break; }
    case 'laugh': { elL.rotation.x = -1.0; elR.rotation.x = -1.0; const p = lt * 14; head.rotation.x = -0.35; body.rotation.x = -0.1; body.position.y = Math.abs(s(p)) * 0.25; armL.rotation.x = -0.9; armR.rotation.x = -0.9; break; }
    case 'angry': { const p = lt * 18; elL.rotation.x = -1.4; elR.rotation.x = -1.4; armL.rotation.x = -0.5; armR.rotation.x = -0.5; armL.rotation.z = 0.3; armR.rotation.z = -0.3; body.rotation.x = 0.12; body.position.x = s(p) * 0.05; head.rotation.x = 0.2; break; }
    case 'shrug': { elL.rotation.x = -1.2; elR.rotation.x = -1.2; armL.rotation.z = 0.7; armR.rotation.z = -0.7; armL.rotation.x = -0.4; armR.rotation.x = -0.4; head.rotation.z = 0.15; body.position.y = s(lt * 2) * 0.04; break; }
    case 'handout': { armR.rotation.x = -1.2; armR.rotation.z = -0.3; elR.rotation.x = -0.35; armL.rotation.x = 0.05; elL.rotation.x = -0.5; body.rotation.x = 0.06; break; }
    default: { const b = s(lt * 2.4); armL.rotation.x = b * 0.06; armR.rotation.x = -b * 0.06; body.position.y = b * 0.04; head.rotation.y = s(lt * 0.7) * 0.05; }
  }
}

// ---------- timeline. seg: {t0,t1,from,to,yaw,anim,face,stone,hide,ease,talk,hair,y,orbit}
export function evalChar(c, t, speaking) {
  const S = c.segs; let sg = null;
  for (let i = 0; i < S.length; i++) { if (S[i].t0 <= t) sg = S[i]; else break; }
  if (!sg || sg.hide) { c.root.visible = false; return; }
  c.root.visible = true;
  if (sg.orbit) {
    const o = sg.orbit, tt = Math.min(t, sg.t1), a = o.a0 + o.w * (tt - sg.t0);
    c.root.position.set(o.cx + o.r * Math.sin(a), 0, o.cz + o.r * Math.cos(a));
    c.root.rotation.y = Math.atan2(o.w * Math.cos(a), -o.w * Math.sin(a)); c._lastYaw = c.root.rotation.y;
  } else {
    const u = sg.t1 > sg.t0 ? clamp((t - sg.t0) / (sg.t1 - sg.t0)) : 1, e = sg.ease ? eio(u) : u;
    const [fx, fz] = sg.from || sg.to, [tx, tz] = sg.to;
    c.root.position.set(lerp(fx, tx, e), sg.y || 0, lerp(fz, tz, e));
    let yaw = sg.yaw; if (yaw == null || yaw === 'auto') yaw = (tx !== fx || tz !== fz) ? Math.atan2(tx - fx, tz - fz) : (c._lastYaw || 0);
    c._lastYaw = yaw; c.root.rotation.y = yaw;
  }
  setStone(c, !!sg.stone);
  if (sg.hair) setHair(c, sg.hair); else setHair(c, c.hair);
  const a = typeof sg.anim === 'string' ? { n: sg.anim } : (sg.anim || { n: 'idle' });
  applyAnim(c, a, t - sg.t0);
  const emo = sg.face || 'happy', ph = (t + c.seed) % 3.4, blink = ph < 0.12 ? 1 : 0;
  const mouth = (sg.talk && speaking) ? 0.5 + 0.5 * Math.sin(t * 17 + c.seed) : 0;
  setFace(c, emo, blink, mouth);
}

// ---------- sets
function winTex(col, lit) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = lit ? '#000' : col; x.fillRect(0, 0, 128, 256);
  for (let r = 0; r < 6; r++) for (let q = 0; q < 3; q++) { const on = hash(r * 7 + q * 3 + col.length * 5) > 0.35; x.fillStyle = lit ? (on ? '#ffd88a' : '#000') : '#bfe6ff'; x.fillRect(14 + q * 38, 16 + r * 40, 24, 26); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function groundTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#69b14f'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#62a949'; x.fillRect(0, 0, 128, 128); x.fillRect(128, 128, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(40, 40); t.magFilter = THREE.NearestFilter; return t;
}
export function buildTown(stage) {
  const { scene } = stage; const grp = new THREE.Group(); scene.add(grp);
  const add = (...o) => grp.add(...o);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshLambertMaterial({ map: groundTex() })); g.rotation.x = -Math.PI / 2; add(g);
  const road = (x, z, w, d) => { const r = new THREE.Mesh(new THREE.PlaneGeometry(w, d), M(0x555a66)); r.rotation.x = -Math.PI / 2; r.position.set(x, 0.05, z); add(r); };
  road(0, 0, 14, 400); road(0, -40, 400, 14); road(0, 40, 400, 14);
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(24, 24, 0.2, 40), M(0xd9cfb4)); plaza.position.y = 0.1; add(plaza);
  const f1 = new THREE.Mesh(new THREE.CylinderGeometry(5, 5.5, 1.4, 24), M(0xb9b9c4)); f1.position.y = 0.8; add(f1);
  const f2 = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 1.5, 24), M(0x58b6ff)); f2.position.y = 0.9; add(f2);
  const f3 = box(1.2, 4, 1.2, M(0xb9b9c4)); f3.position.y = 2.5; add(f3); const f4 = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8), M(0x8fd1ff)); f4.position.y = 4.8; add(f4);
  const cols = ['#e8a87c', '#85c1e9', '#f7dc6f', '#c39bd3', '#82e0aa', '#f1948a'];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const mkB = (x, z, w, h, d, i) => { const m = new THREE.MeshLambertMaterial({ map: winTex(cols[i % cols.length], false), emissive: 0xffffff, emissiveMap: winTex(cols[i % cols.length], true), emissiveIntensity: 0 }); stage.windowMats.push(m); const b = box(w, h, d, m); b.position.set(x, h / 2, z); const roof = box(w + 1, 1.4, d + 1, M(0x8a4b3a)); roof.position.set(x, h + 0.7, z); add(b, roof); };
  let i = 0;
  for (const side of [-1, 1]) for (let k = 0; k < 7; k++) { const x = side * (34 + rnd() * 14), z = -120 + k * 38 + rnd() * 6; mkB(x, z, 16 + rnd() * 8, 16 + rnd() * 20, 16 + rnd() * 6, i++); }
  for (let k = 0; k < 6; k++) mkB(-90 + k * 36, -95 - rnd() * 20, 18 + rnd() * 8, 20 + rnd() * 24, 16, i++);
  const tree = (x, z, s = 1) => { const t = box(1.2 * s, 5 * s, 1.2 * s, M(0x7a5230)); t.position.set(x, 2.5 * s, z); const l = box(5 * s, 4.5 * s, 5 * s, M(0x3f9a46)); l.position.set(x, 7 * s, z); const l2 = box(3 * s, 3 * s, 3 * s, M(0x4cae52)); l2.position.set(x, 10 * s, z); add(t, l, l2); };
  for (let k = 0; k < 30; k++) { const side = k % 2 ? 1 : -1; tree(side * (36 + rnd() * 14), -70 + rnd() * 140, 0.9 + rnd() * 0.5); }
  for (let k = 0; k < 10; k++) tree(-60 + k * 13 + rnd() * 5, -52 - rnd() * 8, 1.1);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffe9a0 });
  const lamp = (x, z) => { const p = box(0.5, 9, 0.5, M(0x333844)); p.position.set(x, 4.5, z); const l = box(1.6, 1.2, 1.6, lampMat); l.position.set(x, 9.4, z); add(p, l); };
  for (const [x, z] of [[-30, 20], [30, 20], [-30, -10], [30, -10], [-9, 30], [9, 30], [-9, 50], [9, 50]]) lamp(x, z);
  return grp;
}
// a plain street: used for 'neighbors' scenes. A row of houses on both sides of a road along z.
export function buildStreet(stage, x0 = 0) {
  const { scene } = stage; const grp = new THREE.Group(); scene.add(grp);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), new THREE.MeshLambertMaterial({ map: groundTex() })); g.rotation.x = -Math.PI / 2; g.position.x = x0; grp.add(g);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(16, 500), M(0x4a4e5a)); road.rotation.x = -Math.PI / 2; road.position.set(x0, 0.05, 0); grp.add(road);
  for (let k = 0; k < 24; k++) { const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 4), M(0xe8e0c0)); dash.rotation.x = -Math.PI / 2; dash.position.set(x0, 0.08, -60 + k * 8); grp.add(dash); }
  const cols = ['#e8a87c', '#85c1e9', '#f7dc6f', '#c39bd3', '#82e0aa', '#f1948a'];
  for (const side of [-1, 1]) for (let k = 0; k < 9; k++) {
    const m = new THREE.MeshLambertMaterial({ map: winTex(cols[(k + (side > 0 ? 3 : 0)) % 6], false), emissive: 0xffffff, emissiveMap: winTex(cols[(k + (side > 0 ? 3 : 0)) % 6], true), emissiveIntensity: 0 }); stage.windowMats.push(m);
    const w = 14, h = 10 + (k % 3) * 3, z = -60 + k * 16, x = x0 + side * 17;
    const b = box(w, h, 12, m); b.position.set(x, h / 2, z); const roof = box(w + 1, 1.3, 13, M(0x8a4b3a)); roof.position.set(x, h + 0.65, z);
    const door = box(0.6, 4.2, 2.6, M(0x6b4423)); door.position.set(x - side * (w / 2 + 0.2), 2.1, z); grp.add(b, roof, door);
    const lampp = box(0.4, 7, 0.4, M(0x333844)); lampp.position.set(x0 + side * 9.5, 3.5, z + 8); const lamph = box(1.4, 1, 1.4, new THREE.MeshBasicMaterial({ color: 0xffe9a0 })); lamph.position.set(x0 + side * 9.5, 7.3, z + 8); grp.add(lampp, lamph);
  }

  // ---- set dressing: sidewalks, cars, bushes, trees, porch lights, lamp glows
  for (const side of [-1, 1]) { const sw = box(2.6, 0.18, 500, M(0x8a8d96)); sw.position.set(x0 + side * 9.6, 0.09, 0); grp.add(sw); const curb = box(0.3, 0.3, 500, M(0xb5b8c0)); curb.position.set(x0 + side * 8.2, 0.15, 0); grp.add(curb); }
  const car = (x, z, col, yaw) => {
    const c = new THREE.Group(); c.position.set(x0 + x, 0, z); c.rotation.y = yaw;
    const body = new THREE.Mesh(rbox(4.2, 1.5, 9, 0.5), M(col)); body.position.y = 1.4; c.add(body);
    const cab = new THREE.Mesh(rbox(3.7, 1.3, 4.6, 0.5), M(col)); cab.position.set(0, 2.6, -0.4); c.add(cab);
    const win = new THREE.Mesh(rbox(3.8, 0.9, 4.2, 0.35), new THREE.MeshLambertMaterial({ color: 0x1a2336, emissive: 0x20304f, emissiveIntensity: 0.35 })); win.position.set(0, 2.65, -0.4); c.add(win);
    for (const [wx, wz] of [[-2.1, -2.8], [2.1, -2.8], [-2.1, 2.8], [2.1, 2.8]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.7, 14), M(0x15151a)); w.rotation.z = Math.PI / 2; w.position.set(wx, 0.85, wz); c.add(w); }
    const hl = new THREE.MeshBasicMaterial({ color: 0xfff1c0 }); for (const sx of [-1.4, 1.4]) { const h = box(0.8, 0.5, 0.2, hl); h.position.set(sx, 1.5, 4.55); c.add(h); const t = box(0.8, 0.4, 0.2, new THREE.MeshBasicMaterial({ color: 0xc0302c })); t.position.set(sx, 1.5, -4.55); c.add(t); }
    grp.add(c); };
  const carCols = [0x9b2f2f, 0x2f5d9b, 0xd9d9de, 0x2a2a30, 0xc9a227];
  [[-5.4, -22], [5.6, -6], [-5.4, 12 + 0], [5.6, 28], [-5.4, 44], [5.6, 60], [-5.4, -38], [5.6, -52]].forEach(([x, z], k) => car(x * 0.98, z, carCols[k % 5], x < 0 ? 0 : Math.PI));
  const bush = (x, z, sc = 1) => { const b = new THREE.Mesh(rbox(2.4 * sc, 1.8 * sc, 2.4 * sc, 0.7), M(0x2f7d3a)); b.position.set(x0 + x, 0.9 * sc, z); grp.add(b); };
  const tree = (x, z, sc = 1) => { const t = box(0.9 * sc, 4.4 * sc, 0.9 * sc, M(0x6b4a2c)); t.position.set(x0 + x, 2.2 * sc, z); const l = new THREE.Mesh(rbox(5 * sc, 4 * sc, 5 * sc, 1.2), M(0x3d8f45)); l.position.set(x0 + x, 6 * sc, z); grp.add(t, l); };
  const porch = new THREE.MeshBasicMaterial({ color: 0xffd98a });
  for (const side of [-1, 1]) for (let k = 0; k < 9; k++) {
    const z = -60 + k * 16; bush(side * 12.2, z + 4.5, 0.9); bush(side * 12.2, z - 4.5, 0.8); tree(side * 10.6, z + 8, 0.9 + (k % 3) * 0.12);
    const pl = box(0.5, 0.7, 0.5, porch); pl.position.set(x0 + side * 11.6, 5.8, z + 1.8); grp.add(pl); const g = stage.glow(0xffc870, 5, [x0 + side * 11.4, 5.8, z + 1.8], 0.9); stage.lampGlows.push(g);
    const mbx = box(0.9, 0.8, 1.2, M(0x2b3a5a)); mbx.position.set(x0 + side * 10.1, 2.4, z - 2.4); const mp = box(0.2, 2.4, 0.2, M(0x555)); mp.position.set(x0 + side * 10.1, 1.2, z - 2.4); grp.add(mbx, mp);
  }
  for (const side of [-1, 1]) for (let k = 0; k < 9; k++) { const z = -60 + k * 16 + 8; const g = stage.glow(0xffd88a, 9, [x0 + side * 9.5, 7.3, z], 0.9); stage.lampGlows.push(g); }
  return grp;
}
// a bedroom at (rx, 0, rz): room is 30 wide (x), 26 deep (z), open on the +z side for the camera. bed along x.
export function buildRoom(stage, rx = 400, rz = 0) {
  const { scene } = stage; const grp = new THREE.Group(); scene.add(grp); grp.position.set(rx, 0, rz);
  const floor = box(40, 0.4, 34, M(0x8a6a4a)); floor.position.set(0, -0.2, 0); grp.add(floor);
  const wallM = M(0xd9c7b8); const back = box(40, 16, 0.6, wallM); back.position.set(0, 8, -16); grp.add(back);
  const left = box(0.6, 16, 34, wallM); left.position.set(-20, 8, 0); grp.add(left); const right = box(0.6, 16, 34, wallM); right.position.set(20, 8, 0); grp.add(right);
  const wm = new THREE.MeshLambertMaterial({ color: 0x9fd4ff, emissive: 0x9fd4ff, emissiveIntensity: 0.0 }); stage.windowMats.push(wm);
  const win = box(8, 6, 0.3, wm); win.position.set(8, 9, -15.6); grp.add(win); const frame = box(8.8, 6.8, 0.2, M(0xf2ece4)); frame.position.set(8, 9, -15.7); grp.add(frame);
  // bed (head at -x)
  const bed = new THREE.Group(); bed.position.set(-6, 0, -6); grp.add(bed);
  const bframe = new THREE.Mesh(rbox(14, 1.6, 7, 0.3), M(0x6b4a30)); bframe.position.y = 1.2; bed.add(bframe);
  const mat = new THREE.Mesh(rbox(13.2, 1.3, 6.4, 0.4), M(0xf1efe8)); mat.position.y = 2.4; bed.add(mat);
  const blank = new THREE.Mesh(rbox(8.4, 1.0, 6.6, 0.4), M(0x6f8fc9)); blank.position.set(2.2, 3.1, 0); bed.add(blank);
  const pill = new THREE.Mesh(rbox(3, 0.9, 4.2, 0.35), M(0xffffff)); pill.position.set(-5, 3.2, 0); bed.add(pill);
  const board = new THREE.Mesh(rbox(0.8, 5, 7.4, 0.25), M(0x5a3d26)); board.position.set(-7.2, 3, 0); bed.add(board);
  // bedside table + lamp
  const tbl = new THREE.Mesh(rbox(3.2, 3, 3.2, 0.2), M(0x7a5532)); tbl.position.set(-14.5, 1.5, -8); grp.add(tbl);
  const lampb = box(0.5, 2, 0.5, M(0xcccccc)); lampb.position.set(-14.5, 4, -8); grp.add(lampb); const lampsh = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 1.6, 16), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })); lampsh.position.set(-14.5, 5.5, -8); grp.add(lampsh);
  // chair beside the bed (front side), rug, shelf
  const rug = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 0.1, 32), M(0x8a3b3b)); rug.position.set(0, 0.06, 4); grp.add(rug);
  const chair = new THREE.Group(); chair.position.set(3.2, 0, -6); chair.rotation.y = Math.PI / 2; grp.add(chair);
  const cs = new THREE.Mesh(rbox(3.4, 0.6, 3.2, 0.2), M(0x3b5b7a)); cs.position.y = 2.2; chair.add(cs); const cb = new THREE.Mesh(rbox(3.4, 3, 0.5, 0.2), M(0x3b5b7a)); cb.position.set(0, 3.9, 1.4); chair.add(cb);
  for (const [dx, dz] of [[-1.4, -1.3], [1.4, -1.3], [-1.4, 1.3], [1.4, 1.3]]) { const l = box(0.4, 2, 0.4, M(0x2a2a30)); l.position.set(dx, 1, dz); chair.add(l); }
  const shelf = box(8, 8, 2, M(0x7a5532)); shelf.position.set(14, 4, -14.6); grp.add(shelf);
  for (let k = 0; k < 4; k++) for (let q = 0; q < 3; q++) { const b = box(1.4, 1.5 + (q % 2) * 0.4, 1.2, M([0xc0392b, 0x2980b9, 0xf1c40f, 0x27ae60][(k + q) % 4])); b.position.set(11.2 + k * 1.8, 1.6 + q * 2.4, -13.9); grp.add(b); }

  // ---- decor: door, curtains, pictures, floor lamp, heart monitor + IV stand, skirting, glow
  const skirt = box(40, 0.9, 0.3, M(0xb9a898)); skirt.position.set(0, 0.45, -15.6); grp.add(skirt);
  const curtM = M(0x8b3a4a); const c1 = new THREE.Mesh(rbox(1.8, 8, 0.7, 0.3), curtM); c1.position.set(3.2, 8.6, -15.3); const c2 = c1.clone(); c2.position.x = 12.8; grp.add(c1, c2);
  const rod = box(12, 0.25, 0.25, M(0x444)); rod.position.set(8, 12.8, -15.3); grp.add(rod);
  const pic = (x, y, w, h, col) => { const f = box(w + 0.6, h + 0.6, 0.25, M(0x4a3a2a)); f.position.set(x, y, -15.6); const im = box(w, h, 0.28, M(col)); im.position.set(x, y, -15.5); grp.add(f, im); };
  pic(-8, 9.5, 4.5, 3.4, 0x6aa0c9); pic(-1.5, 10.2, 2.8, 3.6, 0xc9a06a); pic(-14, 8.8, 3.2, 3.2, 0x7fb08a);
  const door = box(5.2, 11, 0.4, M(0x6b4423)); door.position.set(-17.5, 5.5, -15.6); grp.add(door); const knob = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshBasicMaterial({ color: 0xd9b45a })); knob.position.set(-15.6, 5.4, -15.3); grp.add(knob);
  const fl = box(0.35, 9, 0.35, M(0x333)); fl.position.set(16.5, 4.5, -2); const fsh = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.9, 1.8, 16), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })); fsh.position.set(16.5, 9.6, -2); grp.add(fl, fsh);
  stage.lampGlows.push(stage.glow(0xffc27a, 0.001, [0, 0, 0], 0));
  const lg = stage.glow(0xffc27a, 16, [rx + 16.5, 9.6, rz - 2], 0.55); const lg2 = stage.glow(0xffc27a, 12, [rx - 14.5, 5.5, rz - 8], 0.5);
  // monitor + IV beside the bed head
  const mon = new THREE.Mesh(rbox(3, 2.4, 1.6, 0.2), M(0x22262e)); mon.position.set(-17.8, 3.9, -6); mon.rotation.y = 0.3; grp.add(mon);
  const scr = box(2.3, 1.5, 0.1, new THREE.MeshBasicMaterial({ color: 0x35e07a })); scr.position.set(-17.8 + Math.sin(0.3) * 0.82, 4.0, -6 + Math.cos(0.3) * 0.82); scr.rotation.y = 0.3; grp.add(scr);
  const msn = box(0.5, 2.6, 0.5, M(0x555a66)); msn.position.set(-17.8, 1.3, -6); grp.add(msn);
  const iv = box(0.25, 9, 0.25, M(0xb8bcc6)); iv.position.set(-16.5, 4.5, -3.2); const ivb = new THREE.Mesh(rbox(0.9, 1.5, 0.5, 0.2), new THREE.MeshBasicMaterial({ color: 0xcfe9ff })); ivb.position.set(-16.5, 8.6, -3.2); grp.add(iv, ivb);
  // a few books/cups on the table
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.4, 0.8, 12), M(0xe8e0d0)); cup.position.set(-13.4, 3.4, -7.4); grp.add(cup);
  return grp;
}
export const orbitPos = (o, t0, t) => { const a = o.a0 + o.w * (t - t0); return [o.cx + o.r * Math.sin(a), o.cz + o.r * Math.cos(a)]; };
