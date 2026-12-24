import { W, H, setCtx, ctx, clamp } from './core/lib.js';
import { T, loadTiming } from './core/timing.js';
import { buildCaptions, drawCaption, captionList } from './core/captions.js';
import { makeStage, evalChar, MOODS, THREE } from './blocks.js';
import { buildStory } from './story.js';

const cv = document.getElementById('cv'), GL = document.getElementById('gl');
setCtx(cv.getContext('2d'));
const OP = (window.OP = { ready: false });
const Q = new URLSearchParams(location.search), RES = +(Q.get('res') || 1), AA = +(Q.get('aa') ?? 1);
const sm = (t) => t * t * (3 - 2 * t);
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

(async () => {
  try {
    await document.fonts.load('124px Anton'); await document.fonts.load('900 100px Inter');
    const script = await (await fetch('script.json', { cache: 'no-store' })).json();
    await loadTiming(); buildCaptions(script); OP.scenes = await (await fetch('scenes.json', { cache: 'no-store' })).json(); await document.fonts.load('170px Anton');
    GL.width = Math.round(W * RES); GL.height = Math.round(H * RES);
    const stage = makeStage(GL, { w: GL.width, h: GL.height, aa: AA });
    const { cast, shots, cues, fx, overlay, flashes = [] } = buildStory(stage);
    shots.sort((a, b) => a.at - b.at);
    // post-fx assets
    const vig = ctx.createRadialGradient(W / 2, H * 0.5, H * 0.28, W / 2, H * 0.5, H * 0.72); vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,0.16)');
    const gc = document.createElement('canvas'); gc.width = gc.height = 256; const gx = gc.getContext('2d'), id = gx.createImageData(256, 256);
    for (let i = 0; i < id.data.length; i += 4) { const v = 128 + (hash(i) - 0.5) * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; } gx.putImageData(id, 0, 0);
    const tv = new THREE.Vector3(), lv = new THREE.Vector3();
    const speaking = (t) => T.words.some((w) => t >= w.s - 0.04 && t <= w.e + 0.08);
    function draw(t) {
      t = clamp(t, 0, T.dur - 1e-4);
      let i = shots.length - 1; while (i > 0 && shots[i].at > t) i--;
      const s = shots[i], end = i < shots.length - 1 ? shots[i + 1].at : T.dur, u = sm(clamp((t - s.at) / (end - s.at)));
      stage.setMood(s.mood || 'day'); const mood = MOODS[s.mood || 'day'];
      const sp = speaking(t); for (const k in cast) evalChar(cast[k], t, sp); fx(t);
      const c = stage.camera; let fov = s.fov;
      for (const p of (s.punch || [])) { const d = t - p.t; if (d > 0) fov *= 1 - p.a * Math.exp(-d * 7); }
      c.fov = fov; c.updateProjectionMatrix();
      tv.fromArray(s.from).lerp(lv.fromArray(s.to), u); const sh = s.shake || 0;
      c.position.set(tv.x + sh * (Math.sin(t * 7.3) + 0.5 * Math.sin(t * 17.1)), tv.y + sh * 0.8 * Math.sin(t * 9.7 + 1), tv.z + sh * 0.6 * Math.sin(t * 6.1 + 2));
      tv.fromArray(s.look).lerp(lv.fromArray(s.lookTo), u); c.lookAt(tv.x + sh * 0.5 * Math.sin(t * 8.2), tv.y + sh * 0.5 * Math.sin(t * 11.3), tv.z);
      stage.renderer.render(stage.scene, c);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.letterSpacing = '0px'; ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(GL, 0, 0, W, H);
      if (mood.grade) { ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = mood.grade; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over'; }
      ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
      const f = Math.floor(t * 30); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.02;
      const ox = Math.floor(hash(f) * 256), oy = Math.floor(hash(f + 99) * 256);
      for (let y = -256; y < H; y += 256) for (let x = -256; x < W; x += 256) ctx.drawImage(gc, x + ox, y + oy);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      for (const fl of flashes) { const d = t - fl.t; if (d >= 0 && d < fl.d) { ctx.globalAlpha = (1 - d / fl.d) * (fl.a || 0.8); ctx.fillStyle = fl.color || '#fff'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; } }
      const fade = clamp((T.dur - t) / 0.2);
      if (fade < 1) { ctx.fillStyle = '#000'; ctx.globalAlpha = 1 - fade; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
      if (overlay) overlay(t); drawCaption(t);
    }
    OP.draw = draw; OP.duration = () => T.dur;
    OP.frame = (t, q = 0.92) => { draw(t); return cv.toDataURL('image/jpeg', q); };
    OP.shots = () => shots.map((s, i) => ({ id: s.id, at: +s.at.toFixed(3), end: +(i < shots.length - 1 ? shots[i + 1].at : T.dur).toFixed(3), note: s.mood || '' }));
    OP.captions = () => captionList().map((c) => ({ s: +c.s.toFixed(3), e: +c.e.toFixed(3), text: c.text }));
    OP.cues = () => cues.slice().sort((a, b) => a.t - b.t);
    OP.ready = true;
    if (Q.has('t')) draw(+Q.get('t'));
  } catch (e) { OP.bootError = String((e && e.stack) || e); console.error(e); }
})();
