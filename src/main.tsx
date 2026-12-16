import './lib/px'
import { render } from 'preact'
import { registerSW } from 'virtual:pwa-register'
import { App } from './App'
import { loadDB, flush } from './store'
import './styles.css'

loadDB().then(() => {
  render(<App />, document.getElementById('app')!)
  document.getElementById('boot')?.remove()
})
// A new version is ready. Never reload in the middle of a tap: wait until the app is
// just opened, or goes to the background, so nothing you just did is lost.
let touched = false, pending = false
addEventListener('pointerdown', () => { touched = true }, { capture: true })
const reloadNow = () => { pending = false; flush().finally(() => location.reload()) }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { touched = false; if (pending) reloadNow() }
})
registerSW({
  immediate: true,
  onNeedReload() {
    if (!touched || document.visibilityState === 'hidden') reloadNow()
    else pending = true
  },
  // Home screen apps on iPhone often wake from the background instead of starting fresh,
  // so look for a new version each time the app comes back to the front.
  onRegisteredSW(_url, reg) {
    if (!reg) return
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}) })
  },
})
