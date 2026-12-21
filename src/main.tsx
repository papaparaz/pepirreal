import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { SoundProgress } from './components/SoundProgress'
import App from './App.tsx'
import { init } from './state/store'
import { resumeSync } from './sync/account'
import { listenForNativeLinks } from './lib/nativeLinks'

void init()
resumeSync()
listenForNativeLinks()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <SoundProgress />
  </StrictMode>,
)
