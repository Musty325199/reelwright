import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Routes, Route } from 'react-router-dom'
import './styles/base.css'
import Shell from './components/Shell'
import * as S from './screens/Screens'
import { FilmPage, Live, NewFilm, Packages, Projects } from './screens/Films'
import { DevChecklist } from './screens/Dev'
import Presets from './screens/Presets'
import { lazy, Suspense } from 'react'
const Research = lazy(() => import('./screens/Research'))
const Rank = lazy(() => import('./screens/Rank'))
const Topics = lazy(() => import('./screens/Topics'))
const Providers = lazy(() => import('./screens/Providers'))
const Script = lazy(() => import('./screens/Script'))
const Shots = lazy(() => import('./screens/Shots'))
const Phone = lazy(() => import('./screens/Phone'))
const PhoneJob = lazy(() => import('./screens/PhoneJob'))
const PhoneShots = lazy(() => import('./screens/PhoneShots'))
const Lazy = ({ children }: { children: React.ReactNode }) => <Suspense fallback={null}>{children}</Suspense>

// a new version takes over by itself: never the old saved copy again. Not while something is being typed.
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller; let due = false; const typing = () => { const a = document.activeElement; return a instanceof HTMLElement && a.matches('input, textarea') }
  const go = () => { if (due && !typing()) location.reload() }
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had || due) return; due = true; go() }); document.addEventListener('focusout', () => setTimeout(go, 400))
  const look = () => { if (document.visibilityState === 'visible') void navigator.serviceWorker.getRegistration().then((r) => r?.update()).catch(() => { /* offline */ }) }; document.addEventListener('visibilitychange', look); setTimeout(look, 1500)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Projects />} />
          <Route path="new" element={<NewFilm />} />
          <Route path="rank" element={<Lazy><Rank /></Lazy>} />
          <Route path="live" element={<Live />} />
          <Route path="packages" element={<Packages />} />
          <Route path="film" element={<FilmPage />} />
          <Route path="studio" element={<Presets />} />
          <Route path="project/topics" element={<Lazy><Topics /></Lazy>} />
          <Route path="project/research" element={<Lazy><Research /></Lazy>} />
          <Route path="project/script" element={<Lazy><Script /></Lazy>} />
          <Route path="project/shots" element={<Lazy><Shots /></Lazy>} />
          <Route path="phone" element={<Lazy><Phone /></Lazy>} />
          <Route path="phone/job" element={<Lazy><PhoneJob /></Lazy>} />
          <Route path="phone/shots" element={<Lazy><PhoneShots /></Lazy>} />
          <Route path="providers" element={<Lazy><Providers /></Lazy>} />
          <Route path="settings" element={<S.Settings />} />
          <Route path="offline" element={<S.Offline />} />
          <Route path="about" element={<S.About />} />
          <Route path="dev/checklist" element={<DevChecklist />} />
          <Route path="*" element={<S.NotFound />} />
        </Route>
      </Routes>
    </HashRouter>
  </StrictMode>,
)
