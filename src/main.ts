import { mount } from 'svelte'
import './styles/tokens.css'
import './styles/global.css'
import App from './App.svelte'

// iOS Safari applies :active (our pressed states) on touch only when a touch listener exists.
document.addEventListener('touchstart', () => {}, { passive: true })

const app = mount(App, { target: document.getElementById('app')! })

// Ask the browser not to clear our data under storage pressure (Safari grants it to Home Screen apps).
navigator.storage?.persist?.().catch(() => {})

// Offline app shell (public/sw.js), only in the built app: the dev server must always serve fresh code.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}

export default app
