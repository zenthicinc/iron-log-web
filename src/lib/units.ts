import { getDB } from '../store'
const LB = 2.20462
export const unit = () => getDB().settings.unit
export const toShow = (kg: number) => (unit() === 'lb' ? kg * LB : kg)
export const fromShow = (v: number) => (unit() === 'lb' ? v / LB : v)
export const round1 = (v: number) => Math.round(v * 10) / 10
export const showW = (kg: number) => round1(toShow(kg))
export const fmtW = (kg: number) => `${showW(kg).toLocaleString('en-US')} ${unit()}`
export const weightStep = () => (unit() === 'lb' ? 5 : 2.5)
/** Steps a weight by one plate step and snaps it to a clean value in the shown unit. */
export function stepW(kg: number, dir: 1 | -1) {
  const st = weightStep(), v = toShow(kg)
  const snapped = dir > 0 ? Math.floor(v / st + 1e-6) * st + st : Math.ceil(v / st - 1e-6) * st - st
  return Math.max(0, fromShow(round1(snapped)))
}
export const fmtVolume = (kg: number) => {
  const v = toShow(kg)
  const r = v >= 10000 ? Math.round(v / 100) * 100 : Math.round(v)
  return `${r.toLocaleString('en-US')} ${unit()}`
}
