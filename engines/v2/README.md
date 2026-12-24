# Style engines 2.0
Three looks, each driven by a scene list (`scenes.json`) and one shared sound engine.
- `stick/`: dressed stickman (poses, moods, outfits, places)
- `block/`: blocky 3D (shadows, hands, lip movement, 6 places)
- `real/`: depth photos, real clips, map flights, film look. `img/meta.json` lists every photo and clip with its licence and author; download them with `dl.py`.
- `shared/`: `cast.json` (script and voices), `voice.py`, `mix.py`, `music.json`

Order: `voice.py tts`, `voice.py`, then `capture.mjs cues` (or `real2.py cues`), `mix.py <project>`, then render.
Measured for a 34.6 s Short on 2 cores with no GPU: stickman 1 min 45 s, real images 2 min 20 s, blocky 3D 8 min 12 s.
Not connected to the app yet.
