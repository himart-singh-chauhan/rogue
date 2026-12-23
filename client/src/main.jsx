import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './responsive.css'
import { AuthProvider } from './context/AuthContext.jsx'
import App from './App.jsx'
import { reloadForNewVersion } from './utils/chunkReload'

// Vite reports a missing file from an older deploy here: reload once to the new version
window.addEventListener('vite:preloadError', (event) => {
  if (reloadForNewVersion()) event.preventDefault()
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>,
)
