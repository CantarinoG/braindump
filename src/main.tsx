import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import { initTheme } from './lib/theme'
import { desktopView } from './lib/desktop'
import { QuickView, RecorderView } from './desktop/DesktopViews'

initTheme()
if (desktopView) document.documentElement.classList.add('desktop-popup')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {desktopView === 'recorder' ? <RecorderView /> : desktopView === 'quick' ? <QuickView /> : <App />}
  </StrictMode>,
)
