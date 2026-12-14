import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './shared/styles/styles.css'
import { App } from './app/App'
import { appRuntime } from './app/bootstrap'

void appRuntime.persistence.init()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
