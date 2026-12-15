// Preact 11 no longer adds "px" to number styles, so do it here for every element.
import { options } from 'preact'

const UNITLESS = /^(opacity|zIndex|flex|flexGrow|flexShrink|fontWeight|lineHeight|order|zoom|aspectRatio|gridRow|gridColumn|animationIterationCount|columnCount|fillOpacity|strokeOpacity|strokeWidth|scale)$/
const prev = options.vnode
options.vnode = (v) => {
  const p = v.props as { style?: unknown }
  if (typeof v.type === 'string' && p && p.style && typeof p.style === 'object') {
    const s = p.style as Record<string, unknown>
    for (const k in s) { const x = s[k]; if (typeof x === 'number' && x !== 0 && !UNITLESS.test(k)) s[k] = x + 'px' }
  }
  prev?.(v)
}
