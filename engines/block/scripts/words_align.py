"""Real word timings for the captions: forced alignment of the script text against the actual narration audio.
Replaces words_est.py (which only guessed from word length and drifted up to ~0.7 s).
  python3 scripts/words_align.py <project>     -> data/words.json  [{w, line, s, e}]
Needs: pip install pocketsphinx   (its English model ships inside the wheel, no download).
Run AFTER voice.py and polish_voice.sh (it reads the clean data/narration_raw.wav when it exists)."""
import json, re, subprocess, sys, tempfile
from pathlib import Path
import numpy as np
from pocketsphinx import Decoder, Config

P = Path(sys.argv[1]); S = json.loads((P / 'script.json').read_text())
LN = json.loads((P / 'data/lines.json').read_text())['lines']
src = P / 'data/narration_raw.wav'
if not src.exists(): src = P / 'data/narration.wav'
with tempfile.TemporaryDirectory() as td:
    raw = Path(td) / 'n.raw'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(src), '-ac', '1', '-ar', '16000', '-f', 's16le', str(raw)], check=True)
    pcm = np.fromfile(raw, dtype=np.int16)
SR = 16000; TOTAL = len(pcm) / SR
cfg = Config(); cfg.set_string('-loglevel', 'FATAL'); dec = Decoder(cfg)
SKIP = {'<s>', '</s>', '<sil>', '[NOISE]', '[SPEECH]'}
FILL = [(3, 'you'), (5, 'water'), (8, 'together'), (99, 'unfortunately')]    # stand-ins for words missing from the dictionary


def estimate(toks, a, b):
    w = [len(re.sub(r'[^A-Za-z0-9]', '', t)) + 2.5 for t in toks]; tot = sum(w); out = []; t = a
    for tk, wi in zip(toks, w):
        d = (b - a) * wi / tot; out.append((t, t + d * 0.92)); t += d
    return out


def align_line(i):
    ln = LN[i]; toks = S['lines'][i]['text'].split()
    subs, owner = [], []
    for k, tk in enumerate(toks):
        for sub in re.sub(r"[^a-z']", ' ', tk.lower()).split(): subs.append(sub); owner.append(k)
    if not subs: return None
    shown = [w if dec.lookup_word(w) else next(f for n, f in FILL if len(w) <= n) for w in subs]
    a0 = max(0.0, ln['start'] - 0.2); b0 = min(TOTAL, ln['end'] + 0.2)
    seg = pcm[int(a0 * SR):int(b0 * SR)]
    dec.set_align_text(' '.join(shown)); dec.start_utt(); dec.process_raw(seg.tobytes(), no_search=False, full_utt=True); dec.end_utt()
    got = [(s.start_frame / 100 + a0, (s.end_frame + 1) / 100 + a0) for s in dec.seg() if s.word not in SKIP and not s.word.startswith('++')]
    if len(got) != len(subs): return None
    res = [None] * len(toks)
    for (s, e), k in zip(got, owner):
        res[k] = (s, e) if res[k] is None else (res[k][0], e)
    return res


out, bad = [], []
for i, ln in enumerate(LN):
    toks = S['lines'][i]['text'].split()
    try: r = align_line(i)
    except Exception as ex: r = None
    if r is None:
        bad.append(i); r = estimate(toks, ln['start'], ln['end'])
    prev = ln['start']
    for k, tk in enumerate(toks):
        s, e = r[k] if r[k] else (prev, prev + 0.05)
        s = max(s, prev - 0.02); e = max(e, s + 0.06); out.append({'w': tk, 'line': i, 's': round(s, 3), 'e': round(e, 3)}); prev = e
(P / 'data/words.json').write_text(json.dumps(out, indent=1))
print(f'{len(out)} words aligned to the audio' + (f' (lines estimated instead: {bad})' if bad else ''))
