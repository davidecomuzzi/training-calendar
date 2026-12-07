import { mount } from 'svelte'
import './styles/tokens.css'
import './styles/global.css'
import App from './App.svelte'

// iOS Safari applies :active (our pressed states) on touch only when a touch listener exists.
document.addEventListener('touchstart', () => {}, { passive: true })

const app = mount(App, { target: document.getElementById('app')! })

export default app
