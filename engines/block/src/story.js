// Generic scene-list player for the blocky 3D style: reads scenes.json. No per-video code.
import { THREE, makeChar, M, rbox } from './blocks.js';
import { L, Wd, T } from './core/timing.js';
import { ctx, W, H, clamp, eob } from './core/lib.js';
const box = (w, h, d, c, x, y, z, g) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), c.isMaterial ? c : M(c)); m.position.set(x, y, z); g.add(m); return m; };
const rb = (w, h, d, r, c, x, y, z, g) => { const m = new THREE.Mesh(rbox(w, h, d, r), c.isMaterial ? c : M(c)); m.position.set(x, y, z); g.add(m); return m; };
// ---- set: two bright rooms side by side (kitchen | doorway | living room), open towards the camera
function twoRooms(stage) {
  const g = new THREE.Group(); stage.scene.add(g); const Z = -13;
  const tex = (a, b, n) => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = a; x.fillRect(0, 0, 128, 128); x.fillStyle = b; if (n === 'plank') for (let k = 0; k < 4; k++) { x.fillRect(0, k * 32, 128, 2); x.fillRect(((k * 53) % 128), k * 32, 2, 32); } else { x.fillRect(0, 0, 64, 64); x.fillRect(64, 64, 64, 64); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 4); return new THREE.MeshLambertMaterial({ map: t }); };
  box(30, .4, 60, tex('#fff8ea', '#cfe8e4'), -15, -.2, 13, g); box(30, .4, 60, tex('#d99c62', '#b57d47', 'plank'), 15, -.2, 13, g);
  const kw = M(0xffd166), lw = M(0x6fd6cf), white = M(0xfffaf0), wood = M(0x8a5a35), dark = M(0x5e3d26);
  box(30, 30, .6, kw, -15, 15, Z - 3.5, g); box(30, 30, .6, lw, 15, 15, Z - 3.5, g); box(.6, 30, 34, kw, -30, 15, 0, g); box(.6, 30, 34, lw, 30, 15, 0, g);
  // dividing wall with a doorway (gap z -7..1)
  box(.9, 30, 9.4, white, 0, 15, -11.7, g); box(.9, 19, 8, white, 0, 20.5, -3, g); box(.9, 30, 4.2, white, 0, 15, 3.1, g);
  const frame = new THREE.MeshLambertMaterial({ color: 0x8a5a35, emissive: 0xffc400, emissiveIntensity: 0 });
  box(1.5, 11, .7, frame, 0, 5.5, -7, g); box(1.5, 11, .7, frame, 0, 5.5, 1, g); box(1.5, .8, 8.7, frame, 0, 11, -3, g);
  for (const s of [-1, 1]) { box(29.4, .9, .3, white, s * 15, .45, Z - 3.1, g); }
  const win = (x, y, w, h) => { box(w + 1, h + 1, .3, white, x, y, Z - 3.1, g); box(w, h, .35, new THREE.MeshBasicMaterial({ color: 0xa9e0ff }), x, y, Z - 3.05, g); box(.35, h, .5, white, x, y, Z - 3, g); box(w, .35, .5, white, x, y, Z - 3, g); };
  win(-13, 10.5, 7, 5); win(20, 10.5, 7, 5.4);
  // kitchen: fridge, counters, stove, cabinets, table
  rb(5, 10.5, 4.4, .4, 0xeef3f6, -25.5, 5.25, Z - .8, g); box(4.6, .15, .1, 0xb8c4cc, -25.5, 6.8, Z + 1.42, g); box(.25, 2.4, .35, 0x9aa6b2, -23.8, 8.6, Z + 1.55, g); box(.25, 3, .35, 0x9aa6b2, -23.8, 4.6, Z + 1.55, g);
  rb(18, 4.6, 4, .2, 0xe4694f, -12.5, 2.3, Z - .9, g); rb(18.6, .6, 4.6, .15, 0xfff6e6, -12.5, 4.9, Z - .8, g); for (let k = 0; k < 5; k++) { box(3, 3.2, .15, 0xf07f66, -19.7 + k * 3.6, 2.3, Z + 1.15, g); box(.7, .2, .25, 0xffe9a0, -19.7 + k * 3.6, 3.5, Z + 1.3, g); }
  rb(2.6, 1.7, 1.8, .3, 0x3d4657, -18.5, 6.1, Z - 1, g); const pot = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1, 1.3, 18), M(0x3f7fb5)); pot.position.set(-9, 5.9, Z - .6); g.add(pot); for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(.5, 12, 10), M([0xe2574c, 0x7ac14f, 0xf5b52e][k])); b.position.set(-13.4 + k * .9, 5.6, Z - .3); g.add(b); }
  for (let k = 0; k < 2; k++) rb(4, 4, 2, .2, 0xe4694f, -6.2 - k * 14.5 + (k ? 1.6 : 0), 12.4, Z - 2.2, g);
  rb(7, .5, 4.6, .2, wood, -22, 4, 3, g); for (const [x, z] of [[-3, -1.8], [3, -1.8], [-3, 1.8], [3, 1.8]]) box(.5, 4, .5, dark, -22 + x, 2, 3 + z, g); rb(1, 1.2, 1, .2, 0xffffff, -21, 4.9, 3, g);
  // living room: sofa, rug, tv shelf, lamp, plant, pictures
  const rug = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.5, .12, 40), M(0xf6c64f)); rug.position.set(14, .07, 2); g.add(rug); const rug2 = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.6, .14, 40), M(0xfff1cf)); rug2.position.set(14, .08, 2); g.add(rug2);
  rb(12, 2.4, 5, .6, 0x5b7be0, 13, 2, Z + .4, g); rb(12, 4, 1.6, .6, 0x4c69c7, 13, 4, Z - 1.6, g); for (const s of [-1, 1]) rb(1.8, 3.4, 5.2, .6, 0x4c69c7, 13 + s * 6.3, 2.4, Z + .4, g); rb(2.4, 2.2, 1, .4, 0xffb347, 10, 4.2, Z + .1, g); rb(2.4, 2.2, 1, .4, 0xff7f6b, 16, 4.2, Z + .1, g);
  box(.4, 10, .4, 0x3a3f4a, 26, 5, Z + 1, g); const sh = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.1, 2, 20), new THREE.MeshBasicMaterial({ color: 0xffe7a8 })); sh.position.set(26, 10.8, Z + 1); g.add(sh);
  const potp = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1, 2.2, 16), M(0xd9704e)); potp.position.set(4.2, 1.1, Z - .5); g.add(potp); for (let k = 0; k < 6; k++) { const l = rb(.9, 4, .9, .35, k % 2 ? 0x3fa34d : 0x57bd62, 4.2 + Math.cos(k) * .9, 3.9 + (k % 3) * .6, Z - .5 + Math.sin(k) * .9, g); l.rotation.set(Math.sin(k) * .4, 0, Math.cos(k) * -.4); }
  const pic = (x, y, w, h, c) => { box(w + .6, h + .6, .3, dark, x, y, Z - 3, g); box(w, h, .35, c, x, y, Z - 2.95, g); }; pic(10, 11.2, 4.4, 3.4, 0xff9d5c); pic(5, 11, 2.6, 3.4, 0x5bb0e8); pic(-20, 12, 2.6, 2.6, 0x7ac14f);
  // outside ground so the edge of the world never shows
  const out = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), M(0xcfeac0)); out.rotation.x = -Math.PI / 2; out.position.y = -.45; g.add(out);
  const veil = (x) => { const m = new THREE.Mesh(new THREE.BoxGeometry(30, 30, 60), new THREE.MeshBasicMaterial({ color: 0x0b1030, transparent: true, opacity: 0, depthWrite: false })); m.position.set(x, 15, 13); m.renderOrder = 9; m.visible = false; g.add(m); return m; };
  return { frame, veilL: veil(-15.5) };
}
const SPOT = { kitchenDoor: [-3, -2], kitchenMid: [-13, 1], nearDoor: [-5, -2.5], farKitchen: [-15, -3], farKitchen2: [-21, -2.5], farKitchen3: [-28, -3], livingNear: [8.4, 3], livingMid: [14, 2], livingEnd: [19.6, 3], watch: [-9, 7] };
const CAM = {   // name: from, to, look, lookTo, fov  (vertical frame, always full bodies and the room around them)
  enter: [[-13, 9, 38], [-13, 8, 31], [-12.5, 4.6, -4], [-13, 4.4, -2], 44], circle: [[-19, 8, 27], [-8, 8, 27], [-13, 4, 0], [-13, 4, 0], 42], kitchenWide: [[-9, 9, 33], [-11, 8.5, 29], [-13, 4.4, -1], [-13, 4.4, -1], 44],
  doorPush: [[-14, 8, 29], [-10, 7, 23], [-3.4, 4.6, -4], [-3, 4.6, -3.5], 48], bothWide: [[-7, 13, 48], [2, 12, 44], [-7, 3.6, -2], [2, 3.6, -2], 43], bothPush: [[-8, 11, 41], [6, 10, 39], [-7, 3.8, -2], [6, 3.8, -2], 42], livingWide: [[16, 10, 39], [14, 9, 35], [14, 4, 0], [14, 4, 0], 44] };
