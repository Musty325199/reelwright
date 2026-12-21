import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Routes, Route } from 'react-router-dom'
import './styles/base.css'
import Shell from './components/Shell'
import * as S from './screens/Screens'
import { DevChecklist } from './screens/Dev'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<S.Projects />} />
          <Route path="new" element={<S.NewVideo />} />
          <Route path="live" element={<S.Live />} />
          <Route path="packages" element={<S.Packages />} />
          <Route path="studio" element={<S.Studio />} />
          <Route path="providers" element={<S.Providers />} />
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
