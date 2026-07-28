import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

// Montserrat self-host. KHÔNG dùng Google Fonts CDN — app private thì
// không nên có request ra third-party làm lộ dấu vết sử dụng.
//
// Nạp ĐÚNG 2 subset cần dùng. Import `400.css` trần sẽ kéo cả 5 subset
// (latin, latin-ext, cyrillic, cyrillic-ext, vietnamese) = 40 file font.
// Học sinh thi tại nhà trên mạng yếu → payload font có ý nghĩa thật.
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
