import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

// Self-hosted fonts, only the latin and vietnamese subsets, to avoid third-party requests and extra payload.
import '@fontsource/montserrat/latin-400.css'
import '@fontsource/montserrat/latin-500.css'
import '@fontsource/montserrat/latin-600.css'
import '@fontsource/montserrat/latin-700.css'
import '@fontsource/montserrat/vietnamese-400.css'
import '@fontsource/montserrat/vietnamese-500.css'
import '@fontsource/montserrat/vietnamese-600.css'
import '@fontsource/montserrat/vietnamese-700.css'

import './index.css'
import { App } from './app'

const rootEl = document.getElementById('root')
if (!rootEl) throw new Error('#root không tồn tại trong index.html')

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
