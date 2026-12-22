"""Kokoro TTS for the render job. Usage: python kokoro_tts.py sentences.json outdir [voice]
sentences.json is a JSON list of strings; writes outdir/s000.wav, s001.wav ... (24 kHz mono).
Model files are downloaded once (Apache-2.0 model, MIT code) into ./models."""
import json, os, sys, urllib.request
import soundfile as sf
from kokoro_onnx import Kokoro

BASE = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/"
sents = json.load(open(sys.argv[1], encoding="utf-8"))
out = sys.argv[2]; voice = sys.argv[3] if len(sys.argv) > 3 else "af_sarah"
M = os.environ.get("KOKORO_MODELS", "models")
os.makedirs(out, exist_ok=True); os.makedirs(M, exist_ok=True)
for f in ("kokoro-v1.0.onnx", "voices-v1.0.bin"):
    p = os.path.join(M, f)
    if not os.path.exists(p):
        urllib.request.urlretrieve(BASE + f, p)
k = Kokoro(os.path.join(M, "kokoro-v1.0.onnx"), os.path.join(M, "voices-v1.0.bin"))
for i, t in enumerate(sents):
    samples, sr = k.create(t, voice=voice, speed=1.0, lang="en-us")
    sf.write(os.path.join(out, f"s{i:03d}.wav"), samples, sr)
print("kokoro ok", len(sents))
