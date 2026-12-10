import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/tokens.css'
import './styles/base.css'
import './styles/components.css'
import './styles/header.css'
import './styles/request.css'
import './styles/preview.css'
import './styles/status.css'
import './styles/workspace.css'
import './styles/original-pane.css'
import './styles/points-pane.css'
import './styles/brief-editor.css'
import './styles/checklist.css'
import './styles/questions.css'
import './styles/reply-box.css'
import './styles/spread-panel.css'
import './styles/tabs.css'
import './styles/footer.css'
import './styles/motion.css'
import './styles/layout-index.css'
import './styles/layout-index2.css'
import './styles/parts/index.css'
import { ToastProvider } from './components/Toast.tsx'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <App />
    </ToastProvider>
  </StrictMode>,
)
