import { createRoot } from 'react-dom/client'
import { App } from './app/App'

const root = document.getElementById('root')
if (!root) throw new Error('Universe root was not found')

createRoot(root).render(<App />)

if (import.meta.env.MODE === 'test' || import.meta.env.MODE === 'public-preview' || import.meta.env.VITE_PUBLIC_PREVIEW === '1') {
  void import('./test/EncounterTestBridge').then(({ encounterTestBridge }) => { window.__universeEncounterTest = encounterTestBridge })
}
