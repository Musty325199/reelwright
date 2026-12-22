# Kokoro voices: what is known

Source read on 2026-12-22: the model's own VOICES.md (huggingface.co/hexgrad/Kokoro-82M) and the kokoro-onnx README.

- v1.0 has 54 voices in 8 languages. English: 11 female + 9 male American, 4 female + 4 male British.
- The docs give per voice a **Target Quality** (of the reference voice), a **Training Duration** bucket and an **Overall Grade** that "estimates the quality and quantity of its associated training data". They say: "Subjectively, voices will sound better or worse to different people."
- Highest English grades: af_heart A, af_bella A-, af_nicole B-, bf_emma B-. Several male voices grade D or F+ (am_adam F+). Most male voices are C+ or lower.
- The docs give **no description of how any voice sounds** and name no best voice. A grade describes training data, not sound. Nothing in the studio describes a voice's sound.
- So the recommendation step offers voices by grade and register (female/male, US/UK) and **renders a short sample of each** so you decide by ear: workflow `Voice samples` (`.github/workflows/voice-samples.yml`) renders one neutral sentence per voice and attaches the WAV files to a release you can open in Safari.

## Owner shortlist (after listening)
Offered in the picker: af_heart, af_bella, am_michael, am_fenrir (`core/src/voices.ts`). Held back, samples kept but not offered: af_nicole, bf_emma, bm_george, bm_fable. Default voice for the Went Dark channel: **af_heart, provisional** (owner, 2026-12-22; docs grade A is the only evidence so far; to be changed after comparing). Grades shown only where read from the Kokoro docs (af_heart A, af_bella A-); the male voices' grades are marked "not checked".
