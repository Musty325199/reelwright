// "Borrowed Time": night street + bedroom. Teen/adult emotional story. Pure function of t.
import { THREE, makeChar, buildStreet, buildRoom } from './blocks.js';
import { L, Le } from './core/timing.js';

export function buildStory(stage) {
  const { scene } = stage;
  buildStreet(stage, 0);
  const RX = 400, RZ = 0; buildRoom(stage, RX, RZ);
  const cast = {}, cues = [], shots = [], flashes = [];
  const add = (id, o) => { const c = makeChar(o); cast[id] = c; scene.add(c.root); return c; };
  add('leo', { shirt: '#4a5a78', pants: '#252a38', hair: '#5a3a22', hairStyle: 'tall', name: 'Leo' });
  add('mom', { shirt: '#c58a9e', pants: '#6b5a7a', hair: '#8a5a3a', hairStyle: 'long', skin: '#e8b88c', name: 'Mom' });
  add('n1', { shirt: '#7a2f2f', pants: '#2b2b33', hair: '#222', hairStyle: 'hat', skin: '#c68d5e', name: 'N1' });
  add('n2', { shirt: '#2f6b4a', pants: '#3a3a3a', hair: '#111', hairStyle: 'cap', skin: '#8d5a3b', name: 'N2' });
  add('n3', { shirt: '#c9a227', pants: '#34495e', hair: '#d9a441', hairStyle: 'long', skin: '#f4d3b3', name: 'N3' });
  add('n4', { shirt: '#5b3f8c', pants: '#2c2c54', hair: '#2a1a10', hairStyle: 'short', glasses: true, skin: '#a6683f', name: 'N4' });
  const push = (id, s) => cast[id].segs.push(s);
  const stay = (id, t0, at, anim, ex = {}) => push(id, { t0, t1: t0, to: at, anim, ...ex });
  const mv = (id, t0, t1, from, to, anim, ex = {}) => push(id, { t0, t1, from, to, anim, ...ex });
  const cue = (t, type, o = {}) => cues.push({ t, type, ...o });
  const shot = (i, off, from, to, look, lookTo, fov, mood, ex = {}) => shots.push({ id: 's' + i + (ex.tag || ''), at: i === 0 ? 0 : L(i) + off, from, to, look, lookTo: lookTo || look, fov, mood, ...ex });
  const WH = '#ffffff';
  // door spots (z) along the street; neighbours stand on the pavement in front of their doors
  const DZ = { n1: [-8.6, 4], n2: [8.6, 20], n3: [-8.6, 36], n4: [8.6, 52] };
  const face = (id) => (DZ[id][0] < 0 ? Math.PI / 2 : -Math.PI / 2);

  // ---------- street, night: opening (lines 0-2)
  Object.keys(DZ).forEach((id) => stay(id, 0, DZ[id], 'idle', { face: 'neutral', yaw: face(id) }));
  mv('leo', 0, L(3) - 0.05, [0, 6], [0, 40], { n: 'walk', speed: 0.8 }, { face: 'sad', yaw: 0 });
  stay('n1', L(2) - 0.1, DZ.n1, 'handout', { face: 'smug', yaw: face('n1'), talk: 1 });
  stay('n1', L(3) - 0.3, DZ.n1, 'idle', { face: 'neutral', yaw: face('n1') });
  // ---------- room (line 3): Leo by the bed, mom lying down
  stay('leo', L(3) - 0.05, [RX + 3.2, RZ - 6], 'sit', { y: 1.0, yaw: -1.0, face: 'cry' });
  stay('mom', L(3) - 0.05, [RX - 1, RZ - 6], 'lie', { y: 3.0, yaw: Math.PI / 2, face: 'neutral' });
  stay('mom', 0, [RX + 40, RZ - 40], 'idle', {}); cast.mom.segs.reverse(); cast.mom.segs.sort((a, b) => a.t0 - b.t0);
  // ---------- street, running door to door (lines 4-6)
  mv('leo', L(4), L(5) - 0.1, [0, 58], [0, 10], { n: 'run' }, { face: 'scared' });
  mv('leo', L(5) - 0.1, L(5) + 1.0, [0, 10], [0, 30], { n: 'run' }, { face: 'scared' });
  mv('leo', L(5) + 1.0, L(6), [0, 30], [0, 52], { n: 'run' }, { face: 'scared' });
  stay('leo', L(6), [0, 52], 'slump', { face: 'sad', yaw: 0 });
  ['n1', 'n2', 'n3', 'n4'].forEach((id, k) => { const tk = L(4) + 0.3 + k * 0.5; stay(id, tk, DZ[id], 'handout', { face: 'smug', yaw: face(id) }); stay(id, L(6) - 0.2, DZ[id], 'shrug', { face: 'smug', yaw: face(id), talk: 1 }); stay(id, L(7), DZ[id], 'idle', { face: 'neutral', yaw: face(id) }); });
  // line 6 close on the neighbours shrugging; line 7 back to the room at dawn
  stay('leo', L(7) - 0.02, [RX + 3.2, RZ - 6], 'sit', { y: 1.0, yaw: -1.0, face: 'cry' });
  stay('leo', L(8) + 0.2, [RX + 3.2, RZ - 6], 'sitTalk', { y: 1.0, yaw: -1.0, face: 'shock' });
  stay('leo', L(9), [RX + 3.2, RZ - 6], 'sit', { y: 1.0, yaw: -1.0, face: 'cry', hair: WH });
  stay('leo', L(11), [RX + 3.2, RZ - 6], 'sit', { y: 1.0, yaw: -1.0, face: 'happy', hair: WH });
  mv('leo', L(12), L(12) + 3.2, [3, 120], [0, 0], { n: 'walk', speed: 0.8 }, { face: 'happy', hair: WH });
  // mom: wakes, sits up (line 8), speaks (line 10)
  stay('mom', L(8) - 0.2, [RX - 1, RZ - 6], 'lie', { y: 3.0, yaw: Math.PI / 2, face: 'neutral' });
  stay('mom', L(8) + 0.4, [RX - 4, RZ - 6], 'sit', { y: 1.5, yaw: 0.45, face: 'neutral', talk: 1 });
  stay('mom', L(10) - 0.1, [RX - 4, RZ - 6], 'sitTalk', { y: 1.5, yaw: 0.45, face: 'happy', talk: 1 });
  stay('mom', L(11), [RX - 4, RZ - 6], 'sit', { y: 1.5, yaw: 0.45, face: 'happy' });
  stay('mom', L(12) - 0.1, [RX - 40, RZ - 80], 'idle', { hide: 1 });
  // street at dawn for line 12 needs neighbours waving
  ['n1', 'n2', 'n3', 'n4'].forEach((id) => stay(id, L(12) - 0.05, DZ[id], 'wave', { face: 'happy', yaw: face(id) }));

  // ---------- cameras
  shot(0, 0, [-3, 3.4, 60], [1.5, 4.0, 56], [0, 6.5, 12], [0, 5.4, 36], 54, 'night', { shake: 0.05 });
  shot(1, 0, [10, 5, 18], [7, 5.2, 22], [-8.6, 4, 4], [-8.6, 4, 4], 42, 'night', { shake: 0.08, punch: [{ t: L(1) + 0.55, a: 0.12 }, { t: L(1) + 1.15, a: 0.12 }, { t: L(1) + 1.75, a: 0.16 }] });
  shot(2, 0, [-1.5, 5.2, 10], [-3.5, 5, 8], [-8.6, 4.4, 4], [-8.6, 4.6, 4], 36, 'night', { shake: 0.05 });
  shot(3, 0, [RX + 8, 9, 24], [RX + 3, 7, 15], [RX - 4, 3.5, -6], [RX - 4, 3.8, -6], 48, 'room', { shake: 0.06 });
  shot(4, 0, [3.5, 4.3, 4], [3, 4.3, -4], [0, 4.4, 36], [0, 4.2, 12], 52, 'night', { shake: 0.45 });
  shot(5, 0, [-0.5, 6.4, 70], [-0.5, 6.4, 66], [0, 4.2, 22], [0, 4.2, 46], 50, 'night', { shake: 0.2, punch: [{ t: L(5) + 0.45, a: 0.1 }, { t: L(5) + 1.5, a: 0.1 }] });
  shot(6, 0, [-2.5, 5.2, 70], [-1.2, 5.2, 66], [0, 4.2, 52], [0, 4.2, 52], 34, 'night', { shake: 0.05 });
  shot(7, 0, [RX + 9, 6.5, 9], [RX + 6, 5.8, 5], [RX - 2, 4, -6], [RX - 1, 4.4, -6], 42, 'dawn', { shake: 0.05 });
  shot(8, 0, [RX + 2, 5.8, 6.5], [RX - 0.5, 5.8, 4], [RX - 4, 5.6, -6], [RX - 4, 5.9, -6], 30, 'dawn', { shake: 0.04 });
  shot(9, 0, [RX + 3.8, 6.1, 4.2], [RX + 3.4, 6.0, 2.8], [RX + 3.2, 5.7, -6], [RX + 3.2, 5.8, -6], 26, 'dawn', { shake: 0.03 });
  shot(10, 0, [RX - 3.5, 6.6, 4.2], [RX - 4, 6.5, 2.8], [RX - 4, 6.3, -6], [RX - 4, 6.4, -6], 27, 'dawn', { shake: 0.03 });
  shot(11, 0, [RX + 3, 6, 6], [RX + 7, 7.5, 17], [RX, 5, -6], [RX, 5.2, -6], 42, 'dawn', { shake: 0.04 });
  shot(12, 0, [4, 5, 40], [1, 5.2, 18], [0, 4, 6], [0, 4.4, 0], 50, 'dawn', { shake: 0.08 });

  // ---------- sound
  [1, 2, 4, 5, 6, 12].forEach((i) => cue(L(i) - 0.04, 'whoosh', { gain: 0.45 }));
  cue(0.2, 'wind', { dur: Le(2), gain: 0.7 });
  cue(L(1) + 0.55, 'tock', { gain: 0.8 }); cue(L(1) + 1.15, 'tock', { gain: 0.8 }); cue(L(1) + 1.75, 'boom', { gain: 0.5 });
  cue(L(2) + 0.6, 'stinger', { gain: 0.7 });
  for (let k = 0; k < 6; k++) cue(L(3) + 0.3 + k * 0.95, 'heartbeat', { gain: 0.5 }); for (let k = 0; k < 3; k++) cue(L(3) + 0.9 + k * 1.6, 'beep', { gain: 0.45 });
  cue(L(4) + 0.3, 'knock'); cue(L(4) + 0.9, 'knock'); cue(L(4) + 1.5, 'knock'); cue(L(4) + 2.1, 'knock');
  cue(L(5) - 0.4, 'riser', { dur: 1.8, gain: 0.8 }); [0.45, 1.5].forEach((o) => cue(L(5) + o, 'thud', { gain: 0.9 })); cue(L(5) + 2.0, 'boom', { gain: 0.8 });
  cue(L(8) - 0.9, 'riser', { dur: 1.6, gain: 0.6 }); cue(L(9) - 0.02, 'boom', { gain: 1.0 }); cue(L(9) + 0.05, 'stinger', { gain: 0.8 });
  cue(L(10) + 2.2, 'sparkle', { gain: 0.5 }); cue(L(12) + 0.1, 'ding', { gain: 0.5 });
  // ---------- impact flashes
  flashes.push({ t: L(9) - 0.02, d: 0.35, a: 0.9 }, { t: L(5) + 2.0, d: 0.22, a: 0.5 }, { t: L(1) + 1.75, d: 0.18, a: 0.45 });
  const fx = () => {};
  return { cast, shots, cues, fx, flashes };
}
