import layout from '../data/bodyLayout.json'
import type { Muscle } from '../types'

const BASE = import.meta.env.BASE_URL + 'body/'
type View = 'front' | 'back'
const L = layout as { aspect: number; layers: Record<View, Record<string, number[]>>; coverage: Record<string, number[]> }

export function Figure({ view, primary, secondary = [], size = 'md', glow = true }:
  { view: View; primary: Muscle[]; secondary?: Muscle[]; size?: 'md' | 'lg'; glow?: boolean }) {
  const lay = L.layers[view]
  const layer = (g: Muscle, op: number) => {
    const b = lay[g]; if (!b) return null
    return <img key={view + g} class="lay" src={`${BASE}${size}/${view}-${g}.webp`} alt="" decoding="async"
      style={{ left: `${b[0] * 100}%`, top: `${b[1] * 100}%`, width: `${b[2] * 100}%`, height: `${b[3] * 100}%`, opacity: op }} />
  }
  const sec = secondary.filter((m) => !primary.includes(m))
  return (
    <div class="figure" style={{ aspectRatio: String(L.aspect) }}>
      <img class="base" src={`${BASE}${size}/${view}.webp`} alt="" decoding="async" />
      {sec.map((g) => layer(g, 0.5))}
      <div class={glow ? 'glow' : ''} style={{ position: 'absolute', inset: 0 }}>{primary.map((g) => layer(g, 1))}</div>
    </div>
  )
}

export function BodyPair({ primary, secondary = [], size = 'md', style }:
  { primary: Muscle[]; secondary?: Muscle[]; size?: 'md' | 'lg'; style?: any }) {
  return (
    <div class="body-pair" style={style}>
      <Figure view="front" primary={primary} secondary={secondary} size={size} />
      <Figure view="back" primary={primary} secondary={secondary} size={size} />
    </div>
  )
}

/** The view that shows these muscles best. */
export function bestView(primary: Muscle[]): View {
  let f = 0, b = 0
  for (const m of primary) { const c = L.coverage[m]; if (c) { f += c[0]; b += c[1] } }
  return b > f ? 'back' : 'front'
}

export function Thumb({ primary, secondary = [], pair = false }: { primary: Muscle[]; secondary?: Muscle[]; pair?: boolean }) {
  if (pair) return (
    <div class="thumb pair">
      <Figure view="front" primary={primary} secondary={secondary} glow={false} />
      <Figure view="back" primary={primary} secondary={secondary} glow={false} />
    </div>
  )
  return <div class="thumb"><Figure view={bestView(primary)} primary={primary} secondary={secondary} glow={false} /></div>
}
