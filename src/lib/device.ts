import { getDB } from '../store'
// Sounds made on the fly, so nothing needs downloading.
let ctx: AudioContext | null = null
export function unlockAudio() {
  if (!ctx) { try { ctx = new (window.AudioContext || (window as any).webkitAudioContext)() } catch { return } }
  if (ctx.state === 'suspended') ctx.resume()
}
function tone(freq: number, at: number, dur: number, vol: number) {
  if (!ctx) return
  const o = ctx.createOscillator(), g = ctx.createGain()
  o.type = 'sine'; o.frequency.value = freq
  const t = ctx.currentTime + at
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.05)
}
export function sound(kind: 'tick' | 'rest' | 'record' | 'done') {
  if (!getDB().settings.sound) return
  unlockAudio(); if (!ctx) return
  if (kind === 'tick') { tone(880, 0, 0.12, 0.08) }
  else if (kind === 'rest') { tone(784, 0, 0.22, 0.16); tone(988, 0.18, 0.22, 0.16); tone(1319, 0.36, 0.42, 0.16) }
  else if (kind === 'record') { tone(659, 0, 0.18, 0.12); tone(831, 0.12, 0.18, 0.12); tone(988, 0.24, 0.18, 0.12); tone(1319, 0.36, 0.5, 0.14) }
  else { tone(523, 0, 0.2, 0.12); tone(659, 0.15, 0.2, 0.12); tone(784, 0.3, 0.5, 0.14) }
}
export function buzz(ms = 12) { try { navigator.vibrate?.(ms) } catch { /* iPhone has no vibrate */ } }

// Keep the screen on during a workout, where the phone allows it.
let lock: any = null
export async function keepAwake(on: boolean) {
  try {
    if (on && !lock && document.visibilityState === 'visible' && 'wakeLock' in navigator) {
      lock = await (navigator as any).wakeLock.request('screen')
      lock.addEventListener?.('release', () => { lock = null })
    } else if (!on && lock) { await lock.release(); lock = null }
  } catch { lock = null }
}
export const isStandalone = () => (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true)
