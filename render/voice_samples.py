"""Voice samples: python voice_samples.py "sentence" outdir voice1,voice2,...  -> outdir/<voice>.wav (24 kHz mono). Same engine and model files as the render step."""
import os, sys, urllib.request
import soundfile as sf
from kokoro_onnx import Kokoro

BASE = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/"
text, out, voices = sys.argv[1], sys.argv[2], [v for v in sys.argv[3].split(",") if v]
M = os.environ.get("KOKORO_MODELS", "models"); os.makedirs(out, exist_ok=True); os.makedirs(M, exist_ok=True)
for f in ("kokoro-v1.0.onnx", "voices-v1.0.bin"):
    p = os.path.join(M, f)
    if not os.path.exists(p): urllib.request.urlretrieve(BASE + f, p)
k = Kokoro(os.path.join(M, "kokoro-v1.0.onnx"), os.path.join(M, "voices-v1.0.bin"))
for v in voices:
    lang = "en-gb" if v.startswith("b") else "en-us"
    samples, sr = k.create(text, voice=v, speed=1.0, lang=lang)
    sf.write(os.path.join(out, f"{v}.wav"), samples, sr); print("ok", v)
