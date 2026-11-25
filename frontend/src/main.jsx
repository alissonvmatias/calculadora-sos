import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'

// Dois aplicativos no mesmo site (carregados separadamente, cada um com seu CSS):
//   /          → Calculadora (celular da usuária)
//   /central   → Central de atendimento (quem recebe os alertas)
const ehCentral = window.location.pathname.startsWith('/central')
const App = ehCentral ? lazy(() => import('./central/CentralApp.jsx')) : lazy(() => import('./vitima/VitimaApp.jsx'))

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Suspense fallback={null}>
      <App />
    </Suspense>
  </StrictMode>,
)
