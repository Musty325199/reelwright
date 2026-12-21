export type StepState = 'pending' | 'running' | 'done' | 'failed' | 'waiting'
export type Step = {
  id: string; title: string; state: StepState
  provider?: string; fellBackFrom?: string; fallbackReason?: string
  percent?: number; seconds?: number; error?: string; note?: string
}
export const STEP_TITLES: [string, string][] = [
  ['research', 'Research'], ['facts', 'Facts table'], ['script', 'Script'], ['approval', 'Your approval'], ['voice', 'Voiceover'],
  ['visuals', 'Stock and visuals'], ['render', 'Edit and render'], ['gate', 'Quality gate'], ['thumbs', 'Thumbnails'], ['meta', 'Metadata'], ['ready', 'Package ready'],
]