export function buildStory(stage) {
  const J = window.OP.scenes, set = twoRooms(stage), cast = {}, shots = [], cues = [];
  for (const id in J.cast) { cast[id] = makeChar({ ...J.cast[id], name: id }); stage.scene.add(cast[id].root); }
  const start = J.scenes.map((s, i) => i === 0 ? 0 : (s.at[1] ? Wd(s.at[1], s.at[0]) : L(s.at[0])) - (s.lead ?? .08)), end = (i) => i < start.length - 1 ? start[i + 1] : T.dur;
  J.scenes.forEach((s, i) => {
    const c = CAM[s.camera]; shots.push({ id: 'S' + (i + 1), at: start[i], from: c[0], to: c[1], look: c[2], lookTo: c[3], fov: c[4], mood: J.mood, shake: .04 });
    for (const id in cast) { const A = (s.actors || {})[id]; if (!A) { cast[id].segs.push({ t0: start[i], t1: end(i), to: [0, 0], hide: 1 }); continue; }
      A.forEach((a) => { const t0 = a.after ? Wd(...a.after) : start[i], t1 = a.from ? (a.until ? Wd(...a.until) : end(i)) : t0; cast[id].segs.push({ t0, t1, from: a.from && SPOT[a.from], to: SPOT[a.to], yaw: a.yaw ?? 'auto', anim: a.anim, face: a.face, talk: a.talk }); }); }
    if (i) cues.push({ t: +start[i].toFixed(3), type: 'whoosh', gain: .6 }); for (const [w, l, ty] of s.sfx || []) cues.push({ t: +Wd(w, l).toFixed(3), type: ty });
  });
  const cur = (t) => { let i = start.length - 1; while (i > 0 && start[i] > t) i--; return i; };
  const fx = (t) => { const i = cur(t); set.frame.emissiveIntensity = 0; set.veilL.visible = false;
    for (const f of J.scenes[i].fx || []) { if (f.type === 'doorGlow') set.frame.emissiveIntensity = .75 + .35 * Math.sin((t - start[i]) * 9); if (f.type === 'closeRoom') { const k = clamp((t - Wd(...f.word) - .45) / .5); set.veilL.visible = k > 0; set.veilL.material.opacity = .78 * k; } } };
  // 2D overlay: bubbles, labels (drawn after the 3D frame)
  const v = new THREE.Vector3(), font = (s) => { ctx.font = `900 ${s}px Inter`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; };
  const headAt = (id) => { cast[id].head.getWorldPosition(v); v.y += 2.4; v.project(stage.camera); return [(v.x * .5 + .5) * W, (-v.y * .5 + .5) * H]; };
  const pill = (s, x, y, k, bg, fg, sz) => { if (k <= 0) return; ctx.save(); ctx.translate(x, y); ctx.scale(k, k); font(sz); const w = ctx.measureText(s).width + 80; ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.roundRect(-w / 2, -sz * .8 + 10, w, sz * 1.6, 26); ctx.fill(); ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(-w / 2, -sz * .8, w, sz * 1.6, 26); ctx.fill(); ctx.fillStyle = fg; ctx.fillText(s, 0, 4); ctx.restore(); };
  const overlay = (t) => { const i = cur(t), lt = t - start[i];
    for (const f of J.scenes[i].fx || []) { const t0 = f.word ? Wd(...f.word) : start[i], k = t < t0 ? 0 : eob(clamp((t - t0) / .25)); if (!k) continue;
      if (f.type === 'title') { const a = 1 - clamp((lt - 2) / .2); if (a <= 0) continue; ctx.save(); ctx.globalAlpha = a; const s = f.text.split(' '), m = Math.ceil(s.length / 2); [s.slice(0, m).join(' '), s.slice(m).join(' ')].forEach((q, n) => { ctx.font = '170px Anton'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = 28; ctx.strokeStyle = '#0a0a0f'; ctx.strokeText(q, 540, 250 + n * 185); ctx.fillStyle = n ? '#FFD400' : '#fff'; ctx.fillText(q, 540, 250 + n * 185); }); ctx.restore(); }
      if (f.type === 'tag') pill(f.text, 540, 330, k, '#1f3a8a', '#fff', 74);
      if (f.type === 'closeRoom') pill('OLD ROOM: CLOSED', 540, 330, k * (t < Wd('opens', 4) ? 1 : 0), '#1b2140', '#fff', 70); if (f.type === 'openRoom') pill('NEW ROOM: OPEN', 540, 330, k, '#FFD400', '#1b1b22', 74);
      if (f.type === 'speech') { const [x, y] = headAt(f.who); const px = clamp(x + 190, 320, 760); pill(f.text, px, y - 150, k * 1.1, '#fff', '#1b1b22', 100); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(px - 110, y - 75); ctx.lineTo(px - 160, y - 5); ctx.lineTo(px - 40, y - 75); ctx.fill(); }
      if (f.type === 'bubble') { let [x, y] = headAt(f.who); x = clamp(x, 120, 960); const r = 88 * k, by = y - 110 + Math.sin(t * 4) * 8; ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.arc(x, by + 10, r, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, by, r, 0, 7); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - 26, by + r * .85); ctx.lineTo(x, by + r + 34); ctx.lineTo(x + 26, by + r * .85); ctx.fill();
        ctx.save(); ctx.translate(x, by); ctx.scale(k, k); if (f.icon === 'check') { ctx.strokeStyle = '#2fae5d'; ctx.lineWidth = 24; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(-38, 4); ctx.lineTo(-10, 34); ctx.lineTo(42, -30); ctx.stroke(); } else if (f.icon === 'key') { ctx.strokeStyle = '#e0a100'; ctx.lineWidth = 15; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(-26, 0, 22, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(52, 0); ctx.lineTo(52, 22); ctx.moveTo(30, 0); ctx.lineTo(30, 20); ctx.stroke(); } else { font(f.icon === '?' ? 130 : 90); ctx.fillStyle = f.icon === '?' ? '#e2332c' : '#8a94a3'; ctx.fillText(f.icon === '?' ? '?' : '...', 0, f.icon === '?' ? 8 : -20); } ctx.restore(); }
    } };
  return { cast, shots, cues, fx, overlay };
}
