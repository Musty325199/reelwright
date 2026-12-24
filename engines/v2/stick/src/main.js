import { W, H, setCtx, ctx, clamp } from './lib.js';
import { T, loadTiming } from './timing.js';
const cv = document.getElementById('cv'); setCtx(cv.getContext('2d')); const OP = (window.OP = { ready: false }); const Q = new URLSearchParams(location.search);
(async () => { try {
  for (const f of ['900 100px Inter', '800 92px Inter', '100px Anton']) await document.fonts.load(f);
  await loadTiming();
  if (Q.has('rig')) { const m = await import('./rigtest.js'); OP.draw = m.rigFrame; OP.shots = OP.captions = OP.cues = () => []; }
  else { const m = await import('./player.js'); await m.init(OP); }
  OP.duration = () => T.dur; OP.frame = (t, q = 0.92) => { OP.draw(t); return cv.toDataURL('image/jpeg', q); }; OP.ready = true;
} catch (e) { OP.bootError = String(e && e.stack || e); console.error(e); } })();
