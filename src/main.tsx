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
registerSW({ immediate: true })
