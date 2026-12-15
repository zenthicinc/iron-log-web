import './lib/px'
import { render } from 'preact'
import { registerSW } from 'virtual:pwa-register'
import { App } from './App'
import { loadDB } from './store'
import './styles.css'

loadDB().then(() => {
  render(<App />, document.getElementById('app')!)
  document.getElementById('boot')?.remove()
})
registerSW({
  immediate: true,
  // Home screen apps on iPhone often wake from the background instead of starting fresh,
  // so look for a new version each time the app comes back to the front.
  onRegisteredSW(_url, reg) {
    if (!reg) return
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}) })
  },
})
