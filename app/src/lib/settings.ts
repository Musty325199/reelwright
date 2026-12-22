import { useSyncExternalStore } from 'react'
export type Theme = 'auto' | 'light' | 'dark'
export type Motion = 'balanced' | 'reduced' | 'off'
export type Font = 'studio' | 'readable'
type S = { theme: Theme; motion: Motion; font: Font }
const KEY = 'rw.settings'
let state: S = { theme: 'auto', motion: 'balanced', font: 'studio', ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
const subs = new Set<() => void>()
function apply() {
  const r = document.documentElement
  if (state.theme === 'auto') r.removeAttribute('data-theme'); else r.dataset.theme = state.theme
  r.dataset.motion = state.motion
  r.dataset.font = state.font
  const bg = getComputedStyle(r).getPropertyValue('--c-bg').trim()
  if (bg) document.querySelectorAll('meta[name="theme-color"]').forEach((m) => { m.setAttribute('content', bg); m.removeAttribute('media') })
  try { localStorage.setItem('rw.theme', state.theme) } catch { /* ignore */ }
}
apply()
export const setSettings = (p: Partial<S>) => { state = { ...state, ...p }; localStorage.setItem(KEY, JSON.stringify(state)); apply(); subs.forEach((f) => f()) }
export const useSettings = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => state)
