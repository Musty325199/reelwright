/** Voices the picker offers. Owner shortlist after listening to the samples; the other samples stay on the release but are not offered.
 *  Descriptions are limited to what the Kokoro docs state (training-data grade), never how a voice sounds. */
export interface VoiceOption { id: string; label: string; grade: string }
export const OFFERED_VOICES: VoiceOption[] = [
  { id: 'af_heart', label: 'Heart (US, female)', grade: 'A' }, { id: 'af_bella', label: 'Bella (US, female)', grade: 'A-' },
  { id: 'am_michael', label: 'Michael (US, male)', grade: 'not checked' }, { id: 'am_fenrir', label: 'Fenrir (US, male)', grade: 'not checked' },
]
/** Samples that exist but are not offered. */
export const HELD_BACK_VOICES = ['af_nicole', 'bf_emma', 'bm_george', 'bm_fable']
/** Per-channel default voice. went-dark: af_heart is PROVISIONAL (owner, 2026-12-22: docs grade A, the only evidence so far; to be changed after comparing). null = not chosen: the app makes the user pick. */
export const CHANNEL_DEFAULT_VOICE: Record<string, string | null> = { 'went-dark': 'af_heart' }
export const isOffered = (id: string) => OFFERED_VOICES.some((v) => v.id === id)
