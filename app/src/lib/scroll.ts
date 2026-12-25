/** On a phone the middle of the app scrolls, on wide screens the page does. */
const box = () => document.querySelector<HTMLElement>('[data-scroll]')
export const scrolledBy = () => Math.max(window.scrollY, box()?.scrollTop ?? 0)
export const toTop = () => { window.scrollTo({ top: 0 }); box()?.scrollTo({ top: 0 }) }
