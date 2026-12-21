import { useSyncExternalStore } from 'react'
export type Theme = 'auto' | 'light' | 'dark'
export type Motion = 'balanced' | 'reduced' | 'off'
type S = { theme: Theme; motion: Motion }
const KEY = 'rw.settings'
let state: S = { theme: 'auto', motion: 'balanced', ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
const subs = new Set<() => void>()
function apply() {
  const r = document.documentElement
  if (state.theme === 'auto') r.removeAttribute('data-theme'); else r.dataset.theme = state.theme
  r.dataset.motion = state.motion
  try { localStorage.setItem('rw.theme', state.theme) } catch { /* ignore */ }
}
apply()
export const setSettings = (p: Partial<S>) => { state = { ...state, ...p }; localStorage.setItem(KEY, JSON.stringify(state)); apply(); subs.forEach((f) => f()) }
export const useSettings = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => state)
