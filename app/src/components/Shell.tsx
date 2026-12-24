import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import * as Dialog from '@radix-ui/react-dialog'
import { ArrowLeft, FolderOpen, Plus, Radio, PackageCheck, Palette, MoreHorizontal, Gauge, Settings, WifiOff, Info, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

const TABS = [
  { to: '/', label: 'Projects', icon: FolderOpen, end: true },
  { to: '/new', label: 'New', icon: Plus, hero: true },
  { to: '/live', label: 'Live', icon: Radio },
  { to: '/packages', label: 'Packages', icon: PackageCheck },
  { to: '/studio', label: 'Studio', icon: Palette },
]

export function Header({ title, kicker, back }: { title: string; kicker?: string; back?: string }) {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const nav = useNavigate()
  const go = (to: string) => { setOpen(false); nav(to) }
  useEffect(() => { const f = () => setScrolled(window.scrollY > 6); f(); window.addEventListener('scroll', f, { passive: true }); return () => window.removeEventListener('scroll', f) }, [])
  return (
    <header className={`topbar ${scrolled ? 'topbar-compact' : ''}`}>
      {back && <Link to={back} className="btn quiet !min-h-12 !w-12 !p-0 shrink-0" aria-label="Back"><ArrowLeft size={22} aria-hidden /></Link>}
      <div className="min-w-0 flex-1">
        {kicker && <p className="label-caps topbar-kicker">{kicker}</p>}
        <h1 className="topbar-title truncate">{title}</h1>
      </div>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger className="btn quiet !min-h-12 !w-12 !p-0" aria-label="More: providers, settings, about"><MoreHorizontal /></Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-30" style={{ background: 'color-mix(in srgb, var(--c-text) 45%, transparent)' }} />
          <Dialog.Content className="fixed z-30 inset-x-0 bottom-0 bg-surface rounded-t-[20px] border-t-2 border-linestrong px-4 pt-2 pb-[calc(var(--safe-b)+16px)] md:inset-x-auto md:right-6 md:bottom-auto md:top-20 md:w-96 md:rounded-[20px] md:border-2">
            <div className="mx-auto my-2 h-1.5 w-12 rounded-full bg-linestrong md:hidden" aria-hidden />
            <Dialog.Title className="text-xl mb-1">More</Dialog.Title>
            <Dialog.Description className="text-muted mb-3">Tools you check now and then.</Dialog.Description>
            <ul className="m-0 p-0 list-none grid">
              {([['/providers', Gauge, 'Providers', 'Quota and status'], ['/phone', Radio, 'Connection and self-test', 'Studio address, passphrase, older jobs'], ['/settings', Settings, 'Settings', 'Theme, motion, fonts'], ['/offline', WifiOff, 'Offline and storage', 'What is kept on this device'], ['/about', Info, 'About and licences', 'Credits for fonts and media']] as [string, typeof Gauge, string, string][]).map(([to, I, t, d]) => (
                <li key={to}><button onClick={() => go(to)} className="w-full min-h-14 flex items-center gap-3 py-2 text-left bg-transparent border-0 border-b border-line cursor-pointer"><I size={22} aria-hidden /><span className="flex-1"><span className="block font-semibold">{t}</span><span className="block text-sm text-muted">{d}</span></span><ChevronRight size={18} className="text-muted" aria-hidden /></button></li>
              ))}
            </ul>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </header>
  )
}

export function Page({ children }: { children: ReactNode }) {
  return <main className="px-4 md:px-8 pb-8 max-w-[1120px]">{children}</main>
}

/** Pins the tab bar to the VISIBLE bottom edge. Method from MDN "Visual Viewport API" (position: device-fixed): the bar is fixed, and is moved by
 *  visualViewport.height - layoutViewport.height + visualViewport.offsetTop, with the layout viewport measured on a hidden fixed 100% x 100% probe.
 *  The shift is only written when it changes by at least 1px, to limit the flicker MDN warns about. */
function useVisibleBottom(nav: React.RefObject<HTMLElement | null>, probe: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const vv = window.visualViewport; const el = nav.current; const pr = probe.current
    if (!vv || !el || !pr) return
    let last = 0
    const apply = () => {
      const shift = Math.round((vv.height - pr.getBoundingClientRect().height + vv.offsetTop) * 2) / 2
      if (Math.abs(shift - last) < 1 && !(shift === 0 && last !== 0)) return
      last = shift; document.documentElement.style.setProperty('--vv-shift', `${shift}px`)
    }
    apply(); vv.addEventListener('resize', apply); vv.addEventListener('scroll', apply); window.addEventListener('scroll', apply, { passive: true }); window.addEventListener('orientationchange', apply)
    return () => { vv.removeEventListener('resize', apply); vv.removeEventListener('scroll', apply); window.removeEventListener('scroll', apply); window.removeEventListener('orientationchange', apply) }
  }, [nav, probe])
}

export default function Shell() {
  const navRef = useRef<HTMLElement | null>(null); const probeRef = useRef<HTMLDivElement | null>(null)
  useVisibleBottom(navRef, probeRef)
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[88px_1fr] lg:grid-cols-[232px_1fr]">
      <div ref={probeRef} aria-hidden data-testid="layout-viewport-probe" style={{ position: 'fixed', left: 0, top: 0, width: '100%', height: '100%', visibility: 'hidden', pointerEvents: 'none' }} />
      <nav ref={navRef} data-testid="tabbar" aria-label="Main" className="rw-tabbar fixed bottom-0 inset-x-0 z-20 bg-surface border-t-2 border-line pb-[var(--safe-b)] md:static md:border-t-0 md:border-r-2 md:pb-0 md:sticky md:top-0 md:h-dvh">
        <ul className="m-0 p-0 list-none grid grid-cols-5 h-[var(--tabbar-h)] md:h-auto md:grid-cols-1 md:gap-1 md:p-3 md:pt-8">
          <li className="hidden lg:block md:px-3 md:pb-6"><span className="font-display font-extrabold text-xl">Reelwright</span></li>
          {TABS.map(({ to, label, icon: I, end, hero }) => (
            <li key={to} className="grid place-items-center">
              <NavLink to={to} end={end} className={({ isActive }) => `relative flex flex-col lg:flex-row items-center justify-center gap-0.5 lg:gap-3 min-h-12 min-w-12 w-full lg:justify-start lg:px-3 rounded-[12px] no-underline text-[0.6875rem] lg:text-base font-semibold ${isActive ? 'text-ink' : 'text-muted'} ${hero ? '' : ''}`} aria-label={label}>
                {({ isActive }) => (<>
                  {isActive && !hero && <span aria-hidden className="absolute top-0 h-[3px] w-8 rounded-b bg-tape md:hidden" />}
                  {hero
                    ? <span className="grid place-items-center size-12 -mt-5 md:mt-0 rounded-full bg-accent text-onaccent border-2 border-surface shadow-[0_3px_0_var(--c-line-strong)]"><I size={26} strokeWidth={2.5} aria-hidden /></span>
                    : <I size={22} strokeWidth={isActive ? 2.5 : 1.75} aria-hidden />}
                  <span className={hero ? 'md:hidden lg:inline' : 'md:hidden lg:inline'}>{label}</span>
                </>)}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="pb-[calc(var(--tabbar-h)+var(--safe-b)+16px)] md:pb-0 min-w-0"><Outlet /></div>
    </div>
  )
}
