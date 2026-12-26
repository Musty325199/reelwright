import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import * as Dialog from '@radix-ui/react-dialog'
import { ArrowLeft, FolderOpen, Plus, Radio, PackageCheck, Palette, MoreHorizontal, Gauge, Settings, WifiOff, Info, ChevronRight } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { scrolledBy, toTop } from '../lib/scroll'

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
  useEffect(() => { const f = () => setScrolled(scrolledBy() > 6); f(); document.addEventListener('scroll', f, { passive: true, capture: true }); return () => document.removeEventListener('scroll', f, { capture: true }) }, [])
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
            <p className="m-0 pt-3 text-sm text-muted">Version {__BUILD__}</p>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </header>
  )
}

export function Page({ children }: { children: ReactNode }) {
  return <main className="px-4 md:px-8 pb-8 max-w-[1120px] lg:max-w-[1360px]">{children}</main>
}

/** On a phone the page itself never scrolls: only .rw-scroll does, and the tab bar is a plain row under it. So nothing the browser does while scrolling can move the bar.
 *  The iPhone may leave the whole page pushed up after the keyboard closes; that is put back here. */
export default function Shell() {
  const { pathname } = useLocation(); useEffect(() => { toTop() }, [pathname])
  useEffect(() => { const back = () => window.setTimeout(() => { const a = document.activeElement; if (!(a instanceof HTMLElement && a.matches('input, textarea, select'))) window.scrollTo(0, 0) }, 80); const vv = window.visualViewport; document.addEventListener('focusout', back); vv?.addEventListener('resize', back); return () => { document.removeEventListener('focusout', back); vv?.removeEventListener('resize', back) } }, [])
  return (
    <div className="rw-shell md:min-h-dvh md:grid md:grid-cols-[88px_1fr] lg:grid-cols-[232px_1fr]">
      <nav data-testid="tabbar" aria-label="Main" className="rw-tabbar relative z-20 bg-surface border-t-2 border-line pb-[var(--safe-b)] md:static md:border-t-0 md:border-r-2 md:pb-0 md:sticky md:top-0 md:h-dvh">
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
      <div data-scroll className="rw-scroll pb-6 md:pb-0 min-w-0"><Outlet /></div>
    </div>
  )
}
