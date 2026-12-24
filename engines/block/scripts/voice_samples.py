"""Make short voice samples so the person can listen and choose.  usage: voice_samples.py <outdir> "text" voice1 voice2 ...
A voice can be a blend: "af_heart:0.6+af_nicole:0.4".  Writes <outdir>/<voice>.wav (already cleaned like the real narration)."""
import os, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.io import wavfile
sys.path.insert(0, str(Path(__file__).parent)); import voice as V
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True); text = sys.argv[2]
from kokoro_onnx import Kokoro
k = Kokoro(str(V.KDIR / 'kokoro-v1.0.onnx'), str(V.KDIR / 'voices-v1.0.bin'))
for spec in sys.argv[3:]:
    v = V.resolve_voice(k, spec); lang = V.lang_of(spec)
    x = V.trim(np.asarray(k.create(text, voice=v, speed=1.0, lang=lang)[0], dtype=np.float64)); x = x / (np.abs(x).max() + 1e-9) * 0.9
    name = spec.replace(':', '').replace('+', '_'); raw = out / f'{name}_raw.wav'
    wavfile.write(raw, V.SR, (x * 32767).astype(np.int16))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(raw), '-af', 'highpass=f=80,equalizer=f=250:t=q:w=1:g=-1.5,equalizer=f=3000:t=q:w=1.1:g=1.8,deesser=i=0.25:f=0.5,acompressor=threshold=-22dB:ratio=2.2:attack=15:release=220:makeup=2,alimiter=limit=0.92:level=0,loudnorm=I=-16:TP=-1.5', str(out / f'{name}.wav')], check=True)
    raw.unlink(); print(out / f'{name}.wav')
